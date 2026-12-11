# Documents — API

Kontrak endpoint dokumen. Path CMS relatif terhadap `/api/v1`; endpoint publik di `/api/v1/public`.

**Versi:** 0.2 · **Status:** Draft · **Domain:** `src/modules/documents` · **Terakhir diperbarui:** 2026-12-11

## 1. Ringkasan endpoint

| Method | Path | Permission | Keterangan |
| :--- | :--- | :--- | :--- |
| GET | `/documents` | `documents.read` | Daftar dokumen CMS |
| POST | `/documents` | `documents.upload` | Daftarkan dokumen + versi 1 |
| GET | `/documents/:id` | `documents.read` | Detail + versi |
| PATCH | `/documents/:id` | `documents.update` | Ubah metadata/visibilitas |
| POST | `/documents/:id/versions` | `documents.upload` | Tambah versi baru |
| GET | `/documents/:id/versions` | `documents.read` | Daftar versi |
| POST | `/documents/:id/versions/:versionId/download` | `documents.read` + `documents.private.read` | Tautan Drive versi |
| POST | `/documents/:id/download` | `documents.read` + `documents.private.read` | Tautan Drive current |
| POST | `/documents/:id/archive` | `documents.archive` | Arsipkan |
| POST | `/documents/:id/restore` | `documents.archive` | Pulihkan |
| GET | `/documents/number-rules` | `documents.read` | Format nomor |
| PATCH | `/documents/number-rules/:category` | `documents.number.manage` | Ubah format |
| GET | `/public/documents` | publik | Daftar dokumen publik |
| GET | `/public/documents/:id` | publik | Detail publik |
| GET | `/public/documents/:id/download` | publik | Redirect ke Google Drive |

## 2. Objek dokumen CMS

```json
{
  "id": "0193f2c4-7777-7000-8000-000000000001",
  "documentNumber": "007/ADM/XI/2026",
  "category": "ADMINISTRASI",
  "title": "Surat Keputusan Majelis",
  "description": "Keputusan tentang jadwal pelayanan.",
  "documentDate": "2026-11-20",
  "visibility": "PRIVATE",
  "status": "ACTIVE",
  "tags": ["keputusan", "pelayanan"],
  "metadata": { "issuer": "Majelis" },
  "administrationId": null,
  "issuedAt": "2026-11-20T10:00:00+07:00",
  "archivedAt": null,
  "archiveReason": null,
  "currentVersion": {
    "id": "...",
    "versionNumber": 1,
    "originalFilename": "SK-Majelis.pdf",
    "driveUrl": "https://drive.google.com/file/d/.../view",
    "mimeType": "application/pdf",
    "sizeBytes": 524288,
    "changeNote": "Versi awal",
    "uploadedBy": { "id": "...", "fullName": "Sekretaris" },
    "createdAt": "2026-11-20T10:00:00+07:00"
  },
  "versionsCount": 1,
  "createdAt": "2026-11-20T10:00:00+07:00",
  "updatedAt": "2026-11-20T10:00:00+07:00"
}
```

## 3. Dokumen CMS

### GET `/documents`

Query: `category`, `visibility`, `status`, `search` (judul/nomor/deskripsi), `year`, `dateFrom`, `dateTo`, `tag`, `page`, `limit` (default 20, maks 100), `sort` (`documentDate`,`issuedAt`,`title`), `order`.

Respons koleksi ringkas: `id`, `documentNumber`, `category`, `title`, `visibility`, `status`, `documentDate`, `currentVersion.mimeType`, `currentVersion.sizeBytes`.

### POST `/documents`

Body JSON:

| Field | Tipe | Wajib | Aturan |
| :--- | :--- | :--- | :--- |
| `driveUrl` | string | ya | berkas Google Drive HTTPS |
| `mimeType` | enum | ya | `application/pdf`, DOCX, XLSX |
| `originalFilename` | string | tidak | maks 255, ekstensi cocok |
| `sizeBytes` | integer | tidak | 1–20.971.520 |
| `title` | string | ya | 3–150 |
| `description` | string | tidak | maks 500 |
| `category` | enum | ya | 6 kategori |
| `documentDate` | date | ya | tidak masa depan |
| `visibility` | enum | tidak | default `PRIVATE` |
| `tags` | string[] | tidak | maks 10 |
| `metadata` | object | kondisional | schema kategori |
| `administrationId` | uuid | tidak | harus ada |

Respons `201` objek dokumen + `Location`. Nomor dibuat server.

Error: 422 `DOC_METADATA_REQUIRED`, `DOC_METADATA_INVALID`, `DOC_ADMINISTRATION_NOT_FOUND`, `VALIDATION_ERROR`; 409 `DOC_NUMBER_CONFLICT`.

### GET `/documents/:id`

Respons `200` objek lengkap + `versions` (ringkas). 404 `DOC_NOT_FOUND`.

### PATCH `/documents/:id`

Body parsial:

```json
{
  "title": "Surat Keputusan Majelis 2026",
  "description": "...",
  "documentDate": "2026-11-20",
  "visibility": "PUBLIC",
  "tags": ["keputusan"],
  "metadata": { "issuer": "Majelis" },
  "administrationId": null,
  "expectedUpdatedAt": "2026-11-20T10:00:00+07:00"
}
```

Kategori dan nomor tidak dapat diubah. Visibilitas berubah tanpa memindahkan berkas.

Error: 409 `DOC_ARCHIVED`, `DOC_STALE_DATA`; 422 `DOC_CATEGORY_IMMUTABLE`, `DOC_NUMBER_IMMUTABLE`, `DOC_METADATA_INVALID`.

### POST `/documents/:id/versions`

Body JSON: `driveUrl`, `mimeType`, `originalFilename` (opsional), `sizeBytes` (opsional), `changeNote` (5–300).

Respons `201` objek versi baru; versi lama tidak current. Nomor tidak berubah.

Error: 409 `DOC_VERSION_CONFLICT`; 422 `DOC_ARCHIVED`, `DOC_VERSION_DUPLICATE`, `DOC_VERSION_LIMIT`, `VALIDATION_ERROR`.

### GET `/documents/:id/versions`

Respons daftar versi: `id`, `versionNumber`, `isCurrent`, `originalFilename`, `driveUrl`, `mimeType`, `sizeBytes`, `changeNote`, `uploadedBy`, `createdAt`.

### POST `/documents/:id/download`

Body: `{ "versionId": null }` (null = current). Wajib `documents.private.read` untuk dokumen `PRIVATE`; untuk `PUBLIC` cukup `documents.read` di CMS.

Respons `200`:

```json
{
  "data": {
    "url": "https://drive.google.com/file/d/.../view",
    "provider": "google_drive",
    "filename": "Surat-Keputusan-Majelis-2026.pdf"
  }
}
```

Tautan tidak kedaluwarsa dan mengikuti izin sharing Google Drive. Error: 403 `DOC_PRIVATE_ACCESS_DENIED`; 404.

### POST `/documents/:id/archive`

```json
{
  "reason": "Dokumen sudah digantikan kebijakan baru",
  "expectedUpdatedAt": "..."
}
```

Respons `200` status `ARCHIVED`. Error 422 `DOC_ARCHIVE_REASON_REQUIRED`; 409 `DOC_ARCHIVED` (idempoten? bila sudah arsip, 200).

### POST `/documents/:id/restore`

Respons `200` status `ACTIVE`. Error 409 `DOC_NOT_ARCHIVED`.

## 4. Format nomor

### GET `/documents/number-rules`

```json
{
  "data": [
    {
      "category": "ADMINISTRASI",
      "code": "ADM",
      "format": "{seq:3}/ADM/{roman_month}/{year}",
      "nextNumber": 8,
      "resetPeriod": "YEAR",
      "lastResetYear": 2026,
      "preview": "008/ADM/XI/2026",
      "updatedAt": "2026-11-01T08:00:00+07:00"
    }
  ]
}
```

`preview` dihitung dari `nextNumber` dan waktu sekarang; bukan nomor yang diterbitkan.

### PATCH `/documents/number-rules/:category`

```json
{
  "format": "{seq:3}/{code}/{roman_month}/{year}",
  "resetPeriod": "YEAR"
}
```

Respons `200` aturan terbaru. Error 422 `DOC_NUMBER_FORMAT_INVALID`, `DOC_NUMBER_TOKEN_INVALID`; 409 `DOC_NUMBER_CONFLICT`.

Perubahan hanya berlaku untuk nomor berikutnya.

## 5. Publik

### GET `/api/v1/public/documents`

Query: `category`, `search`, `year`, `tag`, `page`, `limit` (default 12, maks 24).

Respons `200`:

```json
{
  "data": [
    {
      "id": "...",
      "documentNumber": "007/ADM/XI/2026",
      "category": "ADMINISTRASI",
      "title": "Surat Keputusan Majelis",
      "description": "...",
      "documentDate": "2026-11-20",
      "tags": ["keputusan"],
      "version": {
        "versionNumber": 2,
        "mimeType": "application/pdf",
        "sizeBytes": 524288
      },
      "downloadUrl": "/api/v1/public/documents/0193.../download"
    }
  ],
  "meta": { "page": 1, "limit": 12, "total": 8, "totalPages": 1 }
}
```

Hanya `visibility = 'PUBLIC' AND status = 'ACTIVE'` dengan current version. Cache `public, s-maxage=300, stale-while-revalidate=600`, tag `documents`.

### GET `/api/v1/public/documents/:id`

Metadata + `downloadUrl`; tidak menampilkan `driveUrl`. Error 404.

### GET `/api/v1/public/documents/:id/download`

Redirect `302` ke tautan Google Drive versi current dengan header:

```text
Location: https://drive.google.com/file/d/.../view
Cache-Control: private, no-store
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
```

Error 404 bila bukan publik/aktif.

## 6. Pemetaan error

| HTTP | Kode | Contoh |
| :--- | :--- | :--- |
| 400 | `VALIDATION_ERROR` | Query/body tidak valid |
| 403 | `DOC_PRIVATE_ACCESS_DENIED`, `FORBIDDEN` | Tanpa izin unduh |
| 404 | `DOC_NOT_FOUND` | Dokumen tidak ada |
| 409 | `DOC_ARCHIVED`, `DOC_NUMBER_CONFLICT`, `DOC_VERSION_CONFLICT`, `DOC_STALE_DATA`, `DOC_NOT_ARCHIVED` | Konflik |
| 422 | `DOC_*`, `VALIDATION_ERROR` | Validasi |
| 429 | `RATE_LIMITED` | Terlalu banyak request |

## 7. Rate limit

| Endpoint | Batas |
| :--- | :--- |
| Pendaftaran/versi | 20/jam per akun |
| Mutasi metadata | 60/menit per akun |
| Download CMS | 120/jam per akun |
| Baca publik | 240/menit per IP |
| Download publik | 60/menit per IP |
