const express = require("express");
const router = express.Router();
const { authRoute, role, admin } = require("../../../decorators");
const { vendorApplication: vendorApplicationController } = require("../../../controllers/v1/vendor");
const { validateVendorApplication } = require("../../../validators/vendors");

// =====================================================
// Public Routes - Vendor Application
// =====================================================

/**
 * POST /apply
 * Submit a vendor application
 */
router.post(
  "/apply",
  ...authRoute(validateVendorApplication),
  vendorApplicationController.applyAsVendor
);

// =====================================================
// Authenticated Vendor Routes
// =====================================================

/**
 * GET /me
 * Get current vendor's profile
 */
router.get(
  "/me",
  ...role("vendor"),
  vendorApplicationController.getMyVendorProfile
);

router.patch(
  "/me/onboarding",
  ...role("vendor"),
  vendorApplicationController.updateMyVendorOnboarding
);

/**
 * PATCH /me
 * Update current vendor's profile
 */
router.patch(
  "/me",
  ...role("vendor"),
  vendorApplicationController.updateMyVendorProfile
);

// =====================================================
// Admin Routes - Application Management
// =====================================================

/**
 * GET /applications
 * List all vendor applications (Admin only)
 */
router.get(
  "/applications",
  ...admin(),
  vendorApplicationController.getApplications
);

/**
 * GET /applications/:id
 * Get application details (Admin only)
 */
router.get(
  "/applications/:id",
  ...admin(),
  vendorApplicationController.getApplicationById
);

/**
 * POST /applications/:id/approve
 * Approve vendor application (Admin only)
 */
router.post(
  "/applications/:id/approve",
  ...admin(),
  vendorApplicationController.approveApplication
);

/**
 * POST /applications/:id/reject
 * Reject vendor application (Admin only)
 */
router.post(
  "/applications/:id/reject",
  ...admin(),
  vendorApplicationController.rejectApplication
);

/**
 * POST /applications/:id/request-info
 * Request more information from applicant (Admin only)
 */
router.post(
  "/applications/:id/request-info",
  ...admin(),
  vendorApplicationController.requestMoreInfo
);

// Admin records a reference only after verifying it in the provider's dashboard.
router.post('/applications/vendors/:vendorId/verify-payout', ...admin(), async (req, res, next) => {
  try {
    const { providerReference } = req.body || {};
    if (!/^[1-9]\d{0,18}$/.test(req.params.vendorId) || typeof providerReference !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{5,127}$/.test(providerReference)) return res.status(400).json({ error: 'Valid provider account reference required' });
    const { pool } = require('../../../../config/db');
    const result = await pool.query(`UPDATE vendors SET payout_verified_at = NOW(), payout_provider_reference = $1 WHERE id = $2 AND deleted_at IS NULL AND status <> 'suspended' RETURNING id`, [providerReference, req.params.vendorId]);
    if (!result.rowCount) return res.status(404).json({ error: 'Vendor not found' });
    require('../../../../shared/utils/logger').info('Vendor payout manually verified', { vendorId: req.params.vendorId, adminId: req.user.id });
    return res.json({ data: result.rows[0] });
  } catch (error) { next(error); }
});
module.exports = router;
