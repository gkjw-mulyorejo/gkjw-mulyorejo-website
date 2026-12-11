-- Dokumen berpindah dari object storage ke tautan Google Drive.
-- Migrasi ini hanya aman bila belum ada versi dokumen yang tersimpan.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "document_versions") THEN
        RAISE EXCEPTION 'document_versions sudah berisi data; pindahkan berkas ke Google Drive secara manual sebelum migrasi';
    END IF;
END $$;

ALTER TABLE "document_versions"
    DROP CONSTRAINT "ck_document_version_size",
    DROP CONSTRAINT "ck_document_version_checksum",
    DROP CONSTRAINT "ck_document_version_bucket",
    DROP CONSTRAINT "ck_document_version_filename";

DROP INDEX "document_versions_storage_key_key";
DROP INDEX "document_versions_bucket_idx";

ALTER TABLE "document_versions"
    ADD COLUMN "drive_url" VARCHAR(1000),
    ADD COLUMN "drive_file_id" VARCHAR(100),
    ALTER COLUMN "original_filename" DROP NOT NULL,
    ALTER COLUMN "size_bytes" DROP NOT NULL;

ALTER TABLE "document_versions"
    DROP COLUMN "storage_key",
    DROP COLUMN "storage_bucket",
    DROP COLUMN "public_id",
    DROP COLUMN "checksum_sha256";

ALTER TABLE "document_versions"
    ALTER COLUMN "drive_url" SET NOT NULL,
    ALTER COLUMN "drive_file_id" SET NOT NULL,
    ADD CONSTRAINT "ck_document_version_drive_url" CHECK ("drive_url" ~ '^https://(drive\.google\.com|drive\.usercontent\.google\.com)/'),
    ADD CONSTRAINT "ck_document_version_drive_file_id" CHECK ("drive_file_id" ~ '^[A-Za-z0-9_-]{10,100}$'),
    ADD CONSTRAINT "ck_document_version_size" CHECK ("size_bytes" IS NULL OR "size_bytes" BETWEEN 1 AND 20971520),
    ADD CONSTRAINT "ck_document_version_filename" CHECK ("original_filename" IS NULL OR char_length("original_filename") BETWEEN 1 AND 255);

CREATE UNIQUE INDEX "document_versions_document_id_drive_file_id_key" ON "document_versions"("document_id", "drive_file_id");
