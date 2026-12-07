require('dotenv').config();
const { pool } = require('../config/db');
const inbox = require('../infrastructure/jobs/handlers/paymentInbox');
const PaymentService = require('../domain/payment/services/PaymentService');
(async () => {
  try {
    const { rows } = await pool.query('SELECT event_key FROM payment_webhook_inbox WHERE processed_at IS NULL ORDER BY created_at LIMIT 100');
    for (const { event_key } of rows) {
      try { await inbox.processRecorded(event_key,(p,e,d)=>new PaymentService().handleWebhook(e,d,p)); console.log('Processed',event_key); }
      catch { process.exitCode=1; console.error('Requires reconciliation',event_key); }
    }
  } finally { await pool.end(); }
})().catch(error=>{ console.error(error.message); process.exitCode=1; });
