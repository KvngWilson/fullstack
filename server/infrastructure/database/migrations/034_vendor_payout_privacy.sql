BEGIN;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS payout_verified_at TIMESTAMPTZ,
 ADD COLUMN IF NOT EXISTS payout_provider_reference TEXT;
-- Existing arbitrary JSON cannot be trusted. Reset onboarding for re-verification.
UPDATE vendor_onboarding SET step_payloads = '{}'::jsonb, steps_completed = '[]'::jsonb,
 profile_completed = false, branding_completed = false, payment_completed = false,
 shipping_completed = false, policies_completed = false, training_completed = false,
 onboarding_completed = false, current_step = 'profile', completed_at = NULL;
UPDATE vendors SET bank_account_last4 = NULL,
 onboarding_status = CASE WHEN onboarding_status = 'active' THEN 'registration' ELSE onboarding_status END;
COMMIT;
