-- CreateEnum
CREATE TYPE "document_category" AS ENUM ('ADMINISTRASI', 'KEUANGAN', 'HUKUM', 'NOTULEN', 'KEBIJAKAN', 'LAINNYA');

-- CreateEnum
CREATE TYPE "document_visibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "document_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "document_reset_period" AS ENUM ('YEAR', 'NEVER');

-- Pencarian judul dokumen memakai trigram.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateTable
CREATE TABLE "document_number_rules" (
    "id" UUID NOT NULL,
    "category" "document_category" NOT NULL,
    "code" VARCHAR(5) NOT NULL,
    "format" VARCHAR(100) NOT NULL,
    "next_number" INTEGER NOT NULL DEFAULT 1,
    "reset_period" "document_reset_period" NOT NULL DEFAULT 'YEAR',
    "last_reset_year" INTEGER,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_number_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "document_number" VARCHAR(100),
    "category" "document_category" NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "document_date" DATE NOT NULL,
    "visibility" "document_visibility" NOT NULL DEFAULT 'PRIVATE',
    "status" "document_status" NOT NULL DEFAULT 'ACTIVE',
    "administration_id" UUID,
    "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "issued_at" TIMESTAMPTZ(6),
    "archived_at" TIMESTAMPTZ(6),
    "archive_reason" TEXT,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "original_filename" VARCHAR(255) NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "storage_bucket" VARCHAR(30) NOT NULL,
    "public_id" VARCHAR(500),
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum_sha256" CHAR(64) NOT NULL,
    "change_note" VARCHAR(300),
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

-- Constraint aturan nomor
ALTER TABLE "document_number_rules"
    ADD CONSTRAINT "ck_document_number_rule_code" CHECK ("code" ~ '^[A-Z]{2,5}$'),
    ADD CONSTRAINT "ck_document_number_rule_format_length" CHECK (char_length("format") BETWEEN 5 AND 100),
    ADD CONSTRAINT "ck_document_number_rule_format_sequence" CHECK ("format" ~ '\{seq(:[1-6])?\}'),
    ADD CONSTRAINT "ck_document_number_rule_next_number" CHECK ("next_number" >= 1);

-- Constraint dokumen
ALTER TABLE "documents"
    ADD CONSTRAINT "ck_document_title" CHECK (char_length("title") BETWEEN 3 AND 150),
    ADD CONSTRAINT "ck_document_description" CHECK ("description" IS NULL OR char_length("description") <= 500),
    ADD CONSTRAINT "ck_document_date_lower" CHECK ("document_date" >= DATE '1900-01-01'),
    ADD CONSTRAINT "ck_document_number" CHECK ("document_number" IS NULL OR (char_length("document_number") BETWEEN 3 AND 100 AND "issued_at" IS NOT NULL)),
    ADD CONSTRAINT "ck_document_archive" CHECK ("status" <> 'ARCHIVED' OR ("archived_at" IS NOT NULL AND char_length("archive_reason") BETWEEN 10 AND 300)),
    ADD CONSTRAINT "ck_document_metadata_object" CHECK (jsonb_typeof("metadata") = 'object'),
    ADD CONSTRAINT "ck_document_metadata_size" CHECK (pg_column_size("metadata") <= 2048),
    ADD CONSTRAINT "ck_document_tags" CHECK (array_length("tags", 1) IS NULL OR array_length("tags", 1) <= 10);

-- Constraint versi
ALTER TABLE "document_versions"
    ADD CONSTRAINT "ck_document_version_number" CHECK ("version_number" BETWEEN 1 AND 50),
    ADD CONSTRAINT "ck_document_version_mime" CHECK ("mime_type" IN (
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )),
    ADD CONSTRAINT "ck_document_version_size" CHECK ("size_bytes" BETWEEN 1 AND 20971520),
    ADD CONSTRAINT "ck_document_version_checksum" CHECK ("checksum_sha256" ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT "ck_document_version_bucket" CHECK ("storage_bucket" IN ('public-documents', 'private-documents')),
    ADD CONSTRAINT "ck_document_version_filename" CHECK (char_length("original_filename") BETWEEN 1 AND 255),
    ADD CONSTRAINT "ck_document_version_change_note" CHECK ("change_note" IS NULL OR char_length("change_note") BETWEEN 5 AND 300);

-- Unique constraint
CREATE UNIQUE INDEX "document_number_rules_category_key" ON "document_number_rules"("category");
CREATE UNIQUE INDEX "document_number_rules_code_key" ON "document_number_rules"("code");
CREATE UNIQUE INDEX "documents_document_number_key" ON "documents"("document_number");
CREATE UNIQUE INDEX "document_versions_document_id_version_number_key" ON "document_versions"("document_id", "version_number");
CREATE UNIQUE INDEX "document_versions_storage_key_key" ON "document_versions"("storage_key");
CREATE UNIQUE INDEX "document_versions_current_key" ON "document_versions"("document_id") WHERE "is_current" = true;

-- Index
CREATE INDEX "documents_public_list_idx" ON "documents"("visibility", "status", "document_date" DESC);
CREATE INDEX "documents_category_list_idx" ON "documents"("category", "status", "document_date" DESC);
CREATE INDEX "documents_administration_id_idx" ON "documents"("administration_id");
CREATE INDEX "documents_issued_at_idx" ON "documents"("issued_at" DESC);
CREATE INDEX "documents_tags_idx" ON "documents" USING GIN ("tags");
CREATE INDEX "documents_title_trgm_idx" ON "documents" USING GIN (lower("title") gin_trgm_ops);
CREATE INDEX "document_versions_document_version_idx" ON "document_versions"("document_id", "version_number" DESC);
CREATE INDEX "document_versions_current_idx" ON "document_versions"("is_current") WHERE "is_current" = true;
CREATE INDEX "document_versions_bucket_idx" ON "document_versions"("storage_bucket");

-- Foreign keys
ALTER TABLE "document_number_rules"
    ADD CONSTRAINT "document_number_rules_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "documents"
    ADD CONSTRAINT "documents_administration_id_fkey" FOREIGN KEY ("administration_id") REFERENCES "administrations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "documents_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "documents_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "document_versions"
    ADD CONSTRAINT "document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "document_versions_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tanggal dokumen tidak boleh melewati hari ini WIB.
CREATE OR REPLACE FUNCTION fn_documents_date_guard() RETURNS trigger AS $$
BEGIN
    IF NEW."document_date" > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date THEN
        RAISE EXCEPTION 'document_date tidak boleh melewati hari ini';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER documents_date_guard
BEFORE INSERT OR UPDATE OF "document_date" ON "documents"
FOR EACH ROW EXECUTE FUNCTION fn_documents_date_guard();

-- Nomor, kategori, dan issued_at immutable setelah nomor terbit.
CREATE OR REPLACE FUNCTION fn_documents_immutable_number() RETURNS trigger AS $$
BEGIN
    IF OLD."document_number" IS NOT NULL AND (
        NEW."document_number" IS DISTINCT FROM OLD."document_number"
        OR NEW."category" IS DISTINCT FROM OLD."category"
        OR NEW."issued_at" IS DISTINCT FROM OLD."issued_at"
    ) THEN
        RAISE EXCEPTION 'nomor, kategori, dan issued_at dokumen tidak dapat diubah';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER documents_immutable_number
BEFORE UPDATE ON "documents"
FOR EACH ROW EXECUTE FUNCTION fn_documents_immutable_number();

-- Tidak ada penghapusan dokumen/versi.
CREATE OR REPLACE FUNCTION fn_documents_reject_delete() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'dokumen dan versi tidak boleh dihapus';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER documents_no_delete
BEFORE DELETE ON "documents"
FOR EACH ROW EXECUTE FUNCTION fn_documents_reject_delete();

CREATE TRIGGER document_versions_no_delete
BEFORE DELETE ON "document_versions"
FOR EACH ROW EXECUTE FUNCTION fn_documents_reject_delete();

-- updated_at otomatis.
CREATE OR REPLACE FUNCTION fn_documents_updated_at() RETURNS trigger AS $$
BEGIN
    NEW."updated_at" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER documents_updated_at
BEFORE UPDATE ON "documents"
FOR EACH ROW EXECUTE FUNCTION fn_documents_updated_at();

CREATE TRIGGER document_number_rules_updated_at
BEFORE UPDATE ON "document_number_rules"
FOR EACH ROW EXECUTE FUNCTION fn_documents_updated_at();
