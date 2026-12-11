# Upload Security

Aturan upload file. Menggantikan DevDoc §17.7 dan Security Specification §11 yang mewajibkan malware scanning, karena scanning ditunda (ADR-012).

Dokumen (PDF/DOCX/XLSX) tidak diunggah ke storage aplikasi; berkas disimpan di Google Drive dan didaftarkan lewat tautan. Aturan magic bytes, nama file sistem, dan signed URL di bawah berlaku untuk media yang benar-benar diunggah (gambar, import spreadsheet).

**Versi:** 0.3 · **Status:** Draft · **Terakhir diperbarui:** 2026-12-11

## 1. Batas yang diterima

MVP tidak memakai malware scanning. Keputusan ini tercatat di ADR-012 beserta risikonya. Mitigasi yang wajib ada:

1. Allowlist tipe file, bukan blocklist.
2. Verifikasi magic bytes, bukan hanya ekstensi dan `Content-Type`.
3. Nama file digenerate sistem; nama asli tidak pernah dipakai di storage.
4. File tidak pernah dirender inline.
5. File privat hanya lewat signed URL berumur pendek.
6. Storage publik dan privat memakai origin atau bucket terpisah.

## 2. Allowlist

| Kategori | Ekstensi | MIME | Batas ukuran | Dipakai |
| :--- | :--- | :--- | :--- | :--- |
| Foto anggota | jpg, jpeg, png, webp | `image/jpeg`, `image/png`, `image/webp` | 5 MB | members |
| Foto galeri | jpg, jpeg, png, webp | idem | 5 MB | gallery, content |
| Gambar website | jpg, jpeg, png, webp | idem | 5 MB | website-config (logo, hero tema, OG image) |
| Favicon | png | `image/png` | 1 MB | website-config (512×512) |
| Dokumen | pdf, docx, xlsx | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` | 20 MB | documents, administration |
| Import keuangan | xlsx, csv | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `text/csv` | 10 MB | finance |

Ditolak tanpa kecuali: `svg`, `html`, `htm`, `js`, `exe`, `zip`, `rar`, `docm`, `xlsm`, file tanpa ekstensi.

Alasan `svg` ditolak: dapat memuat script.

## 3. Validasi berlapis

| Lapis | Pemeriksaan | Gagal → kode |
| :--- | :--- | :--- |
| 1 | Permission upload | `FORBIDDEN` |
| 2 | Ukuran file | `UPLOAD_TOO_LARGE` |
| 3 | Ekstensi terhadap allowlist | `UPLOAD_TYPE_NOT_ALLOWED` |
| 4 | MIME dari header | `UPLOAD_TYPE_NOT_ALLOWED` |
| 5 | Magic bytes | `UPLOAD_CONTENT_MISMATCH` |
| 6 | Dimensi gambar (bila gambar): min 300×300, maks 6000×6000 | `UPLOAD_IMAGE_DIMENSION_INVALID` |
| 7 | Rasio gambar: galeri dan foto anggota 1:1; banner dan hero 16:9 | `UPLOAD_IMAGE_ASPECT_INVALID` |

Catatan rasio: PRD §6.13 menetapkan galeri 16:9, sedangkan foto anggota tidak pernah didefinisikan. Keputusan di sini: **foto anggota dan galeri 1:1**, banner/hero 16:9, cover konten dan OG image 16:9. Galeri 16:9 di PRD dianggap salah dan dikoreksi di `domains/gallery/requirement.md` dan `ui.md`.

## 4. Penamaan dan path

- Nama file: `${uuidv7}.${ext}`. Contoh `0193f2c4-5a6b-7c8d-9e0f-112233445566.jpg`.
- Nama asli disimpan di database (`original_name`) hanya untuk ditampilkan, tidak untuk path.
- Path publik: `public/{module}/{yyyy}/{mm}/{uuid}.{ext}` (mis. `public/gallery/...`, `public/content/...`, `public/website/...`).
- Path privat: `private/{module}/{yyyy}/{mm}/{uuid}.{ext}`.
- Tidak ada path yang memakai input pengguna tanpa sanitasi. `..`, `/`, `\`, dan karakter kontrol ditolak.

## 5. Penyimpanan

| Jenis | Provider | Akses |
| :--- | :--- | :--- |
| Media publik (galeri, konten, logo/favicon/hero website, foto anggota yang tampil di publik) | Cloudinary | URL publik, transformasi ukuran di CDN |
| Dokumen publik | Google Drive (berkas gereja) | URL Drive; aplikasi redirect 302, tanpa `Content-Disposition` |
| Dokumen privat, dokumen administrasi | Google Drive dengan sharing `Restricted` | Tautan hanya diberikan lewat API berizin; izin Drive diatur manual |
| File sementara / import | Bucket privat, dihapus setelah diproses (maks 24 jam) | Tidak dapat diakses langsung |

Foto anggota dianggap media internal: disimpan privat, disajikan lewat signed URL ke CMS. Bila ditampilkan di website publik (struktur organisasi), gunakan salinan terpisah di Cloudinary dengan versi yang sudah disetujui.

## 6. Penyajian file privat

- Dokumen disimpan di Google Drive; aplikasi tidak menyimpan salinan berkas.
- Dokumen publik diakses lewat redirect 302 ke Drive dengan `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, dan `X-Content-Type-Options: nosniff`.
- Dokumen privat mengembalikan tautan Drive hanya setelah permission `documents.private.read`; pemilik berkas wajib memakai sharing `Restricted`.
- Aplikasi tidak dapat memverifikasi atau mencabut izin Drive. Pencabutan akses dilakukan manual di Google Drive.
- Tidak ada iframe, `<object>`, atau preview inline untuk PDF.
- Setiap unduhan dokumen privat dicatat di audit log: aktor, dokumen, waktu, IP.
- Tautan Drive tidak boleh memuat nama orang.

## 7. Gambar

- Metadata EXIF dihapus saat upload (termasuk GPS).
- Re-encode gambar dilakukan Cloudinary; file asli tidak disimpan untuk media publik.
- Nama file dan path tidak memuat nama orang.
- Foto anak hanya boleh diunggah dengan persetujuan yang tercatat (Security Specification §8.4, §8.5). MVP: flag `consent_confirmed` wajib dicentang sebelum upload foto yang menampilkan anak.

## 8. Import spreadsheet

- File import diproses di server, bukan di client.
- Maksimal 5.000 baris per file.
- Formula tidak dieksekusi; hanya nilai sel yang dibaca.
- File mentah dihapus setelah import selesai atau gagal (maksimal 24 jam).
- Hasil validasi ditampilkan sebagai preview sebelum konfirmasi (FR-FIN-010).

## 9. Risiko yang diterima

| Risiko | Dampak | Mitigasi saat ini |
| :--- | :--- | :--- |
| File berbahaya lolos allowlist | Malware di perangkat pengguna | Attachment-only, nosniff, allowlist ketat, tidak ada eksekusi di server |
| PDF berisi exploit viewer | Compromise perangkat | Tidak ada preview inline; pengguna mengunduh dan membuka di viewer sendiri |
| Penyalahgunaan storage | Biaya dan kuota | Batas ukuran, rate limit upload, kuota per hari per pengguna |
| Dokumen privat bocor lewat URL | Kebocoran data | Sharing Drive `Restricted`, API berizin, audit unduhan |

Malware scanning masuk backlog pasca-MVP dengan kriteria: tersedia layanan scanning, ada alur karantina, dan ada wewenang admin untuk merilis file.

## 10. Larangan

- Tidak ada upload tanpa pemeriksaan permission.
- Tidak ada file yang disimpan dengan nama asli.
- Tidak ada URL publik untuk dokumen privat.
- Tidak ada `Content-Type` yang ditentukan pengguna.
- Tidak ada folder upload yang dapat diakses langsung lewat path statis aplikasi.
