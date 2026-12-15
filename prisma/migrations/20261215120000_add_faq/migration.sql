-- CreateEnum
CREATE TYPE "faq_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "faq_revision_action" AS ENUM ('CREATED', 'UPDATED', 'PUBLISHED', 'ARCHIVED', 'RESTORED');

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateTable
CREATE TABLE "faq_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "description" VARCHAR(200),
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faq_categories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_faq_category_name" CHECK (char_length("name") BETWEEN 2 AND 80),
    CONSTRAINT "ck_faq_category_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") BETWEEN 2 AND 80),
    CONSTRAINT "ck_faq_category_description" CHECK ("description" IS NULL OR char_length("description") <= 200),
    CONSTRAINT "ck_faq_category_sort_order" CHECK ("sort_order" BETWEEN 0 AND 999)
);

-- CreateTable
CREATE TABLE "faqs" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "question" VARCHAR(150) NOT NULL,
    "answer_html" TEXT NOT NULL,
    "answer_text" TEXT NOT NULL,
    "status" "faq_status" NOT NULL DEFAULT 'DRAFT',
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "featured_order" SMALLINT,
    "published_at" TIMESTAMPTZ(6),
    "published_by" UUID,
    "archived_at" TIMESTAMPTZ(6),
    "archive_reason" VARCHAR(300),
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faqs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_faq_question" CHECK (char_length("question") BETWEEN 5 AND 150),
    CONSTRAINT "ck_faq_answer_text" CHECK (char_length("answer_text") BETWEEN 20 AND 500),
    CONSTRAINT "ck_faq_answer_html" CHECK ("answer_html" <> ''),
    CONSTRAINT "ck_faq_featured_published" CHECK ("is_featured" = false OR "status" = 'PUBLISHED'),
    CONSTRAINT "ck_faq_featured_order" CHECK ("is_featured" = false OR ("featured_order" IS NOT NULL AND "featured_order" BETWEEN 0 AND 4)),
    CONSTRAINT "ck_faq_featured_order_null" CHECK ("is_featured" = true OR "featured_order" IS NULL),
    CONSTRAINT "ck_faq_published_at" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL),
    CONSTRAINT "ck_faq_archive" CHECK ("status" <> 'ARCHIVED' OR ("archived_at" IS NOT NULL AND char_length("archive_reason") BETWEEN 10 AND 300)),
    CONSTRAINT "ck_faq_answer_html_safe" CHECK ("answer_html" !~* '<(script|style|iframe|object|embed|img)')
);

-- CreateTable
CREATE TABLE "faq_revisions" (
    "id" UUID NOT NULL,
    "faq_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "action" "faq_revision_action" NOT NULL,
    "snapshot" JSONB NOT NULL,
    "changed_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faq_revisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_faq_revision_number" CHECK ("revision_number" >= 1),
    CONSTRAINT "ck_faq_revision_snapshot" CHECK (jsonb_typeof("snapshot") = 'object')
);

-- CreateIndex
CREATE UNIQUE INDEX "faq_categories_slug_key" ON "faq_categories"("slug");
CREATE UNIQUE INDEX "faq_categories_name_lower_key" ON "faq_categories"(lower("name"));
CREATE INDEX "faq_categories_active_sort_idx" ON "faq_categories"("is_active", "sort_order");
CREATE INDEX "faqs_public_list_idx" ON "faqs"("status", "category_id", "published_at" DESC) WHERE "status" = 'PUBLISHED';
CREATE INDEX "faqs_featured_idx" ON "faqs"("is_featured", "featured_order") WHERE "is_featured" = true AND "status" = 'PUBLISHED';
CREATE INDEX "faqs_category_status_idx" ON "faqs"("category_id", "status");
CREATE INDEX "faqs_question_trgm_idx" ON "faqs" USING GIN (lower("question") gin_trgm_ops);
CREATE INDEX "faqs_answer_text_trgm_idx" ON "faqs" USING GIN (lower("answer_text") gin_trgm_ops);
CREATE UNIQUE INDEX "faqs_featured_order_key" ON "faqs"("featured_order") WHERE "is_featured" = true;
CREATE UNIQUE INDEX "faq_revisions_faq_id_revision_number_key" ON "faq_revisions"("faq_id", "revision_number");
CREATE INDEX "faq_revisions_faq_revision_idx" ON "faq_revisions"("faq_id", "revision_number" DESC);

-- AddForeignKey
ALTER TABLE "faq_categories"
    ADD CONSTRAINT "faq_categories_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "faq_categories_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "faqs"
    ADD CONSTRAINT "faqs_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "faq_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "faqs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "faqs_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "faqs_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "faq_revisions"
    ADD CONSTRAINT "faq_revisions_faq_id_fkey" FOREIGN KEY ("faq_id") REFERENCES "faqs"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "faq_revisions_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Maksimal lima FAQ unggulan, sebagai pertahanan tambahan di luar validasi aplikasi.
CREATE OR REPLACE FUNCTION fn_faq_featured_limit() RETURNS trigger AS $$
DECLARE
    featured_count INTEGER;
BEGIN
    IF NEW."is_featured" THEN
        SELECT count(*) INTO featured_count
        FROM "faqs"
        WHERE "is_featured" = true AND "id" <> NEW."id";

        IF featured_count >= 5 THEN
            RAISE EXCEPTION 'maksimal 5 FAQ unggulan';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER faq_featured_limit
BEFORE INSERT OR UPDATE OF "is_featured" ON "faqs"
FOR EACH ROW EXECUTE FUNCTION fn_faq_featured_limit();

-- Revisi append-only.
CREATE OR REPLACE FUNCTION fn_faq_revision_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'revisi FAQ tidak dapat diubah atau dihapus';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER faq_revision_immutable
BEFORE UPDATE OR DELETE ON "faq_revisions"
FOR EACH ROW EXECUTE FUNCTION fn_faq_revision_immutable();

-- FAQ tidak dapat dihapus.
CREATE OR REPLACE FUNCTION fn_faq_reject_delete() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'FAQ tidak boleh dihapus';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER faqs_no_delete
BEFORE DELETE ON "faqs"
FOR EACH ROW EXECUTE FUNCTION fn_faq_reject_delete();
