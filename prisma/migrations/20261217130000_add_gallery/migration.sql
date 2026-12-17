CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateTable
CREATE TABLE "gallery_images" (
    "id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" VARCHAR(300),
    "documentation_date" DATE NOT NULL,
    "storage_key" TEXT NOT NULL,
    "public_id" TEXT,
    "url" TEXT NOT NULL,
    "original_filename" VARCHAR(255),
    "alt_text" VARCHAR(150) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "aspect_ratio" DECIMAL(5,4) NOT NULL,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "published_at" TIMESTAMPTZ(6),
    "consent_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "gallery_images_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_gallery_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") BETWEEN 3 AND 120),
    CONSTRAINT "ck_gallery_title" CHECK (char_length("title") BETWEEN 3 AND 150),
    CONSTRAINT "ck_gallery_description" CHECK ("description" IS NULL OR char_length("description") <= 300),
    CONSTRAINT "ck_gallery_alt_text" CHECK (char_length("alt_text") BETWEEN 5 AND 150),
    CONSTRAINT "ck_gallery_original_filename" CHECK ("original_filename" IS NULL OR char_length("original_filename") <= 255),
    CONSTRAINT "ck_gallery_mime_type" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT "ck_gallery_size_bytes" CHECK ("size_bytes" BETWEEN 1 AND 5242880),
    CONSTRAINT "ck_gallery_width" CHECK ("width" BETWEEN 300 AND 6000),
    CONSTRAINT "ck_gallery_height" CHECK ("height" BETWEEN 300 AND 6000),
    CONSTRAINT "ck_gallery_aspect_ratio" CHECK ("aspect_ratio" BETWEEN 0.99 AND 1.01),
    CONSTRAINT "ck_gallery_sort_order" CHECK ("sort_order" BETWEEN 0 AND 999),
    CONSTRAINT "ck_gallery_published_at" CHECK ("is_published" = false OR "published_at" IS NOT NULL),
    CONSTRAINT "ck_gallery_documentation_date_min" CHECK ("documentation_date" >= DATE '1900-01-01'),
    CONSTRAINT "ck_gallery_deleted" CHECK ("deleted_at" IS NULL OR "is_published" = false),
    CONSTRAINT "ck_gallery_url" CHECK ("url" LIKE 'https://%')
);

-- CreateIndex
CREATE UNIQUE INDEX "gallery_images_slug_key" ON "gallery_images"("slug");
CREATE UNIQUE INDEX "gallery_images_storage_key_key" ON "gallery_images"("storage_key");
CREATE UNIQUE INDEX "gallery_images_public_id_key" ON "gallery_images"("public_id");
CREATE INDEX "gallery_images_is_published_documentation_date_created_at_idx" ON "gallery_images"("is_published", "documentation_date" DESC, "created_at" DESC) WHERE "deleted_at" IS NULL;
CREATE INDEX "gallery_images_documentation_date_idx" ON "gallery_images"("documentation_date" DESC) WHERE "deleted_at" IS NULL;
CREATE INDEX "gallery_images_sort_order_documentation_date_idx" ON "gallery_images"("sort_order", "documentation_date" DESC) WHERE "is_published" AND "deleted_at" IS NULL;
CREATE INDEX "gallery_images_title_trgm_idx" ON "gallery_images" USING GIN (lower("title") gin_trgm_ops);
CREATE INDEX "gallery_images_description_trgm_idx" ON "gallery_images" USING GIN (lower("description") gin_trgm_ops);
CREATE INDEX "gallery_images_deleted_at_idx" ON "gallery_images"("deleted_at") WHERE "deleted_at" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "gallery_images"
    ADD CONSTRAINT "gallery_images_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tanggal dokumentasi tidak boleh melewati hari ini.
CREATE OR REPLACE FUNCTION fn_gallery_documentation_date_guard() RETURNS trigger AS $$
BEGIN
    IF NEW."documentation_date" > CURRENT_DATE THEN
        RAISE EXCEPTION 'tanggal dokumentasi tidak boleh melewati hari ini'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gallery_documentation_date_guard
BEFORE INSERT OR UPDATE OF "documentation_date" ON "gallery_images"
FOR EACH ROW EXECUTE FUNCTION fn_gallery_documentation_date_guard();

-- published_at diisi saat foto pertama kali terbit; tidak dikosongkan saat unpublish.
CREATE OR REPLACE FUNCTION fn_gallery_published_at_guard() RETURNS trigger AS $$
BEGIN
    IF NEW."is_published" AND NEW."published_at" IS NULL THEN
        NEW."published_at" = CURRENT_TIMESTAMP;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gallery_published_at_guard
BEFORE INSERT OR UPDATE OF "is_published", "published_at" ON "gallery_images"
FOR EACH ROW EXECUTE FUNCTION fn_gallery_published_at_guard();

-- Soft delete selalu menyembunyikan foto dari publik.
CREATE OR REPLACE FUNCTION fn_gallery_soft_delete_guard() RETURNS trigger AS $$
BEGIN
    IF NEW."deleted_at" IS NOT NULL THEN
        NEW."is_published" = false;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gallery_soft_delete_guard
BEFORE INSERT OR UPDATE OF "deleted_at" ON "gallery_images"
FOR EACH ROW EXECUTE FUNCTION fn_gallery_soft_delete_guard();
