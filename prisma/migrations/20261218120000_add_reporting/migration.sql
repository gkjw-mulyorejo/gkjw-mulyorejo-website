-- CreateTable
CREATE TABLE "scheduled_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "report_type" VARCHAR(30) NOT NULL,
    "format" VARCHAR(10) NOT NULL DEFAULT 'PDF',
    "filters" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "frequency" VARCHAR(10) NOT NULL DEFAULT 'MONTHLY',
    "day_of_week" SMALLINT,
    "day_of_month" SMALLINT,
    "time_of_day" TIME(0) NOT NULL DEFAULT '06:00',
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Jakarta',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "next_run_at" TIMESTAMPTZ(6),
    "last_run_at" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_scheduled_reports_name" CHECK (char_length("name") BETWEEN 3 AND 100),
    CONSTRAINT "ck_scheduled_reports_report_type" CHECK ("report_type" IN ('MEMBERS','FAMILIES','MINISTRIES','WORSHIP_ATTENDANCE','EVENTS','ADMINISTRATION','FINANCE_SUMMARY','FINANCE_TRANSACTIONS','FINANCE_TRANSFERS')),
    CONSTRAINT "ck_scheduled_reports_format" CHECK ("format" IN ('PDF','XLSX','CSV')),
    CONSTRAINT "ck_scheduled_reports_frequency" CHECK ("frequency" IN ('DAILY','WEEKLY','MONTHLY')),
    CONSTRAINT "ck_scheduled_reports_filters" CHECK (jsonb_typeof("filters") = 'object' AND pg_column_size("filters") <= 4096),
    CONSTRAINT "ck_scheduled_reports_weekly_day" CHECK ("frequency" <> 'WEEKLY' OR ("day_of_week" BETWEEN 0 AND 6)),
    CONSTRAINT "ck_scheduled_reports_monthly_day" CHECK ("frequency" <> 'MONTHLY' OR ("day_of_month" BETWEEN 1 AND 28)),
    CONSTRAINT "ck_scheduled_reports_daily_days" CHECK ("frequency" <> 'DAILY' OR ("day_of_week" IS NULL AND "day_of_month" IS NULL)),
    CONSTRAINT "ck_scheduled_reports_active_next_run" CHECK ("is_active" = false OR "next_run_at" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "report_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "schedule_id" UUID,
    "report_type" VARCHAR(30) NOT NULL,
    "format" VARCHAR(10) NOT NULL,
    "filters" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "status" VARCHAR(10) NOT NULL DEFAULT 'QUEUED',
    "file_key" TEXT,
    "storage_bucket" VARCHAR(30) NOT NULL DEFAULT 'private-reports',
    "file_size" INTEGER,
    "row_count" INTEGER,
    "error_code" VARCHAR(80),
    "error_message" VARCHAR(500),
    "requested_by" UUID,
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_runs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_report_runs_report_type" CHECK ("report_type" IN ('MEMBERS','FAMILIES','MINISTRIES','WORSHIP_ATTENDANCE','EVENTS','ADMINISTRATION','FINANCE_SUMMARY','FINANCE_TRANSACTIONS','FINANCE_TRANSFERS')),
    CONSTRAINT "ck_report_runs_format" CHECK ("format" IN ('PDF','XLSX','CSV')),
    CONSTRAINT "ck_report_runs_status" CHECK ("status" IN ('QUEUED','RUNNING','COMPLETED','FAILED')),
    CONSTRAINT "ck_report_runs_filters" CHECK (jsonb_typeof("filters") = 'object' AND pg_column_size("filters") <= 4096),
    CONSTRAINT "ck_report_runs_file_size" CHECK ("file_size" IS NULL OR "file_size" BETWEEN 1 AND 20971520),
    CONSTRAINT "ck_report_runs_row_count" CHECK ("row_count" IS NULL OR "row_count" BETWEEN 0 AND 50000),
    CONSTRAINT "ck_report_runs_storage_bucket" CHECK ("storage_bucket" = 'private-reports'),
    CONSTRAINT "ck_report_runs_completed" CHECK ("status" <> 'COMPLETED' OR ("file_key" IS NOT NULL AND "file_size" IS NOT NULL AND "row_count" IS NOT NULL AND "completed_at" IS NOT NULL)),
    CONSTRAINT "ck_report_runs_failed" CHECK ("status" <> 'FAILED' OR ("error_code" IS NOT NULL AND "completed_at" IS NOT NULL)),
    CONSTRAINT "ck_report_runs_source" CHECK ((("schedule_id" IS NULL) AND ("requested_by" IS NOT NULL)) OR (("schedule_id" IS NOT NULL) AND ("requested_by" IS NULL)))
);

-- Indexes
CREATE INDEX "scheduled_reports_is_active_next_run_at_idx" ON "scheduled_reports"("is_active", "next_run_at");
CREATE INDEX "scheduled_reports_created_by_created_at_idx" ON "scheduled_reports"("created_by", "created_at" DESC);
CREATE INDEX "scheduled_reports_report_type_idx" ON "scheduled_reports"("report_type");
CREATE INDEX "report_runs_created_at_idx" ON "report_runs"("created_at" DESC);
CREATE INDEX "report_runs_status_created_at_idx" ON "report_runs"("status", "created_at");
CREATE INDEX "report_runs_schedule_id_created_at_idx" ON "report_runs"("schedule_id", "created_at" DESC);
CREATE INDEX "report_runs_requested_by_created_at_idx" ON "report_runs"("requested_by", "created_at" DESC);
CREATE INDEX "report_runs_expires_at_idx" ON "report_runs"("expires_at") WHERE "status" = 'COMPLETED';

-- Foreign keys
ALTER TABLE "scheduled_reports" ADD CONSTRAINT "scheduled_reports_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "report_runs" ADD CONSTRAINT "report_runs_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "scheduled_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "report_runs" ADD CONSTRAINT "report_runs_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
