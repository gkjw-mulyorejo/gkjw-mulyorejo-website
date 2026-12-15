-- CreateEnum
CREATE TYPE "contact_status" AS ENUM ('NEW', 'IN_PROGRESS', 'RESOLVED', 'SPAM');

-- CreateEnum
CREATE TYPE "contact_reply_status" AS ENUM ('QUEUED', 'SENT', 'FAILED');

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateTable
CREATE TABLE "contact_messages" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(120) NOT NULL,
    "subject" VARCHAR(150) NOT NULL,
    "message" TEXT NOT NULL,
    "status" "contact_status" NOT NULL DEFAULT 'NEW',
    "consent_at" TIMESTAMPTZ(6) NOT NULL,
    "ip_hash" CHAR(64) NOT NULL,
    "user_agent" VARCHAR(500),
    "first_read_at" TIMESTAMPTZ(6),
    "first_read_by" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_by" UUID,
    "spam_at" TIMESTAMPTZ(6),
    "spam_by" UUID,
    "spam_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_contact_message_name" CHECK (char_length("name") BETWEEN 2 AND 100),
    CONSTRAINT "ck_contact_message_email" CHECK (char_length("email") BETWEEN 3 AND 120 AND "email" ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT "ck_contact_message_subject" CHECK (char_length("subject") BETWEEN 5 AND 150),
    CONSTRAINT "ck_contact_message_body" CHECK (char_length("message") BETWEEN 20 AND 2000),
    CONSTRAINT "ck_contact_message_ip_hash" CHECK ("ip_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "ck_contact_message_spam" CHECK ("status" <> 'SPAM' OR ("spam_at" IS NOT NULL AND "spam_reason" IS NOT NULL AND char_length("spam_reason") BETWEEN 5 AND 300)),
    CONSTRAINT "ck_contact_message_resolved" CHECK ("status" <> 'RESOLVED' OR "resolved_at" IS NOT NULL),
    CONSTRAINT "ck_contact_message_first_read" CHECK ("first_read_by" IS NULL OR "first_read_at" IS NOT NULL),
    CONSTRAINT "ck_contact_message_spam_by" CHECK ("spam_by" IS NULL OR "spam_at" IS NOT NULL),
    CONSTRAINT "ck_contact_message_resolved_by" CHECK ("resolved_by" IS NULL OR "resolved_at" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "contact_replies" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "recipient_email" VARCHAR(120) NOT NULL,
    "status" "contact_reply_status" NOT NULL DEFAULT 'QUEUED',
    "provider_message_id" VARCHAR(200),
    "error_message" VARCHAR(500),
    "attempts" SMALLINT NOT NULL DEFAULT 0,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(6),
    "last_attempt_at" TIMESTAMPTZ(6),

    CONSTRAINT "contact_replies_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_contact_reply_body" CHECK (char_length("body") BETWEEN 20 AND 2000),
    CONSTRAINT "ck_contact_reply_recipient" CHECK (char_length("recipient_email") BETWEEN 3 AND 120),
    CONSTRAINT "ck_contact_reply_attempts" CHECK ("attempts" BETWEEN 0 AND 3),
    CONSTRAINT "ck_contact_reply_sent" CHECK ("status" <> 'SENT' OR ("sent_at" IS NOT NULL AND "provider_message_id" IS NOT NULL)),
    CONSTRAINT "ck_contact_reply_failed" CHECK ("status" <> 'FAILED' OR "error_message" IS NOT NULL),
    CONSTRAINT "ck_contact_reply_provider_id" CHECK ("provider_message_id" IS NULL OR char_length("provider_message_id") <= 200)
);

-- CreateIndex
CREATE INDEX "contact_messages_status_created_idx" ON "contact_messages"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "contact_messages_created_idx" ON "contact_messages"("created_at" DESC);

-- CreateIndex
CREATE INDEX "contact_messages_email_created_idx" ON "contact_messages"("email", "created_at" DESC);

-- CreateIndex
CREATE INDEX "contact_messages_ip_hash_created_idx" ON "contact_messages"("ip_hash", "created_at" DESC);

-- CreateIndex
CREATE INDEX "contact_messages_unread_idx" ON "contact_messages"("first_read_at") WHERE "first_read_at" IS NULL;

-- CreateIndex
CREATE INDEX "contact_messages_name_trgm_idx" ON "contact_messages" USING GIN (lower("name") gin_trgm_ops);

-- CreateIndex
CREATE INDEX "contact_messages_email_trgm_idx" ON "contact_messages" USING GIN (lower("email") gin_trgm_ops);

-- CreateIndex
CREATE INDEX "contact_messages_subject_trgm_idx" ON "contact_messages" USING GIN (lower("subject") gin_trgm_ops);

-- CreateIndex
CREATE INDEX "contact_replies_message_created_idx" ON "contact_replies"("message_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "contact_replies_failed_idx" ON "contact_replies"("status") WHERE "status" = 'FAILED';

-- AddForeignKey
ALTER TABLE "contact_messages"
    ADD CONSTRAINT "contact_messages_first_read_by_fkey" FOREIGN KEY ("first_read_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "contact_messages_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "contact_messages_spam_by_fkey" FOREIGN KEY ("spam_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_replies"
    ADD CONSTRAINT "contact_replies_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "contact_messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "contact_replies_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
