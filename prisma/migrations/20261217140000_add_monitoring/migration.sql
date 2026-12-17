-- CreateTable
CREATE TABLE "system_error_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "fingerprint" CHAR(64) NOT NULL,
    "error_code" VARCHAR(80) NOT NULL DEFAULT 'INTERNAL_SERVER_ERROR',
    "message" TEXT NOT NULL,
    "module" VARCHAR(40) NOT NULL DEFAULT 'unknown',
    "environment" VARCHAR(20) NOT NULL DEFAULT 'production',
    "severity" VARCHAR(10) NOT NULL DEFAULT 'ERROR',
    "stack_trace" TEXT,
    "stack_truncated" BOOLEAN NOT NULL DEFAULT false,
    "request_id" VARCHAR(100),
    "actor_label" VARCHAR(200),
    "context" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_error_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_system_error_logs_fingerprint" CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
    CONSTRAINT "ck_system_error_logs_error_code" CHECK ("error_code" ~ '^[A-Z][A-Z0-9_]{2,79}$'),
    CONSTRAINT "ck_system_error_logs_message" CHECK (char_length("message") BETWEEN 1 AND 2000),
    CONSTRAINT "ck_system_error_logs_module" CHECK ("module" ~ '^[a-z][a-z0-9_]{1,39}$' OR "module" = 'unknown'),
    CONSTRAINT "ck_system_error_logs_environment" CHECK ("environment" = 'production'),
    CONSTRAINT "ck_system_error_logs_severity" CHECK ("severity" IN ('ERROR', 'FATAL')),
    CONSTRAINT "ck_system_error_logs_stack" CHECK ("stack_trace" IS NULL OR char_length("stack_trace") <= 20000),
    CONSTRAINT "ck_system_error_logs_request_id" CHECK ("request_id" IS NULL OR char_length("request_id") <= 100),
    CONSTRAINT "ck_system_error_logs_actor_label" CHECK ("actor_label" IS NULL OR char_length("actor_label") <= 200),
    CONSTRAINT "ck_system_error_logs_context" CHECK (jsonb_typeof("context") = 'object' AND pg_column_size("context") <= 4096),
    CONSTRAINT "ck_system_error_logs_occurred_at" CHECK ("occurred_at" <= now() + interval '5 minutes')
);

-- CreateIndex
CREATE INDEX "system_error_logs_occurred_at_idx" ON "system_error_logs"("occurred_at" DESC);
CREATE INDEX "system_error_logs_fingerprint_occurred_at_idx" ON "system_error_logs"("fingerprint", "occurred_at" DESC);
CREATE INDEX "system_error_logs_severity_occurred_at_idx" ON "system_error_logs"("severity", "occurred_at" DESC);
CREATE INDEX "system_error_logs_module_occurred_at_idx" ON "system_error_logs"("module", "occurred_at" DESC);
CREATE INDEX "system_error_logs_error_code_occurred_at_idx" ON "system_error_logs"("error_code", "occurred_at" DESC);
CREATE INDEX "system_error_logs_request_id_idx" ON "system_error_logs"("request_id") WHERE "request_id" IS NOT NULL;

-- system_error_logs bersifat append-only. Job retensi menandai transaksi
-- operasionalnya lewat setting lokal; update dan delete biasa tetap ditolak.
-- shortcut: belum ada role database operasional terpisah, jadi setting lokal dipakai
-- agar job retensi 90 hari dapat berjalan dengan DATABASE_URL aplikasi.
CREATE OR REPLACE FUNCTION reject_error_log_mutation() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' AND current_setting('app.monitoring_retention', true) = 'on' THEN
        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'system error log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER system_error_logs_no_update
BEFORE UPDATE OR DELETE ON "system_error_logs"
FOR EACH ROW EXECUTE FUNCTION reject_error_log_mutation();
