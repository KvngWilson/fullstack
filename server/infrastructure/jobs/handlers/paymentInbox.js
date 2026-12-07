const crypto = require('node:crypto');
const { pool } = require('../../../config/db');
function normalizeEvent(provider, event, data) {
  if (provider === 'stripe' && ['payment_intent.succeeded','payment_intent.payment_failed'].includes(event)) {
    const { id, amount_received, currency } = data.object || {};
    if (!id) throw new Error('Missing Stripe intent ID');
    return { object: { id, amount_received, currency } };
  }
  if (provider === 'paystack' && ['charge.success','charge.failed'].includes(event)) {
    const { reference, amount, currency } = data;
    if (!reference) throw new Error('Missing Paystack reference');
    return { reference, amount, currency };
  }
  return null;
}
async function record(provider,event,data,providerEventId) {
  const payload = normalizeEvent(provider,event,data);
  if (!payload) return null;
  const eventKey = crypto.createHash('sha256').update(JSON.stringify([provider,event,providerEventId || payload])).digest('hex');
  await pool.query(`INSERT INTO payment_webhook_inbox(event_key,provider,event_type,payload) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[eventKey,provider,event,JSON.stringify(payload)]);
  return eventKey;
}
async function processRecorded(eventKey, handler) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM payment_webhook_inbox WHERE event_key=$1 FOR UPDATE',[eventKey]);
    if (!rows.length) throw new Error('Inbox event not found');
    const row = rows[0];
    if (!row.processed_at) {
      await handler(row.provider,row.event_type,row.payload);
      await client.query('UPDATE payment_webhook_inbox SET processed_at=NOW() WHERE event_key=$1',[eventKey]);
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
module.exports = { record, processRecorded, normalizeEvent };
