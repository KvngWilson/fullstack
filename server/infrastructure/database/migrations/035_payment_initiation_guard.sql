BEGIN;
CREATE TABLE IF NOT EXISTS payment_initiation_guards (
 order_id BIGINT PRIMARY KEY REFERENCES orders(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO payment_initiation_guards(order_id) SELECT DISTINCT order_id FROM payments WHERE status IN ('pending','succeeded','success') ON CONFLICT DO NOTHING;
COMMIT;
