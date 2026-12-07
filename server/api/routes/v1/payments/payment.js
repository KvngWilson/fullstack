const router = require("express").Router();
const { protect, admin, body } = require("../../../decorators");
const { idempotency } = require("../../../middleware/idempotency");
const {
  validateCreatePayment,
  validateCreateRefund,
} = require("../../../validators/payment");
const { payment } = require("../../../controllers/v1/payments");
const {
  createPayment,
  createRefund,
  processRefund,
  rejectRefund,
  verifyPaymentStatus,
  getPaymentById,
  getRefundById,
  listUserPayments,
  handlePaymentCallback,
} = payment;

// Public routes (callback and webhook) - must be declared before dynamic :paymentId route
router.get("/callback", handlePaymentCallback);
// Provider webhook is mounted before CSRF in src/app.js.

// Protected routes (require authentication)
router.post(
  "/",
  ...protect(),
  (req,res,next) => process.env.NODE_ENV === "production" && process.env.ENABLE_LIVE_PAYMENT_INITIATION !== "true" ? res.status(503).json({ error: "Live payment initiation disabled" }) : next(),
  idempotency({ required: true }),
  ...body(validateCreatePayment),
  createPayment,
);
router.post(
  "/refunds",
  ...protect(),
  idempotency({ required: true }),
  ...body(validateCreateRefund),
  createRefund,
);
router.get("/", ...protect(), listUserPayments);
router.get("/refunds/:refundId", ...protect(), getRefundById);
router.post("/refunds/:refundId/process", ...admin(), idempotency({ required: true }), processRefund);
router.post("/refunds/:refundId/reject", ...admin(), rejectRefund);
router.get("/verify/:reference", ...protect(), verifyPaymentStatus);
router.get("/:paymentId", ...protect(), getPaymentById);

module.exports = router;
