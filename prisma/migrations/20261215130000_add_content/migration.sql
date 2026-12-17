-- CreateEnum
CREATE TYPE "content_type" AS ENUM ('NEWS', 'ANNOUNCEMENT', 'DEVOTIONAL', 'PAGE');

-- CreateEnum
CREATE TYPE "content_status" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "content_revision_action" AS ENUM ('CREATED', 'UPDATED', 'PUBLISHED', 'SCHEDULED', 'SCHEDULE_CANCELLED', 'ARCHIVED', 'RESTORED', 'SEO_UPDATED');

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateTable
CREATE TABLE "content_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "description" VARCHAR(200),
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_categories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_content_category_name" CHECK (char_length("name") BETWEEN 2 AND 80),
    CONSTRAINT "ck_content_category_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") BETWEEN 2 AND 80),
    CONSTRAINT "ck_content_category_description" CHECK ("description" IS NULL OR char_length("description") <= 200),
    CONSTRAINT "ck_content_category_sort_order" CHECK ("sort_order" BETWEEN 0 AND 999)
);

-- CreateTable
CREATE TABLE "content_tags" (
    "id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_tags_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_content_tag_name" CHECK (char_length("name") BETWEEN 1 AND 40),
    CONSTRAINT "ck_content_tag_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") BETWEEN 1 AND 40)
);

-- CreateTable
CREATE TABLE "content" (
    "id" UUID NOT NULL,
    "type" "content_type" NOT NULL,
    "category_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "excerpt" VARCHAR(300),
    "body" TEXT NOT NULL,
    "status" "content_status" NOT NULL DEFAULT 'DRAFT',
    "event_id" UUID,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "meta_title" VARCHAR(60),
    "meta_description" VARCHAR(160),
    "og_title" VARCHAR(70),
    "og_description" VARCHAR(200),
    "og_image_url" TEXT,
    "scheduled_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "archived_at" TIMESTAMPTZ(6),
    "archive_reason" VARCHAR(300),
    "published_by" UUID,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_content_title" CHECK (char_length("title") BETWEEN 5 AND 150),
    CONSTRAINT "ck_content_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") BETWEEN 3 AND 120),
    CONSTRAINT "ck_content_excerpt" CHECK ("excerpt" IS NULL OR char_length("excerpt") <= 300),
    CONSTRAINT "ck_content_body" CHECK (char_length("body") BETWEEN 50 AND 50000),
    CONSTRAINT "ck_content_meta_title" CHECK ("meta_title" IS NULL OR char_length("meta_title") <= 60),
    CONSTRAINT "ck_content_meta_description" CHECK ("meta_description" IS NULL OR char_length("meta_description") <= 160),
    CONSTRAINT "ck_content_og_title" CHECK ("og_title" IS NULL OR char_length("og_title") <= 70),
    CONSTRAINT "ck_content_og_description" CHECK ("og_description" IS NULL OR char_length("og_description") <= 200),
    CONSTRAINT "ck_content_scheduled_at" CHECK ("status" <> 'SCHEDULED' OR "scheduled_at" IS NOT NULL),
    CONSTRAINT "ck_content_published_at" CHECK ("status" <> 'PUBLISHED' OR "published_at" IS NOT NULL),
    CONSTRAINT "ck_content_archive" CHECK ("status" <> 'ARCHIVED' OR ("archived_at" IS NOT NULL AND char_length("archive_reason") BETWEEN 10 AND 300)),
    CONSTRAINT "ck_content_schedule_order" CHECK ("scheduled_at" IS NULL OR "published_at" IS NULL OR "scheduled_at" <= "published_at")
);

-- CreateTable
CREATE TABLE "content_tag_assignments" (
    "content_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,

    CONSTRAINT "content_tag_assignments_pkey" PRIMARY KEY ("content_id", "tag_id")
);

-- CreateTable
CREATE TABLE "content_media" (
    "id" UUID NOT NULL,
    "content_id" UUID NOT NULL,
    "is_cover" BOOLEAN NOT NULL DEFAULT false,
    "storage_key" TEXT NOT NULL,
    "public_id" TEXT,
    "url" TEXT NOT NULL,
    "alt_text" VARCHAR(150) NOT NULL,
    "caption" VARCHAR(200),
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "aspect_ratio" DECIMAL(5,4) NOT NULL,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "consent_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_media_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_content_media_alt" CHECK (char_length("alt_text") BETWEEN 5 AND 150),
    CONSTRAINT "ck_content_media_caption" CHECK ("caption" IS NULL OR char_length("caption") <= 200),
    CONSTRAINT "ck_content_media_mime" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT "ck_content_media_size" CHECK ("size_bytes" BETWEEN 1 AND 5242880),
    CONSTRAINT "ck_content_media_dimensions" CHECK ("width" BETWEEN 300 AND 6000 AND "height" BETWEEN 300 AND 6000),
    CONSTRAINT "ck_content_media_aspect" CHECK ("aspect_ratio" > 0),
    CONSTRAINT "ck_content_media_sort" CHECK ("sort_order" BETWEEN 0 AND 9)
);

-- CreateTable
CREATE TABLE "content_revisions" (
    "id" UUID NOT NULL,
    "content_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "action" "content_revision_action" NOT NULL,
    "snapshot" JSONB NOT NULL,
    "changed_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_revisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_content_revision_number" CHECK ("revision_number" >= 1),
    CONSTRAINT "ck_content_revision_snapshot" CHECK (jsonb_typeof("snapshot") = 'object')
);

-- CreateIndex
CREATE UNIQUE INDEX "content_categories_slug_key" ON "content_categories"("slug");
CREATE UNIQUE INDEX "content_categories_name_active_key" ON "content_categories"(lower("name")) WHERE "is_active" = true;
CREATE INDEX "content_categories_active_sort_idx" ON "content_categories"("is_active", "sort_order");
CREATE UNIQUE INDEX "content_tags_slug_key" ON "content_tags"("slug");
CREATE UNIQUE INDEX "content_tags_name_lower_key" ON "content_tags"(lower("name"));
CREATE INDEX "content_tags_name_trgm_idx" ON "content_tags" USING GIN (lower("name") gin_trgm_ops);
CREATE UNIQUE INDEX "content_slug_key" ON "content"("slug");
CREATE INDEX "content_public_list_idx" ON "content"("status", "published_at" DESC) WHERE "status" = 'PUBLISHED';
CREATE INDEX "content_type_status_idx" ON "content"("type", "status", "published_at" DESC);
CREATE INDEX "content_category_status_idx" ON "content"("category_id", "status");
CREATE INDEX "content_event_idx" ON "content"("event_id") WHERE "event_id" IS NOT NULL;
CREATE INDEX "content_scheduled_idx" ON "content"("scheduled_at") WHERE "status" = 'SCHEDULED';
CREATE INDEX "content_title_trgm_idx" ON "content" USING GIN (lower("title") gin_trgm_ops);
CREATE INDEX "content_excerpt_trgm_idx" ON "content" USING GIN (lower("excerpt") gin_trgm_ops);
CREATE INDEX "content_tag_assignments_tag_idx" ON "content_tag_assignments"("tag_id", "content_id");
CREATE UNIQUE INDEX "content_media_storage_key_key" ON "content_media"("storage_key");
CREATE UNIQUE INDEX "content_media_public_id_key" ON "content_media"("public_id");
CREATE UNIQUE INDEX "content_media_cover_key" ON "content_media"("content_id") WHERE "is_cover" = true AND "deleted_at" IS NULL;
CREATE INDEX "content_media_content_idx" ON "content_media"("content_id", "deleted_at", "sort_order");
CREATE UNIQUE INDEX "content_revisions_content_revision_key" ON "content_revisions"("content_id", "revision_number");
CREATE INDEX "content_revisions_content_idx" ON "content_revisions"("content_id", "revision_number" DESC);

-- AddForeignKey
ALTER TABLE "content_categories"
    ADD CONSTRAINT "content_categories_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "content_categories_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "content"
    ADD CONSTRAINT "content_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "content_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "content_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "content_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "content_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "content_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "content_tag_assignments"
    ADD CONSTRAINT "content_tag_assignments_content_id_fkey" FOREIGN KEY ("content_id") REFERENCES "content"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "content_tag_assignments_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "content_tags"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "content_media"
    ADD CONSTRAINT "content_media_content_id_fkey" FOREIGN KEY ("content_id") REFERENCES "content"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "content_media_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "content_revisions"
    ADD CONSTRAINT "content_revisions_content_id_fkey" FOREIGN KEY ("content_id") REFERENCES "content"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "content_revisions_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Maksimal sepuluh tag per konten.
CREATE OR REPLACE FUNCTION fn_content_tag_limit() RETURNS trigger AS $$
DECLARE
    tag_count INTEGER;
BEGIN
    SELECT count(*) INTO tag_count
    FROM "content_tag_assignments"
    WHERE "content_id" = NEW."content_id" AND "tag_id" <> NEW."tag_id";

    IF tag_count >= 10 THEN
        RAISE EXCEPTION 'maksimal 10 tag per konten';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_tag_limit
BEFORE INSERT ON "content_tag_assignments"
FOR EACH ROW EXECUTE FUNCTION fn_content_tag_limit();

-- Cover konten wajib 16:9 dengan toleransi 1%.
CREATE OR REPLACE FUNCTION fn_content_media_cover_ratio() RETURNS trigger AS $$
BEGIN
    IF NEW."is_cover" AND NEW."deleted_at" IS NULL THEN
        IF NEW."aspect_ratio" < 1.7600 OR NEW."aspect_ratio" > 1.7956 THEN
            RAISE EXCEPTION 'gambar cover harus 16:9';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_media_cover_ratio
BEFORE INSERT OR UPDATE OF "is_cover", "aspect_ratio", "deleted_at" ON "content_media"
FOR EACH ROW EXECUTE FUNCTION fn_content_media_cover_ratio();

-- Slug tidak boleh berubah setelah terbit.
CREATE OR REPLACE FUNCTION fn_content_slug_immutable() RETURNS trigger AS $$
BEGIN
    IF OLD."status" = 'PUBLISHED' AND NEW."slug" <> OLD."slug" THEN
        RAISE EXCEPTION 'slug konten tidak dapat diubah setelah terbit';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_slug_immutable
BEFORE UPDATE OF "slug" ON "content"
FOR EACH ROW EXECUTE FUNCTION fn_content_slug_immutable();

-- Arsip bersifat terminal.
CREATE OR REPLACE FUNCTION fn_content_archived_terminal() RETURNS trigger AS $$
BEGIN
    IF OLD."status" = 'ARCHIVED' THEN
        RAISE EXCEPTION 'konten yang diarsipkan tidak dapat diubah';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_archived_terminal
BEFORE UPDATE ON "content"
FOR EACH ROW EXECUTE FUNCTION fn_content_archived_terminal();

-- Revisi append-only.
CREATE OR REPLACE FUNCTION fn_content_revision_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'revisi konten tidak dapat diubah atau dihapus';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_revision_immutable
BEFORE UPDATE OR DELETE ON "content_revisions"
FOR EACH ROW EXECUTE FUNCTION fn_content_revision_immutable();

-- Konten tidak dapat dihapus.
CREATE OR REPLACE FUNCTION fn_content_reject_delete() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'konten tidak boleh dihapus';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_no_delete
BEFORE DELETE ON "content"
FOR EACH ROW EXECUTE FUNCTION fn_content_reject_delete();
