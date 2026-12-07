async function processSuccessfulOrderPayment(client, orderId) {
  const result = await client.query(`SELECT status,payment_status FROM orders WHERE id=$1 FOR UPDATE`, [orderId]);
  const order = result.rows[0];
  if (!order) throw new Error('Order missing for payment');
  if (['succeeded','success'].includes(order.payment_status)) return;
  if (['cancelled','refunded'].includes(order.status)) throw new Error('Payment requires manual reconciliation');
  // OrderService reserves/decrements stock at order creation. Do not decrement again.
  await client.query(`UPDATE orders SET payment_status='succeeded', status=CASE WHEN status='pending' THEN 'paid'::order_status ELSE status END, updated_at=NOW() WHERE id=$1`, [orderId]);
}

async function withTransaction(pool, workFn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await workFn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  processSuccessfulOrderPayment,
  withTransaction,
};
