const fields = Object.freeze({
  profile: ['storeName', 'description'], branding: ['brandStory', 'supportEmail', 'launchGoal'],
  payment: [], shipping: ['shippingRegions', 'handlingTimeDays', 'returnsContact'],
  policies: ['returnWindowDays', 'supportEmail', 'acceptsMarketplaceTerms'],
  training: ['completedTraining', 'launchChecklistOwner'],
});
function validateStep(step, data) {
  if (!Object.hasOwn(fields, step) || !data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid onboarding payload');
  if (Object.keys(data).some(key => !fields[step].includes(key))) throw new Error('Unexpected onboarding field');
  const result = {};
  for (const field of fields[step]) {
    const value = data[field];
    if (['acceptsMarketplaceTerms', 'completedTraining'].includes(field)) {
      if (value !== true) throw new Error(`${field} must be accepted`);
      result[field] = true;
    } else if (['handlingTimeDays', 'returnWindowDays'].includes(field)) {
      if (!/^[0-9]{1,3}$/.test(String(value)) || Number(value) > 365) throw new Error(`Invalid ${field}`);
      result[field] = Number(value);
    } else {
      if (typeof value !== 'string' || !value.trim() || value.length > 2000) throw new Error(`Invalid ${field}`);
      if (['supportEmail', 'returnsContact'].includes(field) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw new Error(`Invalid ${field}`);
      result[field] = value.trim();
    }
  }
  return result;
}
function sanitizePayloads(payloads = {}) {
  const result = {};
  for (const [step, allowed] of Object.entries(fields)) {
    if (step === 'payment' || !payloads?.[step]) continue;
    result[step] = Object.fromEntries(allowed.filter(key => ['string','number','boolean'].includes(typeof payloads[step][key])).map(key => [key, payloads[step][key]]));
  }
  return result;
}
function publicOnboarding(row) {
  const { onboarding_token, bank_account_last4, payout_provider_reference, admin_notes, ...safe } = row;
  return { ...safe, step_payloads: sanitizePayloads(row.step_payloads) };
}
module.exports = { validateStep, sanitizePayloads, publicOnboarding };
