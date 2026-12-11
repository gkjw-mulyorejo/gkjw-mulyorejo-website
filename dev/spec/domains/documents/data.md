# Documents — Data

**Versi:** 0.2 · **Status:** Draft · **Domain:** `src/modules/documents` · **Terakhir diperbarui:** 2026-12-11

## 1. Peta tabel

| Tabel | Fungsi |
| :--- | :--- |
| `documents` | Metadata dokumen, nomor, visibilitas, status |
| `document_versions` | Tautan Drive per versi, current version |
| `document_number_rules` | Format dan sequence nomor per kategori |

```text
documents 1 ─── n document_versions
documents n ─── 0..1 administrations (administration_id)
document_number_rules 1 ─── 1 documents.category (logis, bukan FK)
```

## 2. Enum

| Enum | Nilai |
| :--- | :--- |
| `document_category` | `ADMINISTRASI`, `KEUANGAN`, `HUKUM`, `NOTULEN`, `KEBIJAKAN`, `LAINNYA` |
| `document_visibility` | `PUBLIC`, `PRIVATE` |
| `document_status` | `ACTIVE`, `ARCHIVED` |
| `document_reset_period` | `YEAR`, `NEVER` |

Disimpan sebagai `TEXT` + `CHECK`.

## 3. `documents`

| Kolom | Tipe | Null | Default | Catatan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `document_number` | text | yes | null | unik global; null hanya untuk migrasi |
| `category` | text | no | — | enum |
| `title` | text | no | — | 3–150 |
| `description` | text | yes | null | maks 500 |
| `document_date` | date | no | — | 1900-01-01 s.d. hari ini |
| `visibility` | text | no | `PRIVATE` | enum |
| `status` | text | no | `ACTIVE` | enum |
| `administration_id` | uuid | yes | null | FK `administrations.id` `SET NULL` |
| `tags` | text[] | no | `'{}'` | maks 10 |
| `metadata` | jsonb | no | `'{}'` | metadata kategori, maks 2 KB |
| `issued_at` | timestamptz | yes | null | diisi saat nomor dibuat |
| `archived_at` | timestamptz | yes | null | |
| `archive_reason` | text | yes | null | 10–300 |
| `created_by` | uuid | no | — | FK `users.id` |
| `updated_by` | uuid | no | — | FK `users.id` |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | |

Constraint:

- `UNIQUE (document_number)`.
- `CHECK (category IN ('ADMINISTRASI','KEUANGAN','HUKUM','NOTULEN','KEBIJAKAN','LAINNYA'))`.
- `CHECK (visibility IN ('PUBLIC','PRIVATE'))`.
- `CHECK (status IN ('ACTIVE','ARCHIVED'))`.
- `CHECK (char_length(title) BETWEEN 3 AND 150)`.
- `CHECK (description IS NULL OR char_length(description) <= 500)`.
- `CHECK (document_date >= DATE '1900-01-01')`.
- `CHECK (document_date <= CURRENT_DATE)` — trigger.
- `CHECK (document_number IS NULL OR (char_length(document_number) BETWEEN 3 AND 100 AND issued_at IS NOT NULL))`.
- `CHECK (status <> 'ARCHIVED' OR (archived_at IS NOT NULL AND char_length(archive_reason) BETWEEN 10 AND 300))`.
- `CHECK (jsonb_typeof(metadata) = 'object')`.
- `CHECK (pg_column_size(metadata) <= 2048)`.
- `CHECK (array_length(tags, 1) IS NULL OR array_length(tags, 1) <= 10)`.

Trigger:

- `documents_immutable_number`: `document_number`, `category`, dan `issued_at` tidak boleh berubah setelah `document_number` terisi.
- `documents_document_date_guard`: `document_date <= CURRENT_DATE`.
- `documents_updated_at`.

Index:

- `(visibility, status, document_date DESC)` — daftar publik.
- `(category, status, document_date DESC)`.
- `(administration_id) WHERE administration_id IS NOT NULL`.
- GIN `(tags)`.
- `lower(title)` dengan `pg_trgm`; pencarian description memakai `ILIKE`.
- `(document_number)` unik.

Aturan:

- Nomor dibuat aplikasi saat create; tidak ada endpoint yang menerima nomor dari klien.
- Nomor tidak pernah dipakai ulang, termasuk setelah arsip.
- Kategori immutable setelah nomor terbit.
- Metadata kategori divalidasi service:

| Kategori | Schema |
| :--- | :--- |
| `ADMINISTRASI` | `{ "issuer"?: string(2–100) }` |
| `KEUANGAN` | `{ "period": "YYYY-MM" }` wajib |
| `HUKUM` | `{ "effectiveDate": "YYYY-MM-DD" }` wajib |
| `NOTULEN` | `{ "meetingDate": "YYYY-MM-DD" }` wajib |
| `KEBIJAKAN` | `{ "effectiveDate": "YYYY-MM-DD" }` wajib |
| `LAINNYA` | `{}` |

- Tag dinormalisasi lowercase, trim, unik; maks 10.
- Tidak ada delete.

## 4. `document_versions`

| Kolom | Tipe | Null | Default | Catatan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `document_id` | uuid | no | — | FK `documents.id` `RESTRICT` |
| `version_number` | integer | no | — | mulai 1 |
| `is_current` | boolean | no | false | tepat satu per dokumen |
| `original_filename` | varchar(255) | yes | null | hanya tampilan |
| `drive_url` | varchar(1000) | no | — | tautan berkas Google Drive |
| `drive_file_id` | varchar(100) | no | — | ID berkas hasil ekstraksi |
| `mime_type` | text | no | — | allowlist |
| `size_bytes` | integer | yes | null | 1–20.971.520 bila diisi |
| `change_note` | text | yes | null | 5–300; versi 1 `Versi awal` |
| `uploaded_by` | uuid | no | — | FK `users.id` |
| `created_at` | timestamptz | no | `now()` | |

Constraint:

- `UNIQUE (document_id, version_number)`.
- `UNIQUE (document_id, drive_file_id)`.
- `UNIQUE (document_id) WHERE is_current` — satu current.
- `CHECK (version_number BETWEEN 1 AND 50)`.
- `CHECK (mime_type IN ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))`.
- `CHECK (size_bytes IS NULL OR size_bytes BETWEEN 1 AND 20971520)`.
- `CHECK (drive_url ~ '^https://(drive\.google\.com|drive\.usercontent\.google\.com)/')`.
- `CHECK (drive_file_id ~ '^[A-Za-z0-9_-]{10,100}$')`.
- `CHECK (original_filename IS NULL OR char_length(original_filename) BETWEEN 1 AND 255)`.
- `CHECK (change_note IS NULL OR char_length(change_note) BETWEEN 5 AND 300)`.

Index: `(document_id, version_number DESC)`, `(is_current) WHERE is_current`.

Aturan:

- Versi 1 dibuat bersama dokumen dalam transaksi yang sama; `is_current = true`.
- Versi baru: transaksi mengunci dokumen, `UPDATE document_versions SET is_current = false WHERE document_id = ? AND is_current`, insert versi baru current, update `documents.updated_at`.
- Maksimal 50 versi; service menolak versi ke-51.
- `drive_file_id` diekstrak server dari tautan; tautan yang sama pada dokumen yang sama ditolak.
- Versi lama tidak dihapus.
- Visibilitas berubah tanpa memindahkan berkas; izin Google Drive diatur manual.
- Nama unduhan memakai `title` yang disanitasi + ekstensi.

## 5. `document_number_rules`

| Kolom | Tipe | Null | Default | Catatan |
| :--- | :--- | :--- | :--- | :--- |
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `category` | text | no | — | unik |
| `code` | varchar(5) | no | — | 2–5 huruf kapital |
| `format` | varchar(100) | no | — | token |
| `next_number` | integer | no | 1 | ≥1 |
| `reset_period` | text | no | `YEAR` | `YEAR`/`NEVER` |
| `last_reset_year` | integer | yes | null | |
| `updated_by` | uuid | yes | null | FK `users.id` |
| `updated_at` | timestamptz | no | `now()` | |

Constraint:

- `UNIQUE (category)`, `UNIQUE (code)`.
- `CHECK (category IN (...))`.
- `CHECK (code ~ '^[A-Z]{2,5}$')`.
- `CHECK (char_length(format) BETWEEN 5 AND 100)`.
- `CHECK (format ~ '\\{seq(:[1-6])?\\}')` — wajib token urutan.
- `CHECK (reset_period IN ('YEAR','NEVER'))`.
- `CHECK (next_number >= 1)`.

Aturan penomoran:

```text
BEGIN
  SELECT * FROM document_number_rules WHERE category = $1 FOR UPDATE;
  IF reset_period = 'YEAR' AND last_reset_year <> year(now()) THEN
    next_number := 1; last_reset_year := year(now());
  END IF;
  seq := next_number;
  number := replace_tokens(format, seq, code, now());
  INSERT documents(... document_number=number, issued_at=now());
  UPDATE document_number_rules SET next_number = seq + 1;
COMMIT
```

- Jika nomor hasil sudah ada (karena format diubah), naikkan sequence dan ulangi maksimal 3 kali, lalu 409.
- Gap diizinkan dan nomor tidak dipakai ulang.
- Format baru tidak mengubah nomor lama.
- `last_reset_year` diisi saat pertama kali dipakai.

## 6. Seed aturan nomor

| Kategori | Kode | Format | Reset |
| :--- | :--- | :--- | :--- |
| `ADMINISTRASI` | `ADM` | `{seq:3}/ADM/{roman_month}/{year}` | `YEAR` |
| `KEUANGAN` | `KEU` | `{seq:3}/KEU/{roman_month}/{year}` | `YEAR` |
| `HUKUM` | `HUK` | `{seq:3}/HUK/{roman_month}/{year}` | `YEAR` |
| `NOTULEN` | `NOT` | `{seq:3}/NOT/{roman_month}/{year}` | `YEAR` |
| `KEBIJAKAN` | `KEB` | `{seq:3}/KEB/{roman_month}/{year}` | `YEAR` |
| `LAINNYA` | `UMM` | `{seq:3}/UMM/{roman_month}/{year}` | `YEAR` |

Seed idempotent; jangan menimpa `next_number` yang sudah berjalan.

## 7. Query publik

```sql
SELECT d.id, d.document_number, d.category, d.title, d.description,
       d.document_date, d.issued_at, d.tags,
       v.version_number, v.mime_type, v.size_bytes
FROM documents d
JOIN document_versions v ON v.document_id = d.id AND v.is_current = true
WHERE d.visibility = 'PUBLIC'
  AND d.status = 'ACTIVE'
  AND ($1::text IS NULL OR d.category = $1)
  AND ($2::text IS NULL OR d.title ILIKE '%' || $2 || '%' OR d.description ILIKE '%' || $2 || '%')
ORDER BY d.document_date DESC, d.issued_at DESC
LIMIT $3 OFFSET $4;
```

## 8. Retensi dan audit

| Data | Retensi |
| :--- | :--- |
| `documents`, `document_versions` | permanen |
| Tautan versi lama | selama dokumen ada |
| Tautan setelah arsip | tetap disimpan |
| Audit log | 5 tahun |

Audit: `DOCUMENT_CREATED`, `DOCUMENT_UPDATED`, `DOCUMENT_VISIBILITY_CHANGED`, `DOCUMENT_VERSION_UPLOADED`, `DOCUMENT_VERSION_ACTIVATED`, `DOCUMENT_ARCHIVED`, `DOCUMENT_RESTORED`, `DOCUMENT_NUMBER_RULE_UPDATED`, `DOCUMENT_DOWNLOADED`.

## 9. Migrasi

1. `document_number_rules` + seed.
2. `documents` setelah tabel `administrations` tersedia.
3. `document_versions`.
4. Trigger immutable nomor, tanggal, updated_at.
5. Index publik/pencarian.
