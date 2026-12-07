const router = require('express').Router();
const { role } = require('../../../decorators');
const { pool } = require('../../../../config/db');
const { privateData } = require('../../../middleware/cache-headers');
router.use('/me/operations', ...role('vendor'), privateData, async (req,res,next) => {
  try {
    const { rows } = await pool.query(`SELECT v.id FROM vendors v JOIN vendor_onboarding vo ON vo.vendor_id=v.id WHERE v.user_id=$1 AND v.deleted_at IS NULL AND v.status='active' AND v.onboarding_status='active' AND vo.onboarding_completed AND v.payout_verified_at IS NOT NULL`, [req.user.id]);
    if (!rows.length) return res.status(403).json({ error: 'Active verified vendor required' });
    req.vendorId = rows[0].id; next();
  } catch (error) { next(error); }
});
const endpoint = (sql) => async (req,res,next) => {
  try { const { rows } = await pool.query(sql,[req.vendorId]); res.json({ data: rows }); }
  catch(error) { next(error); }
};
router.get('/me/operations/products', endpoint(`SELECT id,name,slug,base_price,is_active FROM products WHERE vendor_id=$1 AND deleted_at IS NULL ORDER BY id DESC LIMIT 100`));
router.get('/me/operations/inventory', endpoint(`SELECT pv.id,p.name,pv.sku,pv.stock,pv.version FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.vendor_id=$1 AND p.deleted_at IS NULL AND pv.deleted_at IS NULL ORDER BY pv.id DESC LIMIT 100`));
router.get('/me/operations/orders', endpoint(`SELECT o.id,o.order_number,o.status,o.payment_status,o.currency,oi.id AS item_id,oi.quantity,oi.subtotal_cents FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN product_variants pv ON pv.id=oi.product_variant_id JOIN products p ON p.id=pv.product_id WHERE p.vendor_id=$1 AND o.deleted_at IS NULL ORDER BY o.id DESC LIMIT 100`));
router.get('/me/operations/summary', endpoint(`SELECT (SELECT COUNT(*) FROM products WHERE vendor_id=$1 AND deleted_at IS NULL AND is_active) AS active_products, COALESCE(SUM(pv.stock),0) AS units, COUNT(*) FILTER (WHERE pv.stock BETWEEN 1 AND 5) AS low_stock, COUNT(*) FILTER (WHERE pv.stock=0) AS out_of_stock FROM product_variants pv JOIN products p ON p.id=pv.product_id WHERE p.vendor_id=$1 AND p.deleted_at IS NULL AND pv.deleted_at IS NULL`));
router.patch('/me/operations/products/:id', async (req,res,next) => {
  try {
    const { name, description } = req.body || {};
    if (!/^[1-9]\d{0,18}$/.test(req.params.id) || typeof name !== 'string' || !name.trim() || name.length>200 || typeof description !== 'string' || description.length>5000) return res.status(400).json({ error: 'Invalid product metadata' });
    const { rows } = await pool.query(`UPDATE products SET name=$1,description=$2,updated_at=NOW() WHERE id=$3 AND vendor_id=$4 AND deleted_at IS NULL RETURNING id,name,description`,[name.trim(),description,req.params.id,req.vendorId]);
    return rows.length ? res.json({data:rows[0]}) : res.status(404).json({error:'Product not found'});
  } catch(error) { next(error); }
});
module.exports = router;
