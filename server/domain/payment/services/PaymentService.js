const logger = require("../../../shared/utils/logger");
const { fireAndForgetWithErrorLog } = require("../../../shared/utils/asyncErrorHandler");
const { pool } = require("../../../config/db");
const PERMISSIONS = require("../../../shared/constants/permissions");
const PaymentRepository = require("../repositories/PaymentRepository");
const BaseService = require("../../base/BaseService");

// Import service functions directly
const PaystackService = require("./PaystackService");
const StripeService = require("./StripeService");
const {
  getSupportedProcessors,
  normalizeProcessor,
  buildPaymentMetadata,
  buildPaymentUrls,
} = require("./payment.support");
const {
  processSuccessfulOrderPayment,
  withTransaction,
} = require("./payment.workflow");
const { PaymentValidationPolicy } = require("../policies");
const {
  PaymentInitiated,
  PaymentSucceeded,
  PaymentFailed,
} = require("../events");
const eventDispatcher = require("../../shared/events/dispatcher");

/**
 * PaymentService
 * Encapsulates payment processing business logic.
 */
class PaymentService extends BaseService {
  constructor() {
    super();
    this.repository = new PaymentRepository();
  }

  /**
   * Create a new payment for an order
   */
  async createPayment(userId, orderId, amount, currency, requestedProcessor, employeeId = null) {
        const validation = PaymentValidationPolicy.validateCreatePayment({
          orderId,
          amount,
          currency,
          processor: requestedProcessor,
        });

        if (!validation.valid) {
          throw {
            status: 400,
            message: validation.errors.join(", "),
          };
        }

    // Permission validation for admin payment creation
    if (employeeId) {
      await this.validatePermission(employeeId, PERMISSIONS.PAYMENT.CREATE);
    }

    // Validate order ownership
    const order = await this.repository.getOrderForPayment(orderId, userId);
    if (!order) {
      throw {
        status: 404,
        message: "Order not found",
      };
    }

    if (!Number.isSafeInteger(Number(order.total_cents)) || Math.round(amount * 100) !== Number(order.total_cents) || String(currency).toUpperCase() !== String(order.currency).trim().toUpperCase()) {
      throw { status: 400, message: "Payment amount or currency does not match order" };
    }

    if (order.status !== "pending") throw { status: 409, message: "Order is not payable" };

    // Check if order is already paid
    const alreadyPaid = await this.repository.isOrderAlreadyPaid(orderId);
    if (alreadyPaid) {
      throw {
        status: 400,
        message: "Order has already been paid",
      };
    }

    // Normalize processor
    const supportedProcessors = getSupportedProcessors(["paystack", "stripe"]);
    const processor = normalizeProcessor(requestedProcessor, supportedProcessors);

    if (!processor) {
      throw {
        status: 400,
        message: "Unsupported payment processor",
      };
    }

    // Get user email for payment
    const result = await this._getUserEmail(userId);
    if (!result) {
      throw {
        status: 404,
        message: "User not found",
      };
    }

    const userEmail = result.email;

    // Generate payment reference
    const reference = processor === "stripe" ? StripeService.generateReference("STR") : PaystackService.generateReference("PAY");

    // Build payment metadata
    const metadata = buildPaymentMetadata({
      orderId,
      userId,
      processor,
      reference,
    });

    // Build payment URLs
    const { successUrl, cancelUrl } = buildPaymentUrls({
      processor,
      orderId,
    });

    const guard = await pool.query('INSERT INTO payment_initiation_guards(order_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING order_id', [orderId]);
    if (!guard.rowCount) throw { status: 409, message: 'Payment already initiated; reconcile before retrying' };
    // Initialize payment with provider
    let paymentResult;
    if (processor === "stripe") {
      paymentResult = await StripeService.createPaymentIntent({
        amount,
        currency,
        description: reference,
        metadata,
        customer_email: userEmail,
      });
    } else {
      paymentResult = await PaystackService.initializePayment({
        email: userEmail,
        amount,
        reference,
        currency,
        metadata,
      });
    }

    if (!paymentResult.success) {
      logger.error("Failed to initialize payment", {
        error: paymentResult.message,
        userId,
        orderId,
        processor,
      });

      throw {
        status: 500,
        message: paymentResult.message || "Failed to initialize payment",
      };
    }

    // Create payment record in database
    const paymentRecord = await this.repository.createPayment(
      orderId,
      paymentResult.data.reference || paymentResult.data.id || reference,
      amount,
      "pending", processor, currency
    );

    const initiatedEvent = new PaymentInitiated({
      paymentId: paymentRecord.id,
      orderId,
      userId,
      amount,
      currency,
      processor,
    });

    logger.debug("Payment domain event emitted", {
      type: initiatedEvent.type,
      paymentId: paymentRecord.id,
      orderId,
    });

    fireAndForgetWithErrorLog(
        () => eventDispatcher.publish(initiatedEvent),
        {
          operation: 'publishPaymentInitiatedEvent',
          id: paymentRecord.id,
          severity: 'warn'
        }
      )

    // Audit log
    if (employeeId) {
      await this.auditLog(employeeId, "payment:create", "payment", paymentRecord.id, {
        orderId,
        userId,
        amount,
        currency,
        processor,
      });
    }

    return {
      payment_id: paymentRecord.id,
      authorization_url: paymentResult.data.authorization_url,
      access_code: paymentResult.data.access_code,
      reference: paymentResult.data.reference || paymentResult.data.id,
      amount,
      currency,
      processor,
      session_id: paymentResult.data.session_id,
      payment_intent: paymentResult.data.payment_intent,
    };
  }

  /**
   * Verify payment status and update if successful
   */
  async verifyPaymentStatus(reference, userId, employeeId = null) {
    // Permission validation for admin payment verification
    if (employeeId) {
      await this.validatePermission(employeeId, PERMISSIONS.PAYMENT.VERIFY);
    }

    // Get payment record
    const payment = await this.repository.getPaymentByReference(reference);
    if (!payment) {
      throw {
        status: 404,
        message: "Payment not found",
      };
    }

    // Verify authorization
    const userPayment = await this.repository.getPaymentById(payment.id, userId);
    if (!userPayment) {
      throw {
        status: 403,
        message: "Unauthorized access to payment",
      };
    }

    // Verify with payment provider
    const processor = payment.processor || (reference?.startsWith("pi_") ? "stripe" : "paystack");
    let verificationResult;
    if (processor === "stripe") {
      verificationResult = await StripeService.verifyPaymentIntent(reference);
    } else {
      verificationResult = await PaystackService.verifyPayment(reference);
    }

    if (!verificationResult.success) {
      const failedEvent = new PaymentFailed({
        paymentId: payment.id,
        orderId: payment.order_id,
        userId,
        amount: Number(payment.amount_cents) / 100,
        reason: verificationResult.message || "verification_failed",
      });

      logger.warn("Payment verification failed", {
        reference,
        processor,
        message: verificationResult.message,
        eventType: failedEvent.type,
      });

      fireAndForgetWithErrorLog(
        () => eventDispatcher.publish(failedEvent),
        {
          operation: 'publishPaymentFailedEvent',
          id: payment.id,
          severity: 'warn'
        }
      )

      throw {
        status: 400,
        message: verificationResult.message || "Payment verification failed",
      };
    }

    const updatedPayment = await this._settleVerifiedPayment(reference, processor, Math.round(verificationResult.data.amount * 100), verificationResult.data.currency);

    const successEvent = new PaymentSucceeded({
      paymentId: updatedPayment.id,
      orderId: updatedPayment.order_id,
      userId,
      amount: Number(updatedPayment.amount_cents) / 100,
      currency: updatedPayment.currency || "USD",
      transactionId: updatedPayment.stripe_payment_id,
    });

    logger.debug("Payment domain event emitted", {
      type: successEvent.type,
      paymentId: updatedPayment.id,
      orderId: updatedPayment.order_id,
    });

    fireAndForgetWithErrorLog(
        () => eventDispatcher.publish(successEvent),
        {
          operation: 'publishPaymentSucceededEvent',
          id: updatedPayment.id,
          severity: 'warn'
        }
      )

    // Audit log
    if (employeeId) {
      await this.auditLog(employeeId, "payment:verify", "payment", updatedPayment.id, {
        reference,
        processor,
        verified: true,
      });
    }

    return {
      payment_id: updatedPayment.id,
      order_id: updatedPayment.order_id,
      reference: updatedPayment.stripe_payment_id,
      amount: Number(updatedPayment.amount_cents) / 100,
      status: updatedPayment.status,
      verified: true,
      verified_at: new Date(),
      transaction_details: verificationResult.data,
      processor,
    };
  }

  /**
   * Get payment by ID with authorization
   */
  async getPaymentById(paymentId, userId) {
    const payment = await this.repository.getPaymentById(paymentId, userId);

    if (!payment) {
      throw {
        status: 404,
        message: "Payment not found",
      };
    }

    return payment;
  }

  /**
   * Get user's payment history
   */
  async getUserPayments(userId, page = 1, pageSize = 20) {
    const { payments, total, pageSize: normalizedPageSize } =
      await this.repository.getUserPayments(userId, page, pageSize);

    return {
      payments,
      meta: {
        page,
        pageSize: normalizedPageSize,
        total,
        totalPages: Math.ceil(total / normalizedPageSize) || 1,
      },
    };
  }

  /**
   * Handle payment callback from provider
   */
  async handlePaymentCallback(reference, processor) {
    if (!reference) {
      throw {
        status: 400,
        message: "Payment reference is required",
      };
    }

    // Verify payment with provider
    let verificationResult;
    if (processor === "stripe") {
      verificationResult = await StripeService.verifyPaymentIntent(reference);
    } else {
      verificationResult = await PaystackService.verifyPayment(reference);
    }

    if (!verificationResult.success) {
      logger.warn("Payment callback verification failed", {
        reference,
        processor,
        message: verificationResult.message,
      });

      throw {
        status: 400,
        message: "Payment verification failed",
      };
    }

    const payment = await this._settleVerifiedPayment(reference, processor, Math.round(verificationResult.data.amount * 100), verificationResult.data.currency);
    return { orderId: payment.order_id, status: 'success', processor };
  }

  async _settleVerifiedPayment(reference, processor, amountCents, currency) {
    if (!reference || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !currency) throw new Error('Invalid provider payment outcome');
    return withTransaction(pool, async client => {
      const { rows } = await client.query(`SELECT * FROM payments WHERE stripe_payment_id=$1 FOR UPDATE`, [reference]);
      const payment = rows[0];
      if (!payment || payment.processor !== processor || Number(payment.amount_cents) !== amountCents || String(payment.currency).toUpperCase() !== String(currency).toUpperCase()) throw new Error('Payment requires reconciliation');
      if (payment.status === 'refunded') throw new Error('Refunded payment cannot settle');
      if (['succeeded','success'].includes(payment.status)) return payment;
      const orderState = await client.query('SELECT payment_status FROM orders WHERE id=$1 FOR UPDATE',[payment.order_id]);
      if (['succeeded','success'].includes(orderState.rows[0]?.payment_status)) throw new Error('Duplicate payment requires reconciliation');
      await processSuccessfulOrderPayment(client,payment.order_id);
      const updated = await client.query(`UPDATE payments SET status='succeeded',updated_at=NOW() WHERE id=$1 RETURNING *`, [payment.id]);
      return updated.rows[0];
    });
  }

  /**
   * Handle webhook from payment provider
   */
  async handleWebhook(event, data, processor) {
    logger.info("Processing payment webhook", {
      event,
      processor,
      reference: data.reference || data.id,
    });

    if (processor === "paystack") {
      await this._handlePaystackWebhook(event, data);
    } else if (processor === "stripe") {
      await this._handleStripeWebhook(event, data);
    }
  }

  /**
   * Internal: Handle Paystack webhook
   */
  async _handlePaystackWebhook(event, data) {
    if (event === 'charge.success') await this._settleVerifiedPayment(data.reference, 'paystack', Number(data.amount), data.currency);
    else if (event === 'charge.failed') await this.repository.updatePaymentStatus(data.reference, 'failed');
  }

  async _handleStripeWebhook(event, data) {
    const intent = data.object;
    if (event === 'payment_intent.succeeded') await this._settleVerifiedPayment(intent.id, 'stripe', Number(intent.amount_received), intent.currency);
    else if (event === 'payment_intent.payment_failed') await this.repository.updatePaymentStatus(intent.id, 'failed');
    // Checkout sessions are not used by this PaymentIntent flow; never trust metadata alone.
  }

  /**
   * Internal: Get user email
   */
  async _getUserEmail(userId) {
    const result = await require("../../../config/db").pool.query(
      "SELECT id, email FROM users WHERE id = $1",
      [userId]
    );

    return result.rows[0] || null;
  }
}

// Export Stripe service functions for test compatibility
module.exports = PaymentService;
module.exports.createPaymentIntent = StripeService.createPaymentIntent;
module.exports.verifyPaymentIntent = StripeService.verifyPaymentIntent;
module.exports.refundPayment = StripeService.refundPayment;
module.exports.validateStripeWebhook = StripeService.validateStripeWebhook;
module.exports.listPaymentIntents = StripeService.listPaymentIntents;

// Export Paystack service functions for test support
module.exports.initializePayment = PaystackService.initializePayment;
module.exports.verifyPayment = PaystackService.verifyPayment;
module.exports.getTransaction = PaystackService.getTransaction;
module.exports.generateReference = PaystackService.generateReference;
module.exports.validateWebhookSignature = PaystackService.validateWebhookSignature;
