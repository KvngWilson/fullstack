BEGIN;
CREATE TABLE IF NOT EXISTS payment_webhook_inbox (
 event_key TEXT PRIMARY KEY, provider TEXT NOT NULL, event_type TEXT NOT NULL, payload JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS payment_webhook_pending_idx ON payment_webhook_inbox(created_at) WHERE processed_at IS NULL;
COMMIT;
