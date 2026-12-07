const { logger } = require("../../shared/utils/logger");
const { validateStep, sanitizePayloads, publicOnboarding } = require("../../domain/vendor/policies/onboardingPayload");
const VENDOR_ONBOARDING_STEPS = [
  "profile",
  "branding",
  "payment",
  "shipping",
  "policies",
  "training",
];

function getNextVendorStep(step) {
  const currentIndex = VENDOR_ONBOARDING_STEPS.indexOf(step);
  if (currentIndex === -1 || currentIndex === VENDOR_ONBOARDING_STEPS.length - 1) {
    return "complete";
  }
  return VENDOR_ONBOARDING_STEPS[currentIndex + 1];
}

function getCurrentVendorStep(completionState, fallbackStep) {
  const nextIncomplete = VENDOR_ONBOARDING_STEPS.find((step) => {
    if (step === "profile") return !completionState.profile_completed;
    if (step === "branding") return !completionState.branding_completed;
    if (step === "payment") return !completionState.payment_completed;
    if (step === "shipping") return !completionState.shipping_completed;
    if (step === "policies") return !completionState.policies_completed;
    if (step === "training") return !completionState.training_completed;
    return false;
  });

  return nextIncomplete || getNextVendorStep(fallbackStep);
}

async function updateOnboarding(pool, userId, body) {
  const client = await pool.connect();

  try {
    const { step, data: submitted = {} } = body || {};
    let data;
    try { data = validateStep(step, submitted); } catch (error) { return ({ message: error.message, status: 400 }); }

    if (!VENDOR_ONBOARDING_STEPS.includes(step)) {
      return ({
        message: "Invalid onboarding step",
        status: 400,
      });
    }

    await client.query("BEGIN");

    const vendorResult = await client.query(
      `SELECT v.id, v.store_name, v.description, v.payout_verified_at, v.status, v.onboarding_status, vo.id AS onboarding_id,
              vo.steps_completed, vo.step_payloads, vo.profile_completed, vo.branding_completed,
              vo.payment_completed, vo.shipping_completed, vo.policies_completed,
              vo.training_completed, vo.onboarding_completed
       FROM vendors v
       JOIN vendor_onboarding vo ON vo.vendor_id = v.id
       WHERE v.user_id = $1 AND v.deleted_at IS NULL
       FOR UPDATE`,
      [userId],
    );

    if (vendorResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return ({
        message: "Vendor profile not found",
        status: 404,
      });
    }

    const vendor = vendorResult.rows[0];
    if (vendor.status === "suspended" || vendor.onboarding_status === "suspended" || (step === "payment" && !vendor.payout_verified_at)) {
      await client.query("ROLLBACK");
      return ({ message: "Vendor or payout verification required", status: 403 });
    }
    const stepPayloads = {
      ...sanitizePayloads(vendor.step_payloads),
      [step]: data,
    };

    const stepsCompleted = Array.isArray(vendor.steps_completed)
      ? new Set(vendor.steps_completed)
      : new Set();
    stepsCompleted.add(step);

    if (step === "profile") {
      await client.query(
        `UPDATE vendors
         SET store_name = COALESCE($1, store_name),
             description = COALESCE($2, description),
             updated_at = NOW()
         WHERE id = $3`,
        [
          typeof data.storeName === "string" && data.storeName.trim()
            ? data.storeName.trim()
            : null,
          typeof data.description === "string" ? data.description.trim() : null,
          vendor.id,
        ],
      );
    }

    const completionState = {
      profile_completed: vendor.profile_completed || step === "profile",
      branding_completed: vendor.branding_completed || step === "branding",
      payment_completed: Boolean(vendor.payout_verified_at) && (vendor.payment_completed || step === "payment"),
      shipping_completed: vendor.shipping_completed || step === "shipping",
      policies_completed: vendor.policies_completed || step === "policies",
      training_completed: vendor.training_completed || step === "training",
    };

    const onboardingCompleted =
      completionState.profile_completed &&
      completionState.branding_completed &&
      completionState.payment_completed &&
      completionState.shipping_completed &&
      completionState.policies_completed &&
      completionState.training_completed;

    const currentStep = onboardingCompleted
      ? "complete"
      : getCurrentVendorStep(completionState, step);

    const onboardingResult = await client.query(
      `UPDATE vendor_onboarding
       SET steps_completed = $1,
           step_payloads = $2,
           current_step = $3,
           profile_completed = $4,
           branding_completed = $5,
           payment_completed = $6,
           shipping_completed = $7,
           policies_completed = $8,
           training_completed = $9,
           onboarding_completed = $10,
           completed_at = CASE WHEN $10 THEN NOW() ELSE completed_at END,
           updated_at = NOW()
       WHERE vendor_id = $11
       RETURNING *`,
      [
        JSON.stringify(Array.from(stepsCompleted)),
        JSON.stringify(stepPayloads),
        currentStep,
        completionState.profile_completed,
        completionState.branding_completed,
        completionState.payment_completed,
        completionState.shipping_completed,
        completionState.policies_completed,
        completionState.training_completed,
        onboardingCompleted,
        vendor.id,
      ],
    );

    if (onboardingCompleted) {
      await client.query(
        `UPDATE vendors
         SET onboarding_status = 'active',
             activated_at = COALESCE(activated_at, NOW()),
             updated_at = NOW()
         WHERE id = $1`,
        [vendor.id],
      );
    }

    await client.query("COMMIT");

    return ({
      data: publicOnboarding(onboardingResult.rows[0]),
      message: onboardingCompleted
        ? "Vendor onboarding completed successfully"
        : "Vendor onboarding step saved",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    logger.error("Failed to update vendor onboarding", {
      userId,
      error: error.message,
    });

    return ({
      message: "Failed to update onboarding",
      status: 500,
    });
  } finally {
    client.release();
  }
}

module.exports = { updateOnboarding };
