CREATE EXTENSION IF NOT EXISTS btree_gist;

-- CreateTable
CREATE TABLE "website_settings" (
    "id" SMALLINT NOT NULL,
    "church_name" VARCHAR(120) NOT NULL,
    "tagline" VARCHAR(120),
    "description" VARCHAR(500),
    "logo_url" TEXT,
    "logo_alt_text" VARCHAR(120),
    "favicon_url" TEXT,
    "address" VARCHAR(300),
    "phone" VARCHAR(20),
    "whatsapp" VARCHAR(15),
    "email" VARCHAR(120),
    "map_url" TEXT,
    "social_links" JSONB NOT NULL DEFAULT '[]',
    "footer_about" VARCHAR(300),
    "footer_copyright" VARCHAR(120),
    "meta_title" VARCHAR(60),
    "meta_description" VARCHAR(160),
    "og_image_url" TEXT,
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Jakarta',
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "website_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_website_settings_singleton" CHECK ("id" = 1),
    CONSTRAINT "ck_website_settings_name" CHECK (char_length("church_name") BETWEEN 3 AND 120),
    CONSTRAINT "ck_website_settings_tagline" CHECK ("tagline" IS NULL OR char_length("tagline") <= 120),
    CONSTRAINT "ck_website_settings_description" CHECK ("description" IS NULL OR char_length("description") <= 500),
    CONSTRAINT "ck_website_settings_logo_alt" CHECK ("logo_alt_text" IS NULL OR char_length("logo_alt_text") <= 120),
    CONSTRAINT "ck_website_settings_address" CHECK ("address" IS NULL OR char_length("address") BETWEEN 10 AND 300),
    CONSTRAINT "ck_website_settings_phone" CHECK ("phone" IS NULL OR ("phone" ~ '^[0-9+().\-\s]{7,20}$')),
    CONSTRAINT "ck_website_settings_whatsapp" CHECK ("whatsapp" IS NULL OR "whatsapp" ~ '^62[0-9]{7,13}$'),
    CONSTRAINT "ck_website_settings_email" CHECK ("email" IS NULL OR "email" ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT "ck_website_settings_map_url" CHECK ("map_url" IS NULL OR "map_url" LIKE 'https://%'),
    CONSTRAINT "ck_website_settings_logo_url" CHECK ("logo_url" IS NULL OR "logo_url" LIKE 'https://%'),
    CONSTRAINT "ck_website_settings_favicon_url" CHECK ("favicon_url" IS NULL OR "favicon_url" LIKE 'https://%'),
    CONSTRAINT "ck_website_settings_og_url" CHECK ("og_image_url" IS NULL OR "og_image_url" LIKE 'https://%'),
    CONSTRAINT "ck_website_settings_social" CHECK ("social_links" IS NULL OR (jsonb_typeof("social_links") = 'array' AND jsonb_array_length("social_links") <= 6)),
    CONSTRAINT "ck_website_settings_meta_title" CHECK ("meta_title" IS NULL OR char_length("meta_title") <= 60),
    CONSTRAINT "ck_website_settings_meta_description" CHECK ("meta_description" IS NULL OR char_length("meta_description") <= 160),
    CONSTRAINT "ck_website_settings_timezone" CHECK ("timezone" = 'Asia/Jakarta')
);

-- CreateTable
CREATE TABLE "navigation_items" (
    "id" UUID NOT NULL,
    "location" VARCHAR(10) NOT NULL DEFAULT 'HEADER',
    "parent_id" UUID,
    "group_label" VARCHAR(40),
    "group_order" SMALLINT NOT NULL DEFAULT 0,
    "label" VARCHAR(50) NOT NULL,
    "link_type" VARCHAR(10) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "target" VARCHAR(6) NOT NULL DEFAULT 'SELF',
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "navigation_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_navigation_location" CHECK ("location" IN ('HEADER', 'FOOTER')),
    CONSTRAINT "ck_navigation_link_type" CHECK ("link_type" IN ('INTERNAL', 'EXTERNAL')),
    CONSTRAINT "ck_navigation_target" CHECK ("target" IN ('SELF', 'BLANK')),
    CONSTRAINT "ck_navigation_label" CHECK (char_length("label") BETWEEN 1 AND 50),
    CONSTRAINT "ck_navigation_url" CHECK (char_length("url") BETWEEN 1 AND 500),
    CONSTRAINT "ck_navigation_url_format" CHECK (
        ("link_type" = 'INTERNAL' AND "url" LIKE '/%' AND "url" NOT LIKE '//%')
        OR ("link_type" = 'EXTERNAL' AND "url" LIKE 'https://%')
    ),
    CONSTRAINT "ck_navigation_header_group" CHECK ("location" <> 'HEADER' OR "group_label" IS NULL),
    CONSTRAINT "ck_navigation_footer_group" CHECK (
        "location" <> 'FOOTER'
        OR ("group_label" IS NOT NULL AND char_length("group_label") BETWEEN 1 AND 40)
    ),
    CONSTRAINT "ck_navigation_sort_order" CHECK ("sort_order" BETWEEN 0 AND 999),
    CONSTRAINT "ck_navigation_group_order" CHECK ("group_order" BETWEEN 0 AND 9),
    CONSTRAINT "ck_navigation_parent_self" CHECK ("parent_id" IS NULL OR "parent_id" <> "id")
);

-- CreateTable
CREATE TABLE "announcement_bars" (
    "id" UUID NOT NULL,
    "message" VARCHAR(200) NOT NULL,
    "link_label" VARCHAR(40),
    "link_url" VARCHAR(500),
    "link_type" VARCHAR(10),
    "starts_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_bars_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_announcement_message" CHECK (char_length("message") BETWEEN 5 AND 200),
    CONSTRAINT "ck_announcement_period" CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at"),
    CONSTRAINT "ck_announcement_link" CHECK (
        ("link_label" IS NULL AND "link_url" IS NULL AND "link_type" IS NULL)
        OR ("link_label" IS NOT NULL AND "link_url" IS NOT NULL AND "link_type" IN ('INTERNAL', 'EXTERNAL'))
    ),
    CONSTRAINT "ck_announcement_link_url" CHECK (
        "link_url" IS NULL
        OR ("link_type" = 'INTERNAL' AND "link_url" LIKE '/%' AND "link_url" NOT LIKE '//%')
        OR ("link_type" = 'EXTERNAL' AND "link_url" LIKE 'https://%')
    ),
    CONSTRAINT "ck_announcement_sort_order" CHECK ("sort_order" BETWEEN 0 AND 999)
);

-- CreateTable
CREATE TABLE "seasonal_themes" (
    "id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "description" VARCHAR(200),
    "primary_color" VARCHAR(7) NOT NULL,
    "accent_color" VARCHAR(7) NOT NULL,
    "surface_color" VARCHAR(7) NOT NULL,
    "hero_image_url" TEXT,
    "hero_alt_text" VARCHAR(150),
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "force_active" BOOLEAN NOT NULL DEFAULT false,
    "activated_at" TIMESTAMPTZ(6),
    "activated_by" UUID,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seasonal_themes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ck_seasonal_theme_name" CHECK (char_length("name") BETWEEN 3 AND 60),
    CONSTRAINT "ck_seasonal_theme_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") BETWEEN 3 AND 60),
    CONSTRAINT "ck_seasonal_theme_description" CHECK ("description" IS NULL OR char_length("description") <= 200),
    CONSTRAINT "ck_seasonal_theme_primary" CHECK ("primary_color" ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT "ck_seasonal_theme_accent" CHECK ("accent_color" ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT "ck_seasonal_theme_surface" CHECK ("surface_color" ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT "ck_seasonal_theme_period" CHECK (
        "is_enabled" = false
        OR ("starts_at" IS NOT NULL AND "ends_at" IS NOT NULL AND "ends_at" > "starts_at")
    ),
    CONSTRAINT "ck_seasonal_theme_hero" CHECK (
        "hero_image_url" IS NULL
        OR ("hero_image_url" LIKE 'https://%' AND "hero_alt_text" IS NOT NULL AND char_length("hero_alt_text") BETWEEN 5 AND 150)
    )
);

-- CreateIndex
CREATE UNIQUE INDEX "seasonal_themes_slug_key" ON "seasonal_themes"("slug");
CREATE UNIQUE INDEX "navigation_items_root_label_key" ON "navigation_items"("location", lower("label")) WHERE "parent_id" IS NULL;
CREATE UNIQUE INDEX "navigation_items_child_label_key" ON "navigation_items"("location", "parent_id", lower("label")) WHERE "parent_id" IS NOT NULL;
CREATE INDEX "navigation_items_location_parent_sort_idx" ON "navigation_items"("location", "parent_id", "sort_order");
CREATE INDEX "navigation_items_location_active_sort_idx" ON "navigation_items"("location", "is_active", "sort_order");
CREATE INDEX "navigation_items_label_trgm_idx" ON "navigation_items" USING GIN (lower("label") gin_trgm_ops);
CREATE INDEX "announcement_bars_active_period_idx" ON "announcement_bars"("is_active", "starts_at", "ends_at", "sort_order");
CREATE INDEX "announcement_bars_ends_at_idx" ON "announcement_bars"("ends_at") WHERE "is_active" = true;
CREATE INDEX "seasonal_themes_enabled_period_idx" ON "seasonal_themes"("is_enabled", "starts_at", "ends_at");
CREATE UNIQUE INDEX "seasonal_themes_force_active_key" ON "seasonal_themes"("force_active") WHERE "force_active" = true;

-- AddForeignKey
ALTER TABLE "website_settings"
    ADD CONSTRAINT "website_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "navigation_items"
    ADD CONSTRAINT "navigation_items_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "navigation_items"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "navigation_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "navigation_items_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "announcement_bars"
    ADD CONSTRAINT "announcement_bars_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "announcement_bars_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "seasonal_themes"
    ADD CONSTRAINT "seasonal_themes_activated_by_fkey" FOREIGN KEY ("activated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "seasonal_themes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "seasonal_themes_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Periode tema musiman tidak boleh tumpang tindih.
ALTER TABLE "seasonal_themes"
    ADD CONSTRAINT "ex_seasonal_themes_period" EXCLUDE USING gist (
        tstzrange("starts_at", "ends_at", '[)') WITH &&
    ) WHERE ("is_enabled" AND "starts_at" IS NOT NULL AND "ends_at" IS NOT NULL);

-- Trigger updated_at settings.
CREATE OR REPLACE FUNCTION fn_website_settings_updated_at() RETURNS trigger AS $$
BEGIN
    NEW."updated_at" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER website_settings_updated_at
BEFORE UPDATE ON "website_settings"
FOR EACH ROW EXECUTE FUNCTION fn_website_settings_updated_at();

-- Navigasi maksimal dua level dan induk harus berada di lokasi yang sama.
CREATE OR REPLACE FUNCTION fn_navigation_depth_guard() RETURNS trigger AS $$
DECLARE
    parent_parent_id UUID;
    parent_location VARCHAR(10);
BEGIN
    IF NEW."parent_id" IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT "parent_id", "location"
    INTO parent_parent_id, parent_location
    FROM "navigation_items"
    WHERE "id" = NEW."parent_id";

    IF NOT FOUND THEN
        RAISE EXCEPTION 'induk menu tidak ditemukan';
    END IF;

    IF parent_location <> NEW."location" THEN
        RAISE EXCEPTION 'induk menu harus berada di lokasi yang sama';
    END IF;

    IF parent_parent_id IS NOT NULL THEN
        RAISE EXCEPTION 'submenu maksimal dua level';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER navigation_depth_guard
BEFORE INSERT OR UPDATE OF "parent_id", "location" ON "navigation_items"
FOR EACH ROW EXECUTE FUNCTION fn_navigation_depth_guard();

-- Maksimal lima pengumuman aktif bersamaan.
CREATE OR REPLACE FUNCTION fn_announcement_active_limit() RETURNS trigger AS $$
DECLARE
    active_count INTEGER;
BEGIN
    IF NOT NEW."is_active" THEN
        RETURN NEW;
    END IF;

    SELECT count(*) INTO active_count
    FROM "announcement_bars"
    WHERE "is_active" = true AND "id" <> NEW."id";

    IF active_count >= 5 THEN
        RAISE EXCEPTION 'maksimal 5 pengumuman aktif bersamaan';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER announcement_active_limit
BEFORE INSERT OR UPDATE OF "is_active" ON "announcement_bars"
FOR EACH ROW EXECUTE FUNCTION fn_announcement_active_limit();
