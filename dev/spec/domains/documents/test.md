# Documents — Test Case

**Versi:** 0.1 · **Status:** Draft · **Referensi:** `requirement.md`, `api.md`, `ui.md`

## 1. Unggah dan metadata

| ID | FR | Skenario | Precondition | Langkah | Expected | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-DOC-001 | FR-DOC-001 | Daftar PDF valid | — | POST tautan Drive | 201, nomor, versi 1 | P1 |
| TC-DOC-002 | FR-DOC-001 | Daftar DOCX | — | POST | 201 | P1 |
| TC-DOC-003 | FR-DOC-001 | Daftar XLSX | — | POST | 201 | P1 |
| TC-DOC-004 | FR-DOC-001 | Ukuran 21 MB | — | POST `sizeBytes` 21 MB | 422 | P1 |
| TC-DOC-005 | FR-DOC-001 | Tautan folder/Docs | — | POST | 422 `VALIDATION_ERROR` | P1 |
| TC-DOC-006 | FR-DOC-001 | Tautan berkas sama | — | POST dua kali | 422 `DOC_VERSION_DUPLICATE` | P1 |
| TC-DOC-007 | FR-DOC-001 | Kategori KEUANGAN tanpa period | — | POST metadata kosong | 422 `DOC_METADATA_REQUIRED` | P1 |
| TC-DOC-008 | FR-DOC-001 | Period invalid | — | POST `2026-13` | 422 `DOC_METADATA_INVALID` | P2 |
| TC-DOC-009 | FR-DOC-001 | NOTULEN tanpa meetingDate | — | POST | 422 `DOC_METADATA_REQUIRED` | P2 |
| TC-DOC-010 | FR-DOC-001 | Tanggal masa depan | — | POST besok | 422 | P1 |
| TC-DOC-011 | FR-DOC-001 | Administrasi tidak ada | — | POST uuid acak | 422 `DOC_ADMINISTRATION_NOT_FOUND` | P2 |
| TC-DOC-012 | FR-DOC-001 | 11 tag | — | POST | 422 | P2 |
| TC-DOC-013 | FR-DOC-001 | Dua upload paralel | — | POST bersamaan | Nomor berbeda | P1 |
| TC-DOC-014 | FR-DOC-001 | Nama berkas tidak cocok | — | POST `.docx` + MIME PDF | 422 | P2 |
| TC-DOC-015 | FR-DOC-002 | Ubah judul | — | PATCH | 200 | P1 |
| TC-DOC-016 | FR-DOC-002 | Ubah kategori | Nomor terbit | PATCH category | 422 `DOC_CATEGORY_IMMUTABLE` | P1 |
| TC-DOC-017 | FR-DOC-002 | Ubah nomor | — | PATCH documentNumber | 422 `DOC_NUMBER_IMMUTABLE` | P1 |
| TC-DOC-018 | FR-DOC-002 | PUBLIC → PRIVATE | Publik | PATCH | Hilang dari publik | P1 |
| TC-DOC-019 | FR-DOC-002 | PRIVATE → PUBLIC | Privat | PATCH | Tampil publik | P1 |
| TC-DOC-020 | FR-DOC-002 | Konflik edit | Dua editor | PATCH paralel | Satu 409 `DOC_STALE_DATA` | P2 |

## 2. Penomoran

| ID | FR | Skenario | Precondition | Langkah | Expected | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-DOC-030 | FR-DOC-005 | Nomor default | — | Create ADM | `001/ADM/XI/2026` | P1 |
| TC-DOC-031 | FR-DOC-005 | Nomor berikutnya | Dokumen ADM ada | Create lagi | `002/ADM/...` | P1 |
| TC-DOC-032 | FR-DOC-005 | Format diubah | — | PATCH format | Nomor berikutnya format baru | P1 |
| TC-DOC-033 | FR-DOC-005 | Format tanpa seq | — | PATCH `{code}/{year}` | 422 `DOC_NUMBER_FORMAT_INVALID` | P1 |
| TC-DOC-034 | FR-DOC-005 | Token salah | — | PATCH `{foo}` | 422 `DOC_NUMBER_TOKEN_INVALID` | P2 |
| TC-DOC-035 | FR-DOC-005 | Reset tahun | `lastResetYear` lama | Create | Sequence mulai 1 | P1 |
| TC-DOC-036 | FR-DOC-005 | Nomor lama | Dokumen ada | Ubah format | Nomor lama tetap | P1 |
| TC-DOC-037 | FR-DOC-005 | Nomor tidak dipakai ulang | Dokumen diarsip | Create baru | Nomor baru, bukan nomor arsip | P1 |
| TC-DOC-038 | FR-DOC-005 | Gap | Rollback transaksi | Create | Gap boleh, tidak reuse | P2 |
| TC-DOC-039 | FR-DOC-005 | Sequence paralel | — | Create 10 paralel | 10 nomor unik | P1 |
| TC-DOC-040 | FR-DOC-005 | Preview nomor | — | GET rules | Preview sesuai format | P2 |

## 3. Visibilitas, akses, unduhan

| ID | FR | Skenario | Precondition | Langkah | Expected | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-DOC-050 | FR-DOC-003 | Publik tanpa login | Dokumen PUBLIC | GET `/public/documents` | Tampil | P1 |
| TC-DOC-051 | FR-DOC-003 | Privat tanpa login | Dokumen PRIVATE | GET publik | Tidak tampil | P1 |
| TC-DOC-052 | FR-DOC-003 | Unduh publik | PUBLIC | GET download | 302 ke Drive + nosniff | P1 |
| TC-DOC-053 | FR-DOC-003 | Unduh privat tanpa izin | PDT tanpa private | POST download | 403 | P1 |
| TC-DOC-054 | FR-DOC-003 | Unduh privat dengan izin | AG | POST download | URL Drive | P1 |
| TC-DOC-055 | FR-DOC-003 | Sharing Drive dicabut | URL Drive | Buka | Ditolak Google Drive | P2 |
| TC-DOC-056 | FR-DOC-003 | Arsip publik | PUBLIC arsip | GET publik | 404 | P1 |
| TC-DOC-057 | FR-DOC-003 | Metadata privat | Tanpa `documents.read` | GET CMS | 403 | P1 |
| TC-DOC-058 | FR-DOC-003 | Audit unduh privat | AG | Download | `DOCUMENT_DOWNLOADED` | P1 |
| TC-DOC-059 | FR-DOC-003 | Header redirect | Publik | GET download | `Cache-Control: private, no-store` | P2 |
| TC-DOC-060 | FR-DOC-003 | Nama unduhan | — | POST download | `filename` judul + ext | P2 |

## 4. Versioning

| ID | FR | Skenario | Precondition | Langkah | Expected | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-DOC-070 | FR-DOC-004 | Versi 2 | Dokumen v1 | POST versions | v2 current, v1 tetap | P1 |
| TC-DOC-071 | FR-DOC-004 | Nomor tetap | v1 bernomor | Upload v2 | Nomor sama | P1 |
| TC-DOC-072 | FR-DOC-004 | Tautan sama | — | POST versi tautan sama | 422 `DOC_VERSION_DUPLICATE` | P1 |
| TC-DOC-073 | FR-DOC-004 | Dokumen arsip | ARCHIVED | Upload versi | 422 `DOC_ARCHIVED` | P1 |
| TC-DOC-074 | FR-DOC-004 | Versi paralel | Dua upload | POST bersamaan | Satu 409 `DOC_VERSION_CONFLICT` | P2 |
| TC-DOC-075 | FR-DOC-004 | Versi 51 | 50 versi | Upload | 422 `DOC_VERSION_LIMIT` | P2 |
| TC-DOC-076 | FR-DOC-004 | Versi lama | v1/v2 | GET versions | Keduanya ada, v2 current | P1 |
| TC-DOC-077 | FR-DOC-004 | Unduh versi lama | AG | POST download versionId v1 | URL v1 | P2 |
| TC-DOC-078 | FR-DOC-004 | Publik hanya current | v2 | GET publik | Hanya v2 | P1 |

## 5. Arsip dan UI

| ID | FR | Skenario | Precondition | Langkah | Expected | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-DOC-080 | FR-DOC-006 | Arsip | ACTIVE | POST archive + alasan | ARCHIVED, publik 404 | P1 |
| TC-DOC-081 | FR-DOC-006 | Arsip tanpa alasan | — | POST | 422 `DOC_ARCHIVE_REASON_REQUIRED` | P1 |
| TC-DOC-082 | FR-DOC-006 | Edit arsip | ARCHIVED | PATCH | 409 `DOC_ARCHIVED` | P1 |
| TC-DOC-083 | FR-DOC-006 | Pulihkan | ARCHIVED | POST restore | ACTIVE | P1 |
| TC-DOC-084 | FR-DOC-006 | Pulihkan tidak arsip | ACTIVE | POST restore | 409 `DOC_NOT_ARCHIVED` | P2 |
| TC-DOC-085 | FR-DOC-006 | Arsip berulang | ARCHIVED | POST archive | 200 idempoten | P2 |
| TC-DOC-086 | FR-DOC-005 | Format read-only | SEKR | Buka tab | Tanpa tombol ubah | P2 |
| TC-DOC-087 | FR-DOC-001 | Mobile form | 375 px | Buka form | Satu kolom, input tautan | P2 |
| TC-DOC-088 | FR-DOC-003 | Download mobile | — | Klik unduh | File terunduh, bukan preview | P2 |
| TC-DOC-089 | FR-DOC-002 | Tag 10 | — | PATCH | 200 | P3 |
| TC-DOC-090 | FR-DOC-006 | Audit arsip | — | Arsip | `DOCUMENT_ARCHIVED` | P2 |
| TC-DOC-091 | FR-DOC-001 | Rate limit pendaftaran | 20/jam | Daftar ke-21 | 429 | P3 |
| TC-DOC-092 | FR-DOC-003 | Rate limit download | 61/menit | Download ke-61 | 429 | P3 |

## 6. Matriks cakupan

| Area | Test case |
| :--- | :--- |
| Pendaftaran/metadata | TC-DOC-001..020 |
| Penomoran | TC-DOC-030..040 |
| Akses/unduhan | TC-DOC-050..060 |
| Versioning | TC-DOC-070..078 |
| Arsip/UI | TC-DOC-080..092 |
