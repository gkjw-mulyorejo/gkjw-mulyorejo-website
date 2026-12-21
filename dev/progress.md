# Progress — Backend Foundation

Branch aktif: `feature/frontend-cms-content` (dari `development` setelah merge PR #26).
Sumber kebenaran: `dev/spec/`; arsip: `dev/doc/`.
Format: entri terbaru di atas.

## 2026-12-19 — CMS konten selesai (frontend)

- Guard permission CMS ditambahkan: `requireCmsPermission` di `src/lib/auth/page-session.ts` dan halaman `/cms/forbidden` dengan tautan kembali ke dashboard. Nav "Publikasi → Konten" (`content.read`) otomatis tersembunyi bila pengguna tidak punya permission (diverifikasi dengan pengguna tanpa role).
- Halaman CMS konten dibuat: daftar `/cms/content` (filter GET: cari, tipe, status, kategori, rentang dibuat, unggulan; tabel desktop + kartu mobile; pagination), kategori `/cms/content/categories` dan tag `/cms/content/tags` dengan dialog tambah/ubah, detail `/cms/content/[id]` (info, SEO, pratinjau hasil sanitasi, riwayat revisi + dialog lihat/pulihkan), editor `/cms/content/new` dan `/cms/content/[id]/edit` (toolbar Markdown, tab Tulis/Pratinjau, panel Publikasi/Organisasi/Media/SEO, dialog jadwalkan/arsip, simpan draf, terbitkan, batalkan jadwal, draf lokal `localStorage` 24 jam + peringatan `beforeunload`, mode hanya-baca untuk konten terbit tanpa izin publikasi atau arsip).
- Panel media konten: unggah gambar (validasi anak + persetujuan, cover), jadikan cover, ubah alt/caption/urutan, hapus dengan dialog konfirmasi, semua menyegarkan data via `router.refresh()`.
- Perbaikan dari smoke: `<form>` bersarang di editor dihapus (penyebab hydration gagal), `Dialog`/`ConfirmDialog` serta field form memakai `useId` agar ID unik antar dialog dan antar route yang dipertahankan Next, handler aksi dari halaman `new` mengarahkan ke halaman detail/edit setelah sukses.
- Unit test filter daftar konten (`list-filters.test.ts`) ditambahkan; e2e redirect tanpa sesi mencakup `/cms/content`. Verifikasi: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` lolos. Smoke browser dengan stub rate-limit lokal dan session DB: buat/ubah kategori & tag, buat draf, pratinjau, terbitkan, pulihkan revisi, jadwalkan & batalkan, pulihkan draf lokal, filter + tampilan mobile, panel media (cover/ubah/hapus/validasi unggah), dan halaman 403 lolos tanpa error console; data uji dibersihkan.
- Belum diuji: unggah gambar nyata ke Cloudinary (hanya validasi klien dan mutasi media memakai data uji), paginasi revisi (>20) belum ada tombol muat lebih banyak, dan peringatan navigasi hanya `beforeunload` (belum intersepsi navigasi client-side). Perubahan belum di-commit.

## 2026-12-19 — CMS foundation selesai (frontend)

- Shell CMS dibuat: `CmsShell` (sidebar desktop, drawer mobile dengan fokus/Escape/scroll lock, header pengguna + logout) memakai konfigurasi `cmsNavSections` yang difilter permission (`filterCmsNav`); item tanpa permission tidak dirender. Layout CMS kini memakai shell ini.
- Halaman akun CMS pertama ditambahkan dengan API auth yang sudah ada: `/cms/profile/security` (form ubah password + indikator syarat, pesan sukses/gagal), `/cms/profile/sessions` (kartu perangkat, badge "Perangkat ini", dialog konfirmasi cabut via `<dialog>` native, `router.refresh()` setelah cabut), dan `/cms/profile/login-history` (filter hasil/rentang tanggal lewat GET form, tabel desktop + kartu mobile, pagination `N–M dari total`).
- Komponen CMS/UI dasar: `PageHeader` (breadcrumb maks 3 level), `ConfirmDialog`, `Badge`, `Select`, `Table`, `formatDateTime` (WIB) di `src/lib/format.ts`. Helper murni diuji: `password-rules`, `login-history-filters`, `filterCmsNav`.
- Verifikasi: `npm test` 46 file/301 test, `npm run lint`, `npm run typecheck`, `npm run build` lolos. Smoke browser dengan session DB: dashboard, tiga halaman profil, drawer mobile, dialog cabut, dan pencabutan session nyata berhasil tanpa error console; screenshot desktop/mobile diperiksa. Login via API tetap gagal di environment ini karena layanan rate limit eksternal (Upstash) mengembalikan "Layanan keamanan sedang tidak tersedia.", sehingga verifikasi UI memakai session cookie yang dibuat langsung di DB.
- Belum ada modul data CMS (konten, galeri, FAQ, dll.) dan belum ada pola tabel/form untuk modul tersebut; helper 403 `requireCmsPermission` belum ditambahkan. Perubahan belum di-commit; branch `feature/frontend-cms-foundation` siap direview.

## 2026-12-19 — Public website selesai (frontend)

- Halaman publik dibangun di `src/app/(public)`: beranda lengkap (hero, sambutan, tentang, jadwal ibadah, komisi, berita, kegiatan, renungan, galeri, lokasi/kontak, FAQ, CTA), tentang/profil/sejarah/visi-misi, struktur organisasi, komisi/pelayanan beserta alias navigasi, jadwal ibadah, berita/renungan beserta detail, galeri beserta detail dan filter, FAQ dengan pencarian dan JSON-LD `FAQPage`, dokumen beserta detail dan filter, kegiatan beserta detail dan pendaftaran, kontak dan lokasi.
- Layout publik memakai site config (`readPublicSiteConfig`): pengumuman, navigasi header dengan dropdown dan drawer mobile, footer, metadata/OG, serta token tema musiman. Header/client menggunakan `usePathname`; pencarian/filter/pagination memakai `searchParams` di dalam `Suspense`; detail dinamis memakai `params` di dalam `Suspense`; state loading, kosong, dan error ditangani.
- Form kontak dan pendaftaran kegiatan dibuat sebagai client component yang memanggil API publik yang sudah ada, dengan validasi klien, idempotency key kontak, honeypot, status berhasil, dan penanganan error. Format tanggal/ukuran/teks ditambahkan di `src/lib/format.ts` beserta unit test.
- Service publik mendapat helper baca tanpa rate limit untuk render server (`readPublic*`): website-config, content, gallery, FAQ, events, worship, ministries, organization, documents. Loader yang bergantung waktu (`new Date()`/tanggal WIB) dibungkus `"use cache"` agar kompatibel Cache Components; validasi UUID id dokumen ditambahkan agar id tidak valid mengembalikan 404, bukan error Prisma.
- `next.config.ts` mengizinkan gambar Cloudinary; `globals.css` mendapat style `.prose-public`; `sitemap.ts` memuat rute statis publik.
- Verifikasi: `npm run lint`, `npm run typecheck`, `npm run build`, dan `npm test` (43 file/292 test) lolos. Smoke HTTP semua halaman publik mengembalikan 200 dengan data fixture; screenshot desktop/mobile beranda, galeri, detail kegiatan, dan drawer menu diperiksa (drawer mobile diperbaiki dengan menghapus `backdrop-blur` pada header). `npm run test:e2e`: 4 test lolos; 1 test login Super Admin gagal karena layanan rate limit eksternal (Upstash) mengembalikan "Layanan keamanan sedang tidak tersedia." — bukan regresi perubahan ini.
- Catatan: halaman detail dinamis memakai streaming `Suspense`, sehingga `notFound()` setelah shell terkirim menghasilkan status HTTP 200 dengan UI 404 dan `noindex` (perilaku Cache Components). Konten halaman statis (`/tentang/profil`, `/tentang/sejarah`, `/tentang/visi-misi`) menampilkan state kosong sampai konten `PAGE` dibuat lewat CMS.
- Perubahan belum di-commit; branch `feature/frontend-public-website` siap direview.

## 2026-12-18 — Fixture domain development selesai

- Fixture development dibuat di bawah `prisma/seed/dev/` dan dipanggil dari `prisma/seed/index.ts` setelah master seed dan `seedNotifications`. Gating memakai `resolveDevFixturesConfig`: hanya aktif bila `NODE_ENV !== "production"` dan `SEED_DEV_FIXTURES=true`; production selalu melewati fixture meski flag aktif. Unit test gating ditambahkan di `prisma/seed/dev/config.test.ts`.
- Cakupan fixture: 8 FAQ published lintas kategori; 3 konten published (2 berita, 1 renungan) dengan cover 16:9; 12 galeri published dengan tanggal dokumentasi tersebar; 12 anggota `MBR-000001`–`MBR-000012` dan 4 keluarga `FAM-000001`–`FAM-000004` beserta anggota keluarga; 1 periode organisasi dengan 4 penugasan dan 1 penugasan pendeta; 3 komisi dengan periode, jabatan, keanggotaan, dan penugasan; 5 jadwal ibadah (2 selesai dengan ringkasan kehadiran, 3 published); 2 event published dengan jadwal, 1 registrasi, dan 3 peserta; 3 administrasi (`DRAFT`, `VERIFIED`, `ISSUED`) dengan requirement, peserta, submission, dokumen Drive, dan riwayat; 3 akun keuangan, 5 transaksi `POSTED`, 5 jurnal balanced, dan 10 approval; 4 dokumen dengan 6 versi dan aturan nomor dinaikkan aman; 5 pesan kontak dengan status `NEW`/`IN_PROGRESS`/`RESOLVED`/`SPAM` dan email `@example.org`; seluruh data tanpa email nyata.
- Aset lokal dibuat dan disimpan di `prisma/seed/assets/gallery/` (12 JPEG 1200×1200) serta `prisma/seed/assets/content/` (3 JPEG 1280×720). Upload galeri dan cover konten memakai Cloudinary dengan public ID deterministik.
- Idempotensi memakai ID deterministik dan kunci alami stabil (`slug`, `kode`, nomor anggota/keluarga, nomor transaksi/dokumen, atau ID pesan). Pemeriksaan mencakup ID deterministik maupun kunci alami agar perubahan pengguna tidak tertimpa dan seed ulang tidak membuat duplikat. Sequence anggota, keluarga, administrasi, transaksi, dan jurnal dinaikkan dengan `setval(..., GREATEST(last_value, seeded max), true)`; `next_number` aturan nomor dokumen dinaikkan minimal ke 2 tanpa menurunkan nilai yang lebih tinggi.
- `.env.example` mendapat bagian `SEED_DEV_FIXTURES="false"` dengan catatan production. `.env` tidak disentuh.
- Verifikasi seed dua kali ke Neon: run pertama membuat 72 data primer fixture; run kedua melaporkan `fixture development dibuat 0 data`. Uji perubahan pengguna pada pertanyaan FAQ juga lolos: pertanyaan yang diubah tetap dipertahankan dan tidak menimbulkan duplikat. Pemeriksaan SQL memastikan 5 jurnal balanced, 12 galeri 1200×1200 HTTPS, cover konten rasio `1.7778`, 2 event published memiliki jadwal, 4 keluarga aktif memiliki kepala keluarga aktif, dan tidak ada email kontak di luar `@example.org`.
- Verifikasi akhir: `npm test` 42 file/288 test, `npm run lint`, `npm run typecheck`, `npm run build`, dan `npm run test:e2e` 5 test lolos. Perubahan belum di-commit; branch `feature/backend-dev-fixtures` siap direview.

## 2026-12-18 — Seed Super Admin development selesai

- `prisma/seed/dev-super-admin.ts` ditambahkan dan dipanggil dari seed utama sebelum pencarian `faqActor`, sehingga akun awal tersedia untuk seed kategori FAQ dan navigasi website pada run yang sama.
- Seeder membaca `SEED_SUPER_ADMIN_USERNAME`, `SEED_SUPER_ADMIN_EMAIL`, dan `SEED_SUPER_ADMIN_PASSWORD`; hanya aktif di luar production, menolak variabel parsial/tidak valid, menormalkan username/email ke lowercase, dan tidak mencetak password ke log.
- Akun dibuat sebagai `ACTIVE` dengan role `super_admin` dan password Argon2. Seed ulang bersifat idempotent: password akun yang sudah ada tidak diubah, status diaktifkan bila perlu, dan role dipastikan terpasang. Seed di production melewati seeder ini meski variabel terisi.
- `.env.example` mendapat bagian opsional seed development dengan placeholder aman. `.env` tidak disentuh.
- Unit test resolver konfigurasi ditambahkan di `prisma/seed/dev-super-admin.test.ts`; `vitest.config.ts` mencakup test seed. Verifikasi `npm run db:seed` dua kali: run pertama membuat `super_admin` serta 4 kategori FAQ dan 19 item navigasi; run kedua melaporkan `super_admin sudah ada` dan tidak mengubah data.
- Smoke end-to-end berhasil: login `super_admin` lewat `/login`, tampil `/cms/dashboard`, lalu logout kembali ke `/login`. Form login kini memakai `method="post"` dan tombol submit baru aktif setelah hydrated agar submit sebelum hidrasi tidak membocorkan kredensial ke query URL. `playwright.config.ts` memakai `http://localhost:3000` agar hydrated di dev.
- Verifikasi akhir: `npm test` 41 file/285 test, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:e2e` 5 test lolos.
- Perubahan belum di-commit; branch `feature/backend-dev-seed` siap direview.

## 2026-12-18 — Frontend foundation selesai (core)

- Route group `src/app/(public)`, `(auth)`, `(cms)` dibuat: `/`, `/login`, `/cms` (redirect ke dashboard), dan `/cms/dashboard` dilindungi session server melalui `requireCmsPageSession`. Root layout memakai `lang="id"`, metadata dasar, font DM Serif Display + Plus Jakarta Sans.
- Design token di `src/app/globals.css` mengikuti `design-system.md`: token brand dan semantik, radius, shadow, container 1200 px, focus ring 2 px, dukungan `prefers-reduced-motion`. Public header/footer dan auth shell dua kolom desktop sudah responsif.
- Komponen UI dasar shadcn-style dibuat: `Button` (primary, secondary, ghost, danger; `asChild`), `Input`, `Label`, `Alert`, `Card`, dan util `cn`. Dependency ditambahkan: `@radix-ui/react-slot`, `class-variance-authority`, `clsx`, `lucide-react`, `tailwind-merge`.
- API client `src/lib/api/client.ts` menangani envelope `{ data, meta }`, error envelope ke `ApiClientError`, body JSON/FormData, header `x-csrf-token` dari cookie, respons 204, dan kegagalan jaringan. Helper server `requireCmsPageSession` dan `hasPermission` ditambahkan.
- Halaman login berfungsi memanggil `POST /api/v1/auth/login` (validasi field, tampilkan/sembunyikan password, loading, error banner), tombol logout memanggil `POST /api/v1/auth/logout`, serta halaman 404 dan error boundary global bergaya konsisten.
- Verifikasi: `npm test` 40 file/280 test, `npm run lint`, `npm run typecheck`, `npm run build`, dan `npm run test:e2e` 4 test lolos; tampilan publik/login desktop dan mobile diperiksa lewat screenshot.
- Belum: lupa/reset password, aktivasi akun, ubah password, session/riwayat login, sidebar CMS berbasis permission, widget dashboard, halaman publik lanjutan, integrasi site-config/tema, dan uji login end-to-end dengan akun nyata (database Neon belum berisi user/data).
- Perubahan belum di-commit; branch `feature/frontend-foundation` siap direview.

## 2026-12-18 — Reporting selesai (backend core)

- Model `ScheduledReport` dan `ReportRun` beserta relasi `User` ditambahkan; migration `20261218120000_add_reporting` diterapkan ke Neon (25 migration total) dengan CHECK tipe/format/status/filter JSON ≤4 KB/retensi/relasi sumber run, CHECK completed/failed, index aktif-nextRun/riwayat/expires, dan FK sesuai `data.md`.
- Modul `src/modules/reporting` dibuat: katalog 9 report type + filter ketat per tipe, validasi tanggal/periode/WIB, scope `ALL`/`COMMISSION`, query 9 laporan (member tanpa NIK; kontak hanya `includeContact=true`; finance hanya `POSTED`; transfer terpisah), formatter CSV UTF-8 BOM, XLSX dua sheet (data + filter), generator PDF A4 internal (header gereja, filter, waktu cetak, nomor halaman), serializer, service preview/export/runs/download/schedules, worker run, pemulihan run macet, dan retensi.
- Aturan utama: preview maks 50 baris + `truncated`; export maks 50.000 baris dicek sebelum run dibuat; file privat Cloudinary raw maks 20 MB; timeout 30 detik; signed URL 15 menit; file 90 hari; metadata run 12 bulan; jadwal maks 20 aktif/akun; `nextRunAt` dihitung di `Asia/Jakarta`; filter tanggal absolut jadwal diganti periode berjalan saat run; run gagal tidak menonaktifkan jadwal; tanpa email.
- API `/api/v1/reports` dibuat: `GET /types`, `POST /preview`, `POST /export`, `GET /runs`, `GET /runs/:id`, `POST /runs/:id/download`, `GET/POST /schedules`, `PATCH /schedules/:id`, `POST /schedules/:id/run`; mutasi memakai CSRF/origin guard, preview/export/download/run diproses via `after` atau job, rate limit sesuai spesifikasi (preview 30/menit, export 10/jam, download 60/jam, mutasi jadwal 30/menit).
- Integrasi: error code `REPORT_*`, audit action `REPORT_EXPORT_REQUESTED`/`COMPLETED`/`FAILED`/`REPORT_SCHEDULE_CREATED`/`UPDATED`/`DISABLED`/`RUN`/`REPORT_DOWNLOADED`/`REPORT_EXPORTED`, allowlist metadata audit, helper Cloudinary private raw upload/signed download/delete, dan job `reporting-schedules`, `reporting-process`, `reporting-retention` (termasuk `daily`).
- Verifikasi: `npm test` 39 file/275 test, `npm run lint`, `npm run typecheck`, `npm run build`, dan `prisma migrate status` (up to date, 25 migration) lolos. Smoke service query semua 9 report type ke Neon berhasil (database saat ini kosong), PDF 842 baris valid A4 21 halaman via `pdfinfo`, upload private raw Cloudinary + signed download HTTP 200 + hapus aset berhasil.
- Belum terverifikasi: HTTP end-to-end dengan akun login nyata dan data seed (database belum berisi user/data), ekspor via worker dengan `after` di server produksi, registrasi cron produksi untuk tiga job reporting, serta pengujian UI/download nama file di browser.
- Perubahan belum di-commit; branch `feature/backend-reporting` siap direview.

## 2026-12-17 — Monitoring selesai (backend core)

- Model `SystemErrorLog` dan migration `20261217140000_add_monitoring` diterapkan ke Neon (24 migration total): kolom metadata/stack/context/occurred_at, check fingerprint 64 hex, error code stabil, panjang pesan 1–2.000, modul, environment `production`, severity, batas stack 20.000/request 100/actor 200/context 4 KB, batas waktu kejadian +5 menit, index grouping/severity/module/error code, serta trigger append-only yang menolak UPDATE/DELETE biasa.
- Modul `src/modules/monitoring` mencakup schema ingest/filter/export, sanitizer PII/token/query string/path stack relatif, normalisasi fingerprint (UUID, timestamp, ID berprefix, angka panjang, query/fragment, frame aplikasi pertama bukan `node_modules`), serializer ringkas/detail, service ingest/summary/group/list/detail/export, alert error berulang, retensi, reporter error server, dan parser HTTP.
- API dibuat: `POST /api/v1/internal/monitoring/errors` (token `X-Monitoring-Token`, batas body 64 KB, rate 600/menit/token, environment non-production `202 accepted:false`, validasi waktu 5 menit), `GET /api/v1/monitoring/summary`, `/monitoring/errors/groups`, `/monitoring/errors`, `/monitoring/errors/:id`, dan `/monitoring/errors/export`; seluruh endpoint baca SA memakai permission `monitoring.read`, stack hanya dengan `monitoring.detail.read`, audit `MONITORING_DETAIL_VIEWED`/`MONITORING_EXPORTED`, rate limit 120/menit baca, 60/menit detail, 5/jam export, serta 405 untuk mutasi.
- Filter `dateFrom`/`dateTo` inklusif WIB default 24 jam/maks 7 hari, `severity`, `module`, `errorCode`, `fingerprint` (12 prefix atau 64 exact), `requestId`, `q` pesan maks 100, pagination maks 100; summary menyediakan total/fatal/modul terdampak/grup, 5 grup teratas, dan seri 24 jam atau bucket harian maks 7 titik. Export CSV/XLSX maks 10.000 baris tanpa stack/context/actor, aman formula injection, nama file `monitoring-errors-YYYYMMDD-HHmm`.
- Job `monitoring-repeated-errors` mengirim `SYSTEM_ERROR_REPEATED` untuk ≥10 occurrence per fingerprint dalam 1 jam dengan dedupe `error:{fingerprint}:{YYYY-MM-DD-HH}` tanpa mengganggu ingest; job `monitoring-retention` menghapus baris >90 hari per batch 5.000 (maks 20 batch) dan ikut dijalankan pada job `daily`.
- Integrasi `withApi`/`withApiContext`: error tak tertangani non-production tidak dikirim; di production reporter mengirim payload tersanitasi setelah respons dengan retry 1x dan tidak melaporkan error dari endpoint ingest sendiri.
- Verifikasi: `npm test` 36 file/252 test, `npm run lint`, `npm run typecheck`, `npm run build`, dan `prisma migrate status` up to date. Smoke service ke Neon mencakup ingest production/non-production, validasi waktu, redaksi PII/query/context/stack, pemotongan stack 25.000, fingerprint sama/beda, summary/grup/list/detail, pembatasan stack, audit detail/export, CSV/XLSX, trigger update/delete, retensi 90 hari, alert 10 occurrence + dedupe; seluruh data/audit/notifikasi smoke sudah dibersihkan. Smoke HTTP production server memverifikasi 401 token salah, 202 non-production, 413 payload >64 KB, 401 tanpa session, dan 405 DELETE.
- Batas/catatan: trigger retensi memakai setting transaksi lokal `app.monitoring_retention` karena belum ada role database operasional terpisah di environment; registrasi cron produksi untuk `monitoring-repeated-errors`/`monitoring-retention` belum dilakukan; pengujian HTTP dashboard dengan akun SA nyata, UI, dan pengiriman email alert nyata belum diuji. Perubahan belum di-commit; branch `feature/backend-monitoring` siap direview.

## 2026-12-17 — Gallery selesai (backend core)

- Model `GalleryImage` dan migration `20261217130000_add_gallery` ditambahkan ke Neon (23 migration total): kolom metadata persegi, soft delete, relasi `uploaded_by` ke `User`, unique `slug`/`storage_key`/`public_id`, check panjang/MIME/ukuran/dimensi/rasio 0.99–1.01/urutan/`published_at`/`deleted_at`, index publik + filter tanggal + urutan + trigram pencarian, serta trigger tanggal dokumentasi (tolak masa depan), pengisian `published_at`, dan soft delete yang memaksa `is_published = false`.
- Modul `src/modules/gallery` mencakup skema upload/update/query, serializer ringkas CMS, objek foto lengkap dengan varian Cloudinary (`thumb` 400, `card` 800, `detail`/`og` 1200), util slug/rasio/tanggal WIB, dan service upload/update/delete/list/detail publik.
- Upload satu file multipart: validasi MIME + magic bytes `jpg/png/webp`, maks 5 MB, dimensi 300–6000, rasio 1:1 toleransi 1%, `containsChild` opsional untuk menegakkan `consentConfirmed`, slug otomatis dari judul, penolakan tanggal masa depan, kompensasi hapus aset bila metadata/DB gagal, dan pemetaan kegagalan Cloudinary ke 503. File memakai folder `public/gallery/yyyy/mm` dan EXIF dihapus lewat `force_strip` adapter bersama.
- Mutasi memakai permission `gallery.*`, CSRF/origin guard, rate limit (upload 20/jam, mutasi 120/jam, baca 240/menit, publik 240/menit per IP), optimistic concurrency `expectedUpdatedAt` dengan `GAL_STALE_DATA`, soft delete idempoten, audit actions `GALLERY_IMAGE_*`, dan invalidasi cache tag `gallery`. Job `gallery-media-retention` ditambahkan untuk menghapus file Cloudinary 30 hari setelah soft delete; masuk juga ke job `daily`.
- API CMS `/api/v1/gallery` dan `/api/v1/gallery/:id`, publik `/api/v1/public/gallery` dan `/api/v1/public/gallery/:slug`. Publik hanya `isPublished = true AND deletedAt IS NULL`, pencarian case-insensitive judul/deskripsi, filter tanggal inklusif, urutan `sortOrder ASC, documentationDate DESC, createdAt DESC`, pagination default 12 (maks 24), cache `public, s-maxage=60, stale-while-revalidate=300`, serta SEO detail dengan fallback deskripsi ke judul.
- Verifikasi: `npm test` 34 file/242 test, `npm run lint`, `npm run typecheck`, `npm run build` lolos. Smoke service ke Neon mencakup trigger `published_at`, penolakan tanggal masa depan dan rasio tidak valid, list/detail CMS, unpublish tanpa menghapus `publishedAt`, stale data, soft delete idempoten, dan pembersihan data/user smoke. Upload Cloudinary nyata, seed 12 foto development (aset lokal belum tersedia), dan HTTP CMS dengan akun login nyata belum diuji.
- Perubahan belum di-commit; branch `feature/backend-gallery` siap direview.

## 2026-12-17 — Website Config selesai (backend core)

- Schema konfigurasi website ditambahkan: `NavigationItem`, `AnnouncementBar`, `SeasonalTheme`, `WebsiteSettings` beserta relasi `User`. Migration `20261217120000_add_website_config` diterapkan ke Neon (22 migration total).
- Constraint/trigger database: lokasi/link/target/nav URL dan batas panjang, footer wajib `group_label`, label unik case-insensitive per lokasi+induk, trigger kedalaman maksimal dua level, trigger maksimal 5 pengumuman aktif, unique `slug` tema, partial unique satu `force_active`, exclusion `btree_gist` periode tema terjadwal, singleton `website_settings.id = 1`, validasi sosial/URL/email, dan trigger `updated_at` settings.
- Modul `src/modules/website-config` mencakup navigasi header/footer dan reorder atomik, teks + tautan sosial footer, pengumuman berperiode dengan batas 5 aktif, tema musiman terjadwal/manual/hero, pengaturan situs, unggah logo/favicon/OG image, serta resolver konfigurasi publik. Semua mutasi memakai permission, CSRF/origin guard di route, rate limit, optimistic concurrency `expectedUpdatedAt` untuk settings/footer, audit, dan invalidasi cache.
- Aturan utama: URL internal diawali `/`, tanpa `//`, tanpa spasi, dan tidak menuju `/cms`; URL eksternal hanya `https://`; header maksimal 7 top-level/12 total; footer maksimal 4 grup/8 tautan per grup; pengumuman aktif berdasarkan periode; kontras primary terhadap putih minimal 4,5:1; tema manual mengalahkan jadwal; `{year}` copyright diganti tahun berjalan WIB; metadata publik memakai fallback nama/tagline/deskripsi.
- API CMS `/api/v1/website-config/*` dan publik `GET /api/v1/public/site-config` dibuat. Cache publik memakai tag `site:config`, `site:announcements`, `site:theme`, `site:all` dan header `public, s-maxage=300, stale-while-revalidate=600`; rate limit publik 240/menit, baca 240/menit, mutasi 60/menit, upload 20/jam.
- Seed `website_settings` idempotent dibuat. Seed navigasi default mengikuti pola FAQ: hanya berjalan bila sudah ada pengguna aktif dengan akses konten karena `created_by` wajib; pada seed saat ini belum ada aktor sehingga navigasi belum terisi.
- Verifikasi: `npm test` 31 file/230 test, `npm run lint`, `npm run typecheck`, dan `npm run build` lolos. Smoke service ke Neon mencakup settings/stale/meta/sosial, navigasi validasi URL/depth/confirm/hapus, batas pengumuman, tema kontras/efektif/overlap/aktivasi/hapus, dan daftar tema. Smoke HTTP publik mengembalikan 200 dengan header cache benar; seluruh data/audit/user smoke dibersihkan dan trigger audit aktif kembali. Unggah logo/favicon/OG/hero via Cloudinary dan UI CMS/publik belum diuji.
- Perubahan belum di-commit; branch `feature/backend-website-config` siap direview.

## 2026-12-16 — Content selesai (backend core)

- Schema konten ditambahkan: enum `content_type`, `content_status`, `content_revision_action`; model `ContentCategory`, `ContentTag`, `Content`, `ContentTagAssignment`, `ContentMedia`, `ContentRevision`; relasi ke `User`, `Event`, dan kategori. Migration `20261215130000_add_content` diterapkan ke Neon (21 migration total).
- Constraint/trigger database: slug dan panjang field, status `SCHEDULED`/`PUBLISHED`/`ARCHIVED`, alasan arsip 10–300 karakter, kategori aktif case-insensitive, partial unique cover aktif, rasio cover 16:9 ±1%, maksimal 10 tag per konten, slug immutable setelah terbit, arsip terminal, revisi append-only, dan larangan hapus konten. Index publik, pencarian trigram judul/ringkasan, dan index tag ditambahkan.
- Modul `src/modules/content` mencakup kategori, tag, create/update, preview, publish, schedule/cancel, archive, riwayat + restore revisi, media, daftar CMS, dan API publik. Semua mutasi memakai permission, CSRF/origin guard di route, rate limit, optimistic concurrency `expectedUpdatedAt`, audit, dan snapshot revisi sesuai `data.md`.
- Publikasi: `NEWS` wajib cover, body minimal 50 karakter, kategori harus aktif, jadwal minimal 5 menit, `publishedAt` maksimal 30 hari ke belakang, dan job `content-publish-scheduled` menerbitkan konten jatuh tempo secara idempoten. Job retensi `content-media-retention` menghapus file Cloudinary media yang sudah soft-delete 30 hari tanpa menghapus baris audit.
- Media memakai adapter bersama `src/lib/cloudinary.ts`: validasi MIME + magic bytes `jpg/png/webp`, maksimal 5 MB, dimensi 300–6000, rasio non-cover 0.75–3.0, cover 16:9, `force_strip` metadata, dan pembersihan aset bila validasi/DB gagal. Multipart menerima `containsChild` opsional untuk menegakkan `consentConfirmed`; field ini tidak ada di tabel API tetapi diperlukan karena backend tidak dapat mendeteksi foto anak.
- API CMS `/api/v1/content*` dan publik `/api/v1/public/content*` dibuat. Cache publik memakai tag `content`, `content:{slug}`, `content:list:{type}` dan header `public, s-maxage=60, stale-while-revalidate=300`; rate limit publik 120/menit, mutasi 60/menit, upload 20/jam, preview 60/menit.
- Markdown dirender dengan `marked` lalu disanitasi `sanitize-html` (heading, paragraf, list, link http/https/mailto; gambar/script/embed dibuang). `src/app/sitemap.ts` memuat `NEWS`, `DEVOTIONAL`, dan `PAGE` terbit; `ANNOUNCEMENT` tidak masuk sitemap.
- Seed kategori `berita`, `pengumuman`, `renungan`, `halaman` dan tag `ibadah`, `pelayanan`, `komisi`, `acara`, `renungan` ditambahkan idempoten.
- Verifikasi: `npm test` 28 file/217 test, `npm run lint`, `npm run typecheck`, `npm run build` lolos; `prisma migrate status` up to date (21 migration); seed berhasil. Smoke service ke Neon mencakup create/update/publish, penolakan berita tanpa cover, schedule/cancel, archive, unggah media 1x1 (ditolak dimensi), unggah cover 1600×900 + publish + hapus media, pemilihan cover 16:9 dan penolakan cover 1:1, penolakan OG image 1:1, job auto-publish, revisi, dan daftar CMS. Smoke HTTP publik `GET /public/content` dan detail mengembalikan 200 dengan header cache yang benar. Seluruh data/audit/user/aset smoke dibersihkan dan trigger dipulihkan.
- Belum: UI CMS/publik, pengujian HTTP CMS dengan akun login nyata, registrasi cron produksi untuk job konten, dan verifikasi retensi Cloudinary di production.
- Perubahan belum di-commit; branch `feature/backend-content` siap direview.

## 2026-12-15 — FAQ selesai (backend core)

- Schema FAQ ditambahkan: enum `faq_status`/`faq_revision_action`, `FaqCategory`, `Faq`, dan `FaqRevision`; relasi ke `User` untuk pembuat/pengubah/penerbit/revisi. Migration `20261215120000_add_faq` diterapkan ke Neon (20 migration total) dengan constraint panjang/status/unggulan/arsip, unique case-insensitive nama kategori, partial unique `featured_order`, index publik + trigram, trigger batas 5 unggulan, trigger revisi append-only, dan larangan hapus FAQ.
- Modul `src/modules/faq` mencakup:
  - CRUD kategori dengan pengecekan slug/nama, larangan hapus kategori yang masih dipakai, dan hitungan `faqCount`/`publishedCount`;
  - create/update FAQ `DRAFT`, publish, arsip dengan alasan, daftar riwayat, snapshot revisi, dan restore yang membuat revisi baru tanpa mengubah status/`publishedAt`;
  - optimistic concurrency `expectedUpdatedAt`, permission `faq.read`/`faq.manage`/`faq.publish`, serta syarat `faq.publish` untuk mengubah FAQ terbit;
  - sanitasi server-side memakai `sanitize-html` (allowlist strong/b/em/i/p/br/ul/ol/li/a, hanya http/https/mailto), penolakan gambar/embed/script/style, perhitungan `answerText`, dan `FAQ_CONTENT_SANITIZED` bila input berubah;
  - cache publik tag `faq`/`faq:homepage` dan invalidasi saat publish/archive/restore/update, rate limit 60/menit mutasi dan 240/menit baca.
- API CMS `/api/v1/faq*` dan publik `/api/v1/public/faq*` dibuat. Respons publik memakai `cache-control: public, s-maxage=300, stale-while-revalidate=600`; `successResponse` tidak lagi menimpa header cache bila route sudah menentukannya.
- Seed kategori FAQ (`umum`, `ibadah`, `keanggotaan`, `pelayanan`) ditambahkan, tetapi hanya dijalankan bila sudah ada pengguna aktif dengan akses konten karena `created_by` wajib.
- Verifikasi: `npm test` 25 file/205 test, `npm run lint`, `npm run typecheck`, `npm run build` lolos; `prisma migrate status` up to date. Smoke service ke Neon mencakup kategori, create, publish, update unggulan, daftar revisi, restore, arsip, daftar/detail; data smoke dibersihkan.
- Belum: UI CMS/publik FAQ, pengujian HTTP end-to-end dengan akun nyata, dan validasi JSON-LD `FAQPage` (bagian UI).
- Sudah di-merge ke `development` melalui PR #16.

## 2026-12-15 — Contact selesai (backend core)

- Schema kontak ditambahkan: enum `contact_status`/`contact_reply_status`, `ContactMessage`, dan `ContactReply`; relasi ke `User` untuk pembaca pertama, penyelesai, penanda spam, dan pembuat balasan. Migration `20261212120000_add_contact` diterapkan ke Neon (19 migration total) dengan constraint email/panjang/status, index status/tanggal, dan GIN trigram untuk nama/email/subjek.
- Form publik `POST /api/v1/public/contact` memakai JSON, honeypot `website`, consent, normalisasi email lowercase, dan idempotency key 10 menit. Rate limit Redis: 3/10 menit per email, 10/10 menit per IP; Redis gagal berarti 503 dan pesan tidak disimpan. IP disimpan sebagai HMAC-SHA256, user agent maks 500 karakter, respons selalu `202 { received: true }`.
- CMS mencakup daftar dengan filter status/tanggal/pencarian + hitungan per status, detail yang mengisi `firstReadAt` sekali, perubahan status dengan transisi yang divalidasi, balasan email ter-queue, retry maksimal 3, dan hard delete dengan konfirmasi `HAPUS`.
- Balasan memakai snapshot `recipientEmail`; body di-escape saat membentuk email. Worker `processContactReplyQueue` terpasang di job scheduler `contact-replies` dan `daily`, tetapi pengiriman Resend nyata belum diuji end-to-end.
- Notifikasi `CONTACT_MESSAGE_RECEIVED` dikirim best effort ke rule yang sudah ada. Audit tidak menyimpan isi pesan/email/subjek; rate limit diaudit agregat per jam per IP hash.
- Verifikasi: `npm test`, lint, typecheck, build.

## 2026-12-11 — Documents pindah ke Google Drive

- Keputusan: berkas dokumen tidak lagi disimpan di Cloudinary; `document_versions` menyimpan `drive_url` dan `drive_file_id`. Cloudinary hanya untuk gambar.
- Migration `20261211120000_documents_drive_links` diterapkan ke Neon (18 migration total): menambah kolom Drive, menghapus kolom storage/checksum, membuat `original_filename` dan `size_bytes` opsional, unique `(document_id, drive_file_id)`, serta constraint URL/ID Drive. Migrasi menolak jalan bila sudah ada versi lama.
- API berubah: `POST /documents` dan `POST /documents/:id/versions` menerima JSON (`driveUrl`, `mimeType`, `originalFilename`, `sizeBytes`), bukan multipart. `POST /documents/:id/download` mengembalikan `{ url, provider: "google_drive", filename }`; unduhan publik redirect 302 ke Drive.
- Validator tautan Drive dipakai bersama dengan administration di `src/lib/google-drive.ts`. Folder dan Google Docs ditolak untuk dokumen.
- Visibilitas hanya mengubah akses API; berkas tidak dipindah. Dokumen privat wajib memakai sharing Drive `Restricted`.
- `storage.ts`, `files.ts`, dan dependency `file-type` dihapus. Verifikasi: `npm test`, lint, typecheck, build.
- Belum: UI dokumen, pemindaian malware (ADR-012), dan penyesuaian sharing Drive otomatis.

## 2026-12-05 — Documents selesai (backend core)

- Schema dokumen ditambahkan: enum kategori/visibilitas/status/periode reset, `Document`, `DocumentVersion`, dan `DocumentNumberRule`; relasi ke `User` untuk pembuat/pengubah/pengunggah versi dan ke `Administration` sebagai tautan opsional. Nomor, kategori, `issued_at`, serta tanggal dokumen dijaga trigger database; dokumen/versi tidak dapat dihapus.
- Migration `20261205120000_add_documents` diterapkan ke Neon (17 migration total): tabel, constraint metadata/tag/ukuran/MIME, partial unique satu versi `is_current`, GIN tag dan trigram judul, trigger nomor immutable, tanggal WIB, `updated_at`, dan larangan hapus. Seed menambahkan 6 aturan nomor per kategori tanpa menimpa `next_number` yang sudah berjalan.
- Modul `src/modules/documents` mencakup:
  - validasi upload PDF/DOCX/XLSX maksimal 20 MB dengan allowlist MIME/ekstensi, verifikasi magic bytes `file-type`, checksum SHA-256, dan nama file sistem;
  - adapter Cloudinary `raw` dengan tipe `upload` untuk publik dan `private` untuk privat, pemindahan tipe saat visibilitas berubah, signed download 5 menit, serta proxy unduhan publik tanpa membuka URL storage;
  - penomoran atomik per kategori (`FOR UPDATE`), reset tahunan, retry bentrok maksimal 3, pratinjau format, metadata wajib per kategori, versioning append-only maksimal 50 dengan satu versi aktif, arsip/pulihkan, dan optimistic concurrency `expectedUpdatedAt`;
  - rate limit, audit create/update/visibilitas/versi/arsip/pulihkan/aturan nomor/unduhan privat, dan audit agregat harian unduhan publik;
  - cache tag `documents-public` untuk daftar/detail publik dan invalidasi saat dokumen publik berubah.
- API CMS `/api/v1/documents*` dan publik `/api/v1/public/documents*` dibuat dengan route tipis, permission `documents.*`, CSRF/origin guard untuk mutasi, serta streaming unduhan publik berheader attachment/nosniff.
- Catatan operasional: akun Cloudinary saat ini menolak akses langsung CDN `raw` publik (401), sehingga semua unduhan—termasuk dokumen publik—memakai signed download API Cloudinary. Uji nyata memastikan aset privat tidak dapat diakses lewat URL publik dan signed URL tetap bekerja setelah perpindahan tipe.
- Verifikasi: `npm run lint`, `npm run typecheck`, `npm test` 23 file/181 test, dan `npm run build` lolos. Smoke end-to-end ke Neon + Cloudinary mencakup create, list, unduh privat, versi baru, pindah ke publik, public list/detail/download via HTTP, arsip, dan pulihkan; aset serta data uji dibersihkan dan trigger dipulihkan.
- Belum dikerjakan:
  - UI CMS dokumen dan halaman publik dokumen belum dibuat;
  - pemindaian malware tetap ditunda sesuai ADR-012; mitigasi yang aktif adalah allowlist, magic bytes, nama sistem, signed URL, dan larangan render inline;
  - kuota/limit Cloudinary dan masa retensi aset belum ditetapkan untuk produksi;
  - backup dan job pemeliharaan dokumen belum diaktifkan (`BACKUP_ENABLED=false`).

## 2026-12-05 — Scheduler dan notifikasi peserta event

- Scheduler internal ditambahkan di `GET/POST /api/v1/internal/jobs` dengan Bearer `CRON_SECRET`. Job yang tersedia: `notifications-email`, `events-auto-complete`, dan `daily`; eksekusi memakai lock Upstash `SET NX EX` 10 menit agar dua pemanggil tidak menjalankan job yang sama bersamaan.
- `processNotificationEmailQueue` sekarang dapat dipanggil scheduler; retry email tetap memakai backoff 1/5/30 menit dan audit `NOTIFICATION_EMAIL_RETRIED`.
- Job `autoCompletePastEvents` menandai event `PUBLISHED` sebagai `COMPLETED` bila seluruh jadwal WIB sudah lewat. Update memakai `updateMany` dengan syarat status masih `PUBLISHED`, sehingga idempoten; audit `EVENT_COMPLETED` ditulis dengan metadata `automatic: true`.
- Notifikasi peserta event ditambahkan untuk pemicu: event dipublikasikan (in-app CMS), jadwal `PUBLISHED` berubah (email peserta `REGISTERED`/`CONFIRMED`), event dibatalkan (email seluruh peserta non-`CANCELLED`), pendaftaran berhasil (email), dan status peserta menjadi `CONFIRMED` (email).
- Notifikasi peserta dibuat per peserta agar personalisasi `recipientName` dan delivery log per email; kegagalan notifikasi tidak menggagalkan transaksi utama. Penerima tanpa email tetap dicatat dengan delivery `SKIPPED`/`NO_EMAIL`.
- Lapisan notifications diperluas dengan penerima eksternal (`userId = null`), event type peserta, template email baru, dan bypass rule untuk email transaksional. Migration `20261205090000_notification_external_recipients` mengizinkan penerima eksternal tanpa email dan menambah unique index email eksternal per notifikasi.
- Seed menjadi 23 template dan 13 rule; template peserta: `EVENT_PARTICIPANT_SCHEDULE_CHANGED`, `EVENT_PARTICIPANT_CANCELLED`, `EVENT_REGISTRATION_CONFIRMED`, dan `EVENT_PARTICIPANT_CONFIRMED`.
- Verifikasi: `npm run lint`, `npm run typecheck`, `npm test` 20 file/158 test, dan `npm run build` lolos; `prisma migrate status` up to date. Smoke Neon memverifikasi 2 peserta (satu beremail, satu tanpa email) menghasilkan 2 notifikasi, delivery `PENDING` untuk email dan `SKIPPED`/`NO_EMAIL` untuk tanpa email, serta dedupe tidak membuat notifikasi baru pada pemanggilan kedua. Data smoke dibersihkan.
- Belum dikerjakan:
  - notifikasi event saat jadwal ditambah/dihapus belum dipicu; baru perubahan jadwal yang ada;
  - jadwal cron produksi (mis. Vercel Cron) belum didaftarkan; endpoint harus dipanggil dengan `Authorization: Bearer <CRON_SECRET>`;
  - email nyata via Resend untuk notifikasi peserta belum diuji end-to-end;
  - notifikasi administrasi, finance, kontak, laporan, dan error sistem masih menunggu integrasi domain terkait.

## 2026-12-04 — Notifications selesai (backend core)

- Schema notifikasi ditambahkan: `NotificationTemplate`, `NotificationTemplateRevision`, `Notification`, `NotificationRecipient`, `NotificationRule`, `NotificationDeliveryLog`, dan `NotificationPreference`; relasi balik ke `User` untuk pembuat template/rule dan penerima.
- Migration `20261204062743_notifications` diterapkan ke Neon: tabel notifikasi, constraint kanal/status/prioritas/panjang teks/link, partial index unread, trigger revisi template append-only, dan trigger rule wajib yang tidak dapat diubah/dihapus.
- Seed menambahkan 17 template dan 12 rule notifikasi. Template wajib mencakup `BACKUP_FAILED`, `RESTORE_FAILED`, `SYSTEM_ERROR_REPEATED`, `ACCOUNT_INVITED`, `PASSWORD_RESET`, dan `ROLE_CHANGED`; template opsional mencakup perubahan/pembatalan ibadah dan event, kontak, serta laporan. Seed idempotent dan tidak menimpa template/rule yang sudah diubah.
- Modul `src/modules/notifications` dibuat:
  - renderer variabel allowlist (`actorName`, `eventType`, `entityType`, `entityName`, `action`, `occurredAt`, `link`, `churchName`, `recipientName`) dengan escape HTML;
  - dispatch event, dedupe key, prioritas `CRITICAL` untuk notifikasi wajib, preferensi per pengguna, delivery log `IN_APP`/`EMAIL`, dan worker retry email maksimal 3 kali dengan backoff 1/5/30 menit;
  - template CRUD + revisi append-only + preview + test email; rule list/update; preferensi; notifikasi milik pengguna; notifikasi manual; dan daftar delivery log dengan email tersamar;
  - rate limit baca/mutasi/kirim manual/test email, audit untuk perubahan template/rule, kirim manual, retry email, dan read-all.
- API `/api/v1/notifications/*`, `/api/v1/notification-templates/*`, `/api/v1/notification-rules/*`, dan `/api/v1/notification-delivery-logs` memakai route tipis dengan session, permission, CSRF, dan origin guard.
- Integrasi awal:
  - perubahan role mengirim `ROLE_CHANGED` ke pengguna terkait dan seluruh `super_admin`/`admin_gereja`;
  - update/cancel jadwal event dan ibadah mengirim notifikasi dengan dedupe per jam/per resource.
- Verifikasi: `npm test` 19 file/155 test, `npm run lint`, `npm run typecheck`, dan `npm run build` lolos. Smoke service ke Neon mencakup dispatch wajib, dedupe, delivery log, list/unread/mark-read, preferensi, preview template, rule seed, dan delivery log; data smoke dibersihkan.
- Batas slice / belum dikerjakan:
  - cron/endpoint scheduler untuk `processNotificationEmailQueue` dan auto-complete event lampau belum dijadwalkan; worker saat ini berupa service yang siap dipanggil scheduler;
  - notifikasi administrasi/finance, pesan kontak, laporan siap, backup/restore, dan error sistem belum memanggil dispatch karena domain sumber belum ada atau belum diintegrasikan;
  - notifikasi peserta event (pendaftaran/pembatalan) belum dikirim ke peserta; `notificationsQueued` pada event masih berupa hitungan peserta yang dapat dinotifikasi, bukan delivery nyata;
  - aktivasi akun dan reset password masih memakai pengiriman email langsung; integrasi ke `ACCOUNT_INVITED`/`PASSWORD_RESET` ditunda sampai worker email terjadwal agar alur auth tidak bergantung pada antrean yang belum diproses;
  - UI lonceng/halaman notifikasi CMS dan halaman pengaturan template/rule belum dibuat;
  - pengiriman email nyata via Resend belum diuji end-to-end; smoke hanya memverifikasi antrean delivery log.

## 2026-12-04 — Finance selesai (backend core)

- Schema finance ditambahkan: `ChartOfAccount`, `FinancialAccount`, `TransactionCategory`, `FinancialPeriod`, `FinancialImportBatch`, `Transfer`, `FinancialTransaction`, `TransactionApproval`, `Journal`, `JournalLine`, `OpeningBalance`, dan `FinanceIdempotencyKey`; relasi balik ke `User`/`Ministry`.
- Migration manual diterapkan ke Neon:
  - `20261204090000_finance` — tabel finance, constraint format/status/nominal, partial unique reversal, sequence nomor, trigger periode/append-only/keseimbangan jurnal, dan view saldo/ringkasan;
  - `20261204091000_finance_idempotency` — penyimpanan replay `Idempotency-Key` untuk create transaksi dan transfer;
  - `20261204092000_finance_align_spec` — status periode `REOPENED`, nilai action approval, dan sumber jurnal `ADJUSTMENT` sesuai `data.md`.
- Seed menambahkan 19 COA dasar, 7 kategori transaksi, periode 3 tahun, dan role `super_admin` untuk `finance.reopen`.
- Modul `src/modules/finance/`: schema Zod, akun kas, COA, kategori, transaksi (termasuk reversal/adjustment), transfer, jurnal, saldo awal, periode, import CSV/XLSX, laporan summary/by-account/by-category/consolidated/balances, export CSV/XLSX, scope komisi, rate limit, audit, dan serialisasi `BIGINT` ke number.
- API `/api/v1/finance/*` memakai catch-all route tipis; create transaksi/transfer mewajibkan `Idempotency-Key`, replay mengembalikan resource yang sama, payload berbeda menghasilkan `FIN_IDEMPOTENCY_CONFLICT`.
- Aturan utama yang diterapkan: jurnal double-entry seimbang, posting hanya setelah `VERIFIED` (di bawah ambang) atau `APPROVED` (≥ ambang), approval transaksi ≥ Rp 5.000.000 oleh `ketua_majelis`, transfer selalu butuh approval, verifikator/approver tidak boleh pembuat, periode tertutup menolak transaksi, reversal menetralkan laporan, dan BK hanya melihat akun komisinya.
- Verifikasi: `npm test` 17 file/125 test, `npm run lint`, `npm run typecheck`, `npm run build`; smoke service ke Neon mencakup transaksi, approval, reversal, transfer, saldo awal, import, laporan, dan idempotency. Data smoke dibersihkan dan seed dijalankan ulang.
- Batas slice / belum dikerjakan:
  - UI `/cms/finance` dan integrasi HTTP dengan database nyata (login/CSRF/session) belum dibuat;
  - notifikasi finance dan job terjadwal belum ada (menunggu domain `notifications`);
  - export laporan memakai data agregat; template khusus akuntansi/bank belum ada;
  - Playwright end-to-end finance belum dijalankan.

## 2026-12-03 — Administration selesai (slice core)

- Schema administrasi ditambahkan ke `prisma/schema.prisma`: enum `administration_status`, `administration_participant_role`, `administration_action`; model `AdministrationType`, `AdministrationRequirement`, `Administration`, `AdministrationParticipant`, `AdministrationSubmission`, `AdministrationDocument`, `AdministrationHistory`; relasi ke `Member`, `User`, dan `DeathConfirmation`.
- Migration manual `20261203150000_add_administration` dibuat dan diterapkan ke Neon:
  - tabel jenis, persyaratan, administrasi, peserta, submission, dokumen, riwayat; kolom tambahan `death_confirmations` (`confirmed_by_name`, `confirmed_by_relation`, `confirmed_at`, `status_applied_at`);
  - constraint format kode, nama, tanggal kejadian/pencatatan, alasan penolakan, snapshot persyaratan, nomor dokumen, dan status historis;
  - unique nomor administrasi, nomor dokumen, kode jenis/persyaratan, peserta per peran, submission per kode, satu dokumen per submission, dan satu konfirmasi kematian per administrasi;
  - sequence global `administration_number_seq` untuk nomor `001/TYPE/ROMAN/YEAR`;
  - trigger larangan hapus jenis/persyaratan/administrasi/dokumen, riwayat append-only, serta view `v_administration_list`, `v_administration_detail`, `v_administration_workflow_stats`, dan `v_death_confirmations`.
- Seed jenis administrasi ditambahkan: `BAPTIS`, `SIDI`, `PERNIKAHAN`, `KEMATIAN`, `PINDAH_MASUK`, `PINDAH_KELUAR`, `SURAT_KETERANGAN`. Seed dijalankan ulang: 7 jenis administrasi.
- Modul `src/modules/administration` dibuat:
  - schema Zod jenis, persyaratan, daftar, create/update, peserta, penyelesaian persyaratan, workflow, issue/archive/reopen, dokumen, data historis, dan konfirmasi kematian;
  - service lengkap dengan rate limit 300/menit baca, 60/menit mutasi, 20/menit tambah tautan dokumen;
  - serializer internal yang hanya mengembalikan metadata dokumen yang aman.
- Aturan yang diterapkan:
  - jenis anggota wajib `subjectMemberId` dan anggota harus `ACTIVE`; nama subjek disimpan sebagai snapshot;
  - kode jenis immutable setelah dipakai; jenis hanya dapat dinonaktifkan bila tidak ada administrasi aktif;
  - `recordedDate` tidak boleh sebelum `eventDate` atau melewati hari ini;
  - submission disalin dari persyaratan aktif saat administrasi dibuat; perubahan persyaratan tidak berlaku surut;
  - penyelesaian wajib dokumen bila `requiresDocument`; dokumen harus milik administrasi yang sama;
  - submit memblokir persyaratan wajib yang belum lengkap; verifikasi dan persetujuan tidak boleh oleh pembuat; persetujuan juga tidak boleh oleh pemverifikasi;
  - penolakan wajib alasan 10–300 karakter; reopen hanya dari `REJECTED`;
  - issue hanya dari `APPROVED`, sekali saja, memakai sequence global dan bulan WIB;
  - arsip hanya dari `ISSUED`; semua mutasi `DRAFT` memakai `expectedUpdatedAt` bila dikirim;
  - data historis langsung `ARCHIVED`, wajib tanggal lampau, dan nomor lama dapat dipertahankan;
  - konfirmasi kematian memakai `members.markDeceased` dalam transaksi yang sama, menutup keluarga/komisi, dan tidak dapat dibatalkan.
- Route API dibuat:
  - `GET/POST /api/v1/administration/types`;
  - `PATCH /api/v1/administration/types/[id]`;
  - `POST /api/v1/administration/types/[id]/deactivate`;
  - `POST /api/v1/administration/types/[id]/requirements`;
  - `PATCH /api/v1/administration/types/[id]/requirements/[requirementId]`;
  - `GET/POST /api/v1/administrations`;
  - `GET/PATCH /api/v1/administrations/[id]`;
  - `POST /api/v1/administrations/historical`;
  - `POST /api/v1/administrations/[id]/participants`;
  - `DELETE /api/v1/administrations/[id]/participants/[participantId]`;
  - `PATCH /api/v1/administrations/[id]/requirements/[submissionId]`;
  - `POST /api/v1/administrations/[id]/submit|verify|approve|reject|issue|archive|reopen`;
  - `GET /api/v1/administrations/[id]/histories`;
  - `POST /api/v1/administrations/[id]/documents`;
  - `GET /api/v1/administrations/[id]/documents/[documentId]/download`;
  - `POST /api/v1/administrations/[id]/documents/[documentId]/archive`;
  - `POST /api/v1/administration/death-confirmations`.
- Dokumen memakai tautan Google Drive: `POST /documents` menerima JSON `driveUrl` (HTTPS `drive.google.com`, `docs.google.com`, atau `drive.usercontent.google.com`), maksimal 20 dokumen aktif, dan `GET /download` mengembalikan tautan tersimpan. Tidak ada penyimpanan berkas lokal maupun Cloudinary. Migration `20261203160000_administration_drive_links` menambah `drive_url`, constraint domain Google Drive, menghapus kolom berkas lama, dan memperbarui view `v_administration_detail`.
- Audit diperluas: seluruh aksi administrasi, tambah tautan/arsip dokumen, data historis, dan `DEATH_CONFIRMED`; metadata allowlist ditambah field administrasi yang aman.
- Unit test schema administrasi ditambahkan. `npm test` lolos: 16 file, 109 test.
- Verifikasi:
  - `npm run lint`, `npm run typecheck`, dan `npm run build` lolos; 23 route administrasi terdeteksi;
  - `npx prisma migrate status` up to date; seed berhasil;
  - smoke test service langsung: create `SURAT_KETERANGAN` dengan persyaratan wajib dokumen, tambah tautan Google Drive, lengkapi persyaratan, submit, verify oleh aktor berbeda, approve oleh aktor ketiga, issue nomor `NNN/SURAT_KETERANGAN/XII/2026`, buka tautan dokumen, arsip dokumen, arsip administrasi, list/detail/riwayat; seluruh data smoke, audit, dan user sudah dibersihkan;
  - database pengembangan kembali tanpa data administrasi.
- Batas slice / keputusan yang belum final:
  - UI `/cms/administration` dan halaman publik terkait belum dibuat;
  - dokumen bergantung pada izin berbagi Google Drive; tautan harus dapat diakses pengguna yang berwenang dan pemilik berkas bertanggung jawab atas retensi;
  - notifikasi status administrasi belum dikirim karena domain `notifications` belum ada;
  - import data historis tidak menyalin persyaratan (sesuai sifat arsip);
  - belum ada test integrasi HTTP/service dengan database nyata di Vitest.
- Belum di-commit dan belum di-push; menunggu konfirmasi.

## 2026-12-03 — Events selesai (slice core)

- Schema event ditambahkan ke `prisma/schema.prisma`: enum `event_category`, `event_status`, `event_participant_status`; model `Event`, `EventSchedule`, `EventRegistration`, `EventParticipant`; relasi ke `User` dan `Member`.
- Migration manual `20261203140000_add_events` dibuat dan diterapkan ke Neon:
  - constraint judul/slug/deskripsi/kategori, rentang tanggal jadwal 2000–3 tahun, jam 04:00–23:00, durasi maksimal 12 jam, lokasi, periode pendaftaran, kuota, status peserta, dan alasan pembatalan;
  - unique slot jadwal per event, unique konfigurasi pendaftaran, partial unique index anggota aktif per event, index pencarian/laporan;
  - trigger larangan hapus event/konfigurasi/peserta, event terminal immutable, publikasi wajib deskripsi + minimal satu jadwal, dan trigger pemeliharaan `first_schedule_date`/`last_schedule_date`;
  - view `v_event_participant_summary`, `v_event_list`, dan `v_event_public`.
- Modul `src/modules/events` dibuat:
  - schema Zod event, jadwal, pendaftaran, peserta, status peserta, filter daftar, publik, dan registrasi publik;
  - service CRUD event tanpa delete, siklus `DRAFT → PUBLISHED → COMPLETED/CANCELLED`, jadwal, konfigurasi/buka/tutup pendaftaran, daftar/tambah peserta, perubahan status, publikasi, pembatalan, dan registrasi publik;
  - serializer internal/publik dengan kontak peserta dan alasan batal hanya untuk pemegang `events.participant.manage`;
  - rate limit 300/menit baca, 60/menit mutasi, 60/menit publik, dan 5/jam/IP + 30/jam/event untuk registrasi publik.
- Aturan yang diterapkan:
  - slug otomatis dari judul dan diberi sufiks bila bentrok;
  - publikasi wajib deskripsi dan minimal satu jadwal; event `COMPLETED`/`CANCELLED` terkunci;
  - jadwal tidak boleh beririsan dalam event yang sama; jadwal terakhir event `PUBLISHED` tidak dapat dihapus;
  - pendaftaran harus ditutup sebelum jadwal terakhir; kuota tidak boleh di bawah jumlah peserta aktif;
  - identitas peserta internal harus salah satu: anggota aktif atau nama eksternal; anggota tidak boleh terdaftar dua kali pada event yang sama;
  - pembatalan peserta wajib alasan 10–200 karakter dan ditolak setelah event dimulai; `NO_SHOW → ATTENDED` hanya admin gereja dan wajib alasan;
  - pembatalan event membatalkan seluruh peserta aktif, menutup pendaftaran, dan mengembalikan `notificationsQueued`;
  - cache publik 5 menit dengan tag `events-public`, diinvalidasi pada setiap mutasi.
- Route API dibuat:
  - `GET/POST /api/v1/events`;
  - `GET/PATCH /api/v1/events/[id]`;
  - `POST /api/v1/events/[id]/publish|complete|cancel`;
  - `POST /api/v1/events/[id]/schedules`;
  - `PATCH/DELETE /api/v1/events/[id]/schedules/[scheduleId]`;
  - `PUT /api/v1/events/[id]/registration`;
  - `POST /api/v1/events/[id]/registration/open|close`;
  - `GET/POST /api/v1/events/[id]/participants`;
  - `POST /api/v1/events/[id]/participants/[participantId]/status`;
  - `GET /api/v1/public/events` dan `GET /api/v1/public/events/[slug]`;
  - `POST /api/v1/public/events/[slug]/registrations`.
- Audit diperluas: `EVENT_CREATED`, `EVENT_UPDATED`, `EVENT_PUBLISHED`, `EVENT_COMPLETED`, `EVENT_CANCELLED`, `EVENT_SCHEDULE_*`, `EVENT_REGISTRATION_*`, `EVENT_QUOTA_UPDATED`, `EVENT_PARTICIPANT_*`; metadata allowlist ditambah field event yang aman.
- Helper `parseOptionalJson` ditambahkan agar endpoint dengan body opsional (publish/open/close) tetap menerima body kosong.
- Unit test schema event ditambahkan. `npm test` lolos: 15 file, 90 test.
- Verifikasi:
  - `npm run lint`, `npm run typecheck`, dan `npm run build` lolos; seluruh route event dan publik terdeteksi;
  - smoke test service langsung: create event, tambah jadwal, publish, konfigurasi + buka pendaftaran, tambah peserta, ubah jadwal (1 notifikasi antre), konfirmasi peserta, detail ringkasan, dan pembatalan event (1 peserta batal, 1 notifikasi antre);
  - smoke test API publik lewat server Next: list 200, detail 200, registrasi publik 201, dan detail berikutnya menampilkan `activeParticipantCount=1`/`remainingQuota=4`;
  - data smoke event, peserta, audit, dan user sementara sudah dibersihkan; database pengembangan kembali tanpa data event.
- Batas slice / keputusan yang belum final:
  - UI `/cms/events`, `/kegiatan`, dan `/kegiatan/[slug]` belum dibuat;
  - notifikasi masih berupa hitungan `notificationsQueued`; job asinkron dan `notification_deliveries` belum dibuat karena domain `notifications` belum ada;
  - job harian otomatis untuk menandai event lampau `COMPLETED` belum dijadwalkan;
  - `contact` pada detail publik masih statis (`Sekretariat Jemaat`, telepon `null`) karena belum ada konfigurasi kontak jemaat;
  - belum ada test integrasi route/service dengan database nyata di Vitest.
- Belum di-commit dan belum di-push; menunggu konfirmasi.

## 2026-12-03 — Worship selesai (slice core)

- Schema ibadah ditambahkan ke `prisma/schema.prisma`: enum `worship_schedule_status`, `worship_officer_role`; model `WorshipCategory`, `WorshipSchedule`, `WorshipOfficer`, `ScheduleRevision`, `WorshipAttendanceSummary`; relasi ke `Member` dan `User`.
- Migration manual dibuat dan diterapkan ke Neon:
  - `20261203120000_add_worship`: tabel kategori/jadwal/petugas/revisi/kehadiran, constraint format kode/nama/tanggal/jam/durasi/alasan, generated column `total_count`, partial unique index slot jadwal dan anggota per jadwal, index laporan;
  - `20261203130000_fix_worship_timezone_constraints`: memperbaiki constraint publikasi agar `DRAFT → COMPLETED` tetap valid, dan batas tanggal/kehadiran memakai zona waktu `Asia/Jakarta`;
  - trigger larangan hapus kategori/jadwal/rekap, trigger revisi append-only, trigger kategori aktif, trigger anggota petugas harus `ACTIVE`, trigger kehadiran hanya untuk jadwal lampau dan tidak dibatalkan;
  - view `v_worship_public_schedule`, `v_worship_schedule_detail`, `v_worship_report_monthly`.
- Seed kategori ibadah ditambahkan: `IBADAH_MINGGU`, `IBADAH_PEMUDA`, `IBADAH_ANAK`, `IBADAH_KELUARGA`, `IBADAH_KAUM_BAPAK`, `IBADAH_KAUM_PEREMPUAN`. Seed dijalankan ulang: 6 kategori ibadah.
- Modul `src/modules/worship` dibuat:
  - schema Zod kategori, jadwal, petugas, revisi, kehadiran, laporan, export, dan endpoint publik;
  - service kategori, jadwal, siklus status, petugas, revisi, kehadiran, laporan, export CSV/XLSX, dan endpoint publik;
  - serializer internal/publik dengan `externalContact` hanya dikembalikan pada detail internal bila aktor punya `worship.manage`;
  - rate limit 300/menit baca, 60/menit mutasi, 100/menit publik.
- Aturan yang diterapkan:
  - jadwal `CANCELLED` dikecualikan dari unique slot; `COMPLETED`/`CANCELLED` terminal;
  - publikasi wajib minimal satu `PENGKHOTBAH`; revisi jadwal `PUBLISHED` wajib alasan 10–200 karakter;
  - perubahan petugas pada jadwal `PUBLISHED` membuat revisi; snapshot revisi tidak memuat `externalContact`;
  - satu anggota maksimal satu tugas per jadwal; kapasitas peran dikunci dengan row lock jadwal;
  - kehadiran ditolak untuk jadwal mendatang/dibatalkan, hanya satu rekap per jadwal, dan otomatis menyelesaikan jadwal;
  - perubahan kehadiran setelah 7 hari wajib alasan;
  - laporan maksimal 5 tahun dan export maksimal 50.000 baris;
  - cache publik 5 menit dengan tag `worship-public`, diinvalidasi pada setiap mutasi.
- Route API dibuat:
  - `GET/POST /api/v1/worship/categories`;
  - `PATCH /api/v1/worship/categories/[id]`;
  - `POST /api/v1/worship/categories/[id]/deactivate`;
  - `GET/POST /api/v1/worship/schedules`;
  - `GET/PATCH /api/v1/worship/schedules/[id]`;
  - `POST /api/v1/worship/schedules/[id]/publish|complete|cancel`;
  - `POST /api/v1/worship/schedules/[id]/officers`;
  - `PATCH/DELETE /api/v1/worship/schedules/[id]/officers/[officerId]`;
  - `GET /api/v1/worship/schedules/[id]/revisions`;
  - `POST/PATCH /api/v1/worship/schedules/[id]/attendance`;
  - `GET /api/v1/worship/reports` dan `/reports/export`;
  - `GET /api/v1/public/worship/schedules`.
- Audit diperluas: `WORSHIP_CATEGORY_*`, `WORSHIP_SCHEDULE_*`, `WORSHIP_OFFICER_*`, `WORSHIP_ATTENDANCE_*`; metadata allowlist ditambah field ibadah yang aman.
- Unit test schema worship ditambahkan. `npm test` lolos: 14 file, 77 test.
- Verifikasi:
  - `npm run lint`, `npm run typecheck`, dan `npm run build` lolos; seluruh route worship dan publik terdeteksi;
  - smoke test DB dalam transaksi rollback: time roundtrip `07:00–09:00` benar, generated `total_count` = 12, `DRAFT → COMPLETED` valid, kehadiran WIB valid;
  - smoke test produksi: `GET /api/v1/public/worship/schedules` mengembalikan `200` dan `{"data":[]}`;
  - database pengembangan kembali bersih: 6 kategori seed, 0 jadwal, 0 petugas, 0 revisi, 0 rekap, 0 user.
- Batas slice / keputusan yang belum final:
  - UI `/cms/worship` dan `/jadwal-ibadah` belum dibuat;
  - notifikasi perubahan jadwal masih berupa penanda `notified` di response, belum mengirim event ke domain `notifications` yang belum ada;
  - export PDF belum tersedia (hanya CSV/XLSX);
  - penguncian kapasitas peran hanya di service; trigger kapasitas database belum ditambahkan;
  - belum ada test integrasi route/service dengan database nyata.
- Belum di-commit dan belum di-push; menunggu konfirmasi.

## 2026-12-03 — Ministries selesai (slice core)

- Schema komisi ditambahkan ke `prisma/schema.prisma`: enum `ministry_status`; model `MinistryCategory`, `Ministry`, `MinistryPeriod`, `MinistryPosition`, `MinistryMembership`, `MinistryAssignment`; relasi ke `Member` dan `User`.
- Migration manual `20261203090000_add_ministries` dibuat dan diterapkan ke Neon:
  - constraint format kode, nama, tanggal, kapasitas jabatan, tanggal keanggotaan/penugasan, serta status penugasan;
  - partial unique index `ux_ministry_period_active`, `ux_ministry_membership_active`, `ux_ministry_assignment_member_active`;
  - composite foreign key periode/keanggotaan/posisi agar jabatan dan keanggotaan tidak dapat lintas komisi;
  - trigger larangan hapus seluruh tabel komisi dan perubahan identitas keanggotaan;
  - trigger keanggotaan harus berada di dalam periode dan anggota harus `ACTIVE` saat dibuat;
  - trigger penugasan harus berada di dalam periode dan keanggotaan aktif;
  - view `v_ministry_list`, `v_ministry_members_active`, dan `v_ministry_public`.
- Seed kategori komisi ditambahkan di `prisma/seed/data.ts`: `ANAK`, `PEMUDA`, `DEWASA`, `MUSIK`, `DIAKONIA`, `UMUM`. Seed dijalankan ulang: 12 role, 94 permission, 3 kategori anggota, 6 kategori komisi, 6 posisi organisasi.
- Modul `src/modules/ministries` dibuat:
  - schema Zod kategori, komisi, periode, jabatan, keanggotaan, penugasan, filter, dan detail;
  - service kategori, komisi, siklus periode, jabatan, keanggotaan, penugasan, detail, dan endpoint publik;
  - serializer kategori/komisi/periode/jabatan/keanggotaan/penugasan/publik;
  - rate limit 300/menit baca, 60/menit mutasi, 100/menit publik.
- Aturan yang diterapkan:
  - komisi nonaktif tidak dapat menerima anggota, periode, jabatan, atau penugasan baru;
  - satu anggota hanya boleh punya satu keanggotaan aktif per komisi, tetapi boleh mengikuti beberapa komisi;
  - satu anggota hanya boleh punya satu penugasan aktif per komisi; kapasitas jabatan dihitung per periode dan dikunci dengan `SELECT ... FOR UPDATE`;
  - periode tumpang tindih ditolak dalam transaksi dengan row lock komisi;
  - aktivasi periode lain hanya menonaktifkan periode lama bila `deactivateCurrent=true`;
  - kode komisi immutable setelah ada anggota; kode kategori selalu immutable setelah dibuat;
  - penonaktifan komisi ditolak bila masih ada anggota aktif atau periode aktif;
  - status anggota `DECEASED` dan transfer keluar menutup keanggotaan serta penugasan komisi dalam transaksi yang sama, lalu mencatat audit dan invalidasi tag publik.
- Route API dibuat:
  - `GET/POST /api/v1/ministries/categories`;
  - `PATCH /api/v1/ministries/categories/[id]`;
  - `GET/POST /api/v1/ministries`;
  - `GET/PATCH /api/v1/ministries/[id]`;
  - `POST /api/v1/ministries/[id]/activate|deactivate`;
  - `GET/POST /api/v1/ministries/[id]/periods`;
  - `POST /api/v1/ministries/[id]/periods/[periodId]/activate`;
  - `GET/POST /api/v1/ministries/[id]/positions`;
  - `PATCH /api/v1/ministries/[id]/positions/[positionId]`;
  - `POST /api/v1/ministries/[id]/members`;
  - `POST /api/v1/ministries/[id]/members/[membershipId]/remove`;
  - `POST /api/v1/ministries/[id]/assignments`;
  - `POST /api/v1/ministries/[id]/assignments/[assignmentId]/end`;
  - `GET /api/v1/public/ministries`.
- Audit diperluas: `MINISTRY_CATEGORY_CREATED`, `MINISTRY_CATEGORY_UPDATED`, `MINISTRY_CATEGORY_DEACTIVATED`, `MINISTRY_CREATED`, `MINISTRY_UPDATED`, `MINISTRY_DEACTIVATED`, `MINISTRY_PERIOD_CREATED`, `MINISTRY_PERIOD_ACTIVATED`, `MINISTRY_POSITION_CREATED`, `MINISTRY_POSITION_UPDATED`, `MINISTRY_MEMBER_ADDED`, `MINISTRY_MEMBER_REMOVED`, `MINISTRY_ASSIGNMENT_CREATED`, `MINISTRY_ASSIGNMENT_ENDED`; metadata allowlist ditambah field komisi yang aman.
- Unit test schema ministries ditambahkan. `npm test` lolos: 13 file, 62 test.
- Verifikasi:
  - `npm run lint`, `npx tsc --noEmit`, dan `npm run build` lolos; seluruh route ministries dan publik terdeteksi;
  - smoke test service langsung: kategori/komisi/periode/jabatan/keanggotaan/penugasan, detail periode aktif, endpoint publik, penolakan keluar anggota yang masih menjabat, penolakan deaktivasi dengan periode aktif, serta siklus aktivasi/nonaktivasi komisi;
  - data smoke, audit smoke, user/member sementara dibersihkan; database pengembangan kembali 0 komisi, 6 kategori seed, 0 periode, 0 keanggotaan, 0 penugasan.
- Batas slice / keputusan yang belum final:
  - UI `/cms/ministries`, `/cms/ministries/categories`, dan `/komisi` belum dibuat;
  - endpoint publik sudah memanggil `revalidateTag('ministries-public')`, tetapi pembacaan publik belum memakai cache berlapis;
  - `data.md` menyebut jabatan default `KETUA`/`SEKRETARIS`/`ANGGOTA` saat komisi dibuat, tetapi `api.md` dan `ui.md` menunjukkan jabatan dibuat manual (contoh `KETUA`); implementasi memilih pembuatan manual agar tidak bentrok;
  - tabel `ministry_memberships` memakai kolom tambahan `notes` untuk menampung input API/UI yang tidak tercantum di `data.md`;
  - penguncian kapasitas hanya di service; trigger kapasitas database belum ditambahkan.
- Belum di-commit dan belum di-push; menunggu konfirmasi.

## 2026-12-03 — Organization selesai (slice core)

- Schema organisasi ditambahkan ke `prisma/schema.prisma`: enum `org_position_level`, `pastor_assignment_type`; model `OrganizationPeriod`, `OrganizationPosition`, `OrganizationAssignment`, `PastorAssignment`; relasi ke `Member` dan `User`.
- Migration manual `20261202110000_add_organization` dibuat dan diterapkan ke Neon:
  - constraint rentang periode, satu periode aktif, publikasi hanya periode aktif, format kode posisi, kapasitas, dan tanggal penugasan;
  - partial unique index `ux_org_period_active`, `ux_org_assignment_member_active`, `ux_org_assignment_unique_active`, dan `ux_pastor_single_active_jemaat`;
  - trigger larangan hapus periode/posisi/penugasan/pendeta;
  - trigger penugasan harus berada di dalam periode dan anggota harus `ACTIVE` saat dibuat;
  - trigger perubahan tanggal periode menolak penugasan di luar rentang;
  - view `v_org_structure`, `v_org_public_structure`, dan `v_pastor_active`.
- Seed posisi awal ditambahkan di `prisma/seed/data.ts`: `KETUA_MAJELIS`, `WAKIL_KETUA_MAJELIS`, `SEKRETARIS`, `BENDAHARA`, `ANGGOTA_MAJELIS`, `PENDETA_JEMAAT`. Seed runner memakai timeout transaksi 30 detik agar stabil di Neon.
- Modul `src/modules/organization` dibuat:
  - schema Zod posisi, periode, penugasan, pendeta, filter, dan aksi;
  - service CRUD posisi, siklus periode, aktivasi/publikasi, penugasan struktural, penugasan pendeta, serta endpoint publik;
  - serializer posisi/periode/penugasan/pendeta;
  - rate limit 300/menit baca, 60/menit mutasi, 100/menit publik.
- Aturan yang diterapkan:
  - satu anggota hanya boleh punya satu penugasan struktural aktif;
  - kapasitas posisi dikunci dengan `SELECT ... FOR UPDATE` agar dua request paralel tidak melewati kapasitas;
  - periode tumpang tindih dicek dalam transaksi dengan advisory lock;
  - mengaktifkan periode lain otomatis menonaktifkan dan membatalkan publikasi periode lama;
  - publikasi wajib konfirmasi, periode aktif, dan memiliki penugasan aktif;
  - respons publik tidak memuat `memberId`, `nik`, `address`, `decreeNumber`, atau `notes`.
- Route API dibuat:
  - `GET/POST /api/v1/organization/positions`;
  - `PATCH /api/v1/organization/positions/[id]`;
  - `POST /api/v1/organization/positions/[id]/deactivate`;
  - `GET/POST /api/v1/organization/periods`;
  - `PATCH /api/v1/organization/periods/[id]`;
  - `POST /api/v1/organization/periods/[id]/activate|publish|unpublish`;
  - `GET/POST /api/v1/organization/assignments`;
  - `POST /api/v1/organization/assignments/[id]/end`;
  - `GET/POST /api/v1/organization/pastors`;
  - `PATCH /api/v1/organization/pastors/[id]`;
  - `POST /api/v1/organization/pastors/[id]/end`;
  - `GET /api/v1/public/organization`.
- Audit diperluas: `ORG_POSITION_CREATED`, `ORG_POSITION_UPDATED`, `ORG_PERIOD_CREATED`, `ORG_PERIOD_UPDATED`, `ORG_PERIOD_ACTIVATED`, `ORG_PERIOD_DEACTIVATED`, `ORG_PERIOD_PUBLISHED`, `ORG_PERIOD_UNPUBLISHED`, `ORG_ASSIGNMENT_CREATED`, `ORG_ASSIGNMENT_ENDED`, `PASTOR_ASSIGNMENT_CREATED`, `PASTOR_ASSIGNMENT_UPDATED`, `PASTOR_ASSIGNMENT_ENDED`.
- Unit test schema organisasi ditambahkan. `npm test` lolos: 12 file, 52 test.
- Verifikasi:
  - `npm run lint`, `npm run typecheck`, `npm run build` lolos; seluruh route organisasi dan publik terdeteksi;
  - smoke test service langsung: create/overlap periode, aktivasi, create posisi, validasi publikasi, create/duplikat/konflik penugasan, payload publik tanpa data sensitif, akhir penugasan, deaktivasi posisi, pendeta aktif tunggal, pergantian periode aktif, list riwayat;
  - data smoke dibersihkan; database pengembangan kembali 0 user, 0 member, 0 periode, 0 penugasan, 0 pendeta, dan 6 posisi hasil seed.
- Batas slice / belum dikerjakan:
  - UI `/cms/organization`, `/cms/organization/positions`, `/cms/organization/periods`, `/cms/organization/pastors`, dan `/struktur-organisasi` belum dibuat;
  - endpoint publik belum memakai cache berlapis; invalidasi tag `organization-public` sudah dipanggil tetapi halaman publik belum mengonsumsi tag tersebut;
  - konflik kapasitas mengandalkan row lock service; trigger kapasitas database belum ditambahkan;
  - data `pastor_assignments` memakai tambahan kolom `ended_reason` untuk menyimpan alasan berakhir dari API/UI, meskipun tidak tercantum di `data.md`.
- Belum di-commit dan belum di-push; menunggu konfirmasi.

## 2026-12-02 — Families selesai (slice core)

- Schema keluarga ditambahkan ke `prisma/schema.prisma`: enum `family_status`, `family_role`; model `Family` dan `FamilyMember`; relasi ke `Member` dan `User`.
- Migration manual `20261202100000_add_families` dibuat dan diterapkan ke Neon:
  - sequence global `family_number_seq`;
  - constraint format nomor keluarga, nama, alamat, RT/RW, kode pos, telepon, tanggal bergabung/keluar;
  - partial unique index `ux_family_members_active_member` dan `ux_family_members_active_head`;
  - trigger larangan hapus keluarga/keanggotaan dan perubahan identitas keanggotaan;
  - constraint trigger integritas kepala keluarga dan status nonaktif;
  - trigger `members_family_integrity` yang menolak status `DECEASED`/`TRANSFERRED` selama masih ada keanggotaan keluarga aktif;
  - view `v_family_list`, `v_family_export`, dan `v_member_family_active`.
- Modul `src/modules/families` dibuat:
  - schema Zod create/update/assign/remove/head/status/list/export;
  - service daftar, detail, create, update, assign member, remove member, ganti kepala, deactivate/activate, export CSV/XLSX, dan `closeActiveMembershipForMember` untuk transaksi domain members;
  - serializer daftar/detail/keanggotaan/status.
- Route API dibuat:
  - `GET/POST /api/v1/families`;
  - `GET/PATCH /api/v1/families/[id]`;
  - `POST /api/v1/families/[id]/members`;
  - `POST /api/v1/families/[id]/members/[memberId]/remove`;
  - `PATCH /api/v1/families/[id]/head`;
  - `POST /api/v1/families/[id]/deactivate`;
  - `POST /api/v1/families/[id]/activate`;
  - `GET /api/v1/families/export`.
- Audit diperluas: `FAMILY_MEMBER_ADDED`, `FAMILY_MEMBER_REMOVED`, `FAMILY_HEAD_CHANGED`, `FAMILY_DEACTIVATED`, `FAMILY_ACTIVATED`, `FAMILY_EXPORTED`; metadata allowlist ditambah `familyId`, `familyNumber`, `familyName`, `headMemberId`, `newHeadId`, `previousHeadId`, `previousHeadRole`, `memberId`, `role`, `activeMemberCount`.
- Integrasi members selesai:
  - daftar/detail anggota menampilkan `family`; `familyAddress` dipakai bila alamat anggota kosong;
  - filter `hasFamily` memakai keanggotaan keluarga aktif;
  - export anggota mengisi kolom Nama Keluarga;
  - status `DECEASED` dan transfer keluar menutup keanggotaan keluarga dalam transaksi yang sama, lalu mencatat audit `FAMILY_MEMBER_REMOVED`;
  - kegagalan penutupan keluarga dipetakan ke `MBR_FAMILY_CONFLICT`.
- Unit test baru untuk schema families. `npm test` lolos: 11 file, 44 test.
- Verifikasi:
  - `npm run lint`, `npm run typecheck`, `npm run build` lolos; seluruh route families terdeteksi;
  - smoke test service langsung: create keluarga default name, list/search, detail, assign spouse/child, update alamat, ganti kepala, remove anggota, deactivate ditolak saat masih ada anggota, unique partial index menolak baris aktif ganda, export CSV/XLSX, kematian kepala menutup keanggotaan dan `headAssigned=false`, transfer keluar menutup keanggotaan, deactivate setelah semua keluar, activate tanpa anggota ditolak `FAM_NO_ACTIVE_MEMBER`;
  - data smoke, audit smoke, akun sementara, dan sequence keluarga/anggota sudah dibersihkan/direset; database pengembangan kembali 0 user, 0 member, 0 keluarga.
- Batas slice / belum dikerjakan:
  - export PDF belum didukung (hanya CSV/XLSX); response export masih file langsung, belum signed URL;
  - UI `/cms/families` belum dibuat;
  - aturan data menyatakan keluarga `ACTIVE` wajib punya `HEAD` aktif, tetapi test integrasi TC-FAM-050/052 mengharapkan keluarga tetap aktif tanpa kepala setelah kepala meninggal/transfer. Trigger saat ini mengizinkan state itu hanya bila anggota kepala berstatus `DECEASED`/`TRANSFERRED`; perlu keputusan spec bila aturan ingin diperketat;
  - test TC-FAM-038 (aktivasi keluarga `INACTIVE` yang masih punya anggota) bertentangan dengan syarat deaktivasi yang mengharuskan tidak ada anggota aktif; endpoint activate sudah mendukung state tersebut bila data dibuat di luar alur normal.
- Sudah di-commit, di-push, dan merged ke `development` melalui PR #5 (`ef1c975`).

## 2026-12-02 — Members selesai (slice core)

- Schema anggota ditambahkan ke `prisma/schema.prisma`: enum `gender`, `member_status`, `contact_type`, `transfer_direction`; model `MemberCategory`, `Member`, `MemberContact`, `MemberStatusHistory`, `ChurchTransfer`, dan `DeathConfirmation` minimum.
- Migration manual `20261202090000_add_members` dibuat dan diterapkan ke Neon:
  - sequence global `member_number_seq`;
  - constraint format nomor anggota, NIK, tanggal, alamat, RT/RW, kode pos;
  - partial unique index untuk satu kontak utama per tipe;
  - trigger append-only untuk riwayat status, transfer, dan konfirmasi kematian;
  - trigger integritas status `DECEASED`/`TRANSFERRED`;
  - kategori awal `BAPTIS`, `SIDI`, `BELUM_SIDI`.
- Seed diperbarui: `memberCategorySeedData` di `prisma/seed/data.ts` dan upsert kategori di `prisma/seed/index.ts`. Seed dijalankan ulang: 12 role, 94 permission, 3 kategori.
- Modul `src/modules/members` dibuat:
  - normalisasi nama/telepon, masking NIK, perhitungan usia, format tanggal;
  - validasi Zod untuk create/update/duplicate-check/status/transfer/kategori/list/export;
  - service daftar, detail, create, update, duplicate detection, perubahan status, transfer, riwayat status, reveal NIK, kategori, dan export CSV/XLSX;
  - serializer daftar/detail/kategori/riwayat/transfer.
- Modul `src/modules/administration/death-confirmations.ts` dibuat sebagai batas domain minimum untuk membuat `death_confirmations` dalam transaksi perubahan status `DECEASED`.
- Route API dibuat:
  - `GET/POST /api/v1/members`;
  - `GET/PATCH /api/v1/members/[id]`;
  - `POST /api/v1/members/duplicate-check`;
  - `POST /api/v1/members/[id]/status`;
  - `GET /api/v1/members/[id]/status-history`;
  - `GET/POST /api/v1/members/[id]/transfers`;
  - `POST /api/v1/members/[id]/nik/reveal`;
  - `GET /api/v1/members/export`;
  - `GET/POST /api/v1/members/categories`;
  - `PATCH /api/v1/members/categories/[id]`.
- Audit diperluas: action anggota/kategori/transfer/kematian dan metadata aman (`nikPresent`, `nikIncluded`, `duplicateAcknowledged`, `direction`, `churchName`). NIK tetap tidak pernah masuk metadata; perubahan NIK disimpan sebagai field sensitif ter-hash.
- Rate limit diterapkan: 300/menit untuk baca, 60/menit untuk mutasi, 10/jam untuk export.
- Unit test baru untuk normalisasi anggota dan schema anggota. `npm test` lolos: 10 file, 36 test.
- Verifikasi:
  - `npm run lint`, `npm run typecheck`, `npm run build` lolos; seluruh route anggota terdeteksi;
  - smoke test API dengan akun sementara `admin_gereja`: create `MBR-000001`, list/detail dengan NIK tersamar, duplicate-check `MEDIUM`, create duplikat 409, konfirmasi tanpa alasan 422, NIK duplikat 409, update stale 409, update valid, status INACTIVE/ACTIVE, transfer OUT/IN, riwayat status, reveal NIK, export CSV/XLSX (dengan/tanpa NIK), kategori create/update, dan kode kategori immutable;
  - smoke test status `DECEASED` berhasil membuat `death_confirmations`, mengubah status, dan mencatat riwayat; perubahan berikutnya ditolak `MBR_STATUS_TERMINAL`;
  - smoke test trigger DB: update riwayat, transfer, dan konfirmasi kematian ditolak; status `TRANSFERRED` tanpa catatan transfer ditolak;
  - data smoke, akun sementara, audit smoke, dan kategori uji sudah dibersihkan; sequence anggota direset ke 1 untuk database pengembangan.
- Batas slice / belum dikerjakan:
  - endpoint foto (`POST/DELETE /members/:id/photo`) dan integrasi Cloudinary belum ada;
  - export PDF belum didukung (hanya CSV/XLSX); response export berupa file langsung, belum signed URL 15 menit;
  - integrasi domain `families` belum ada: `family`/`familyAddress` selalu `null`, filter `hasFamily=true` mengembalikan kosong, penutupan keluarga saat pindah/meninggal belum dilakukan;
  - notifikasi kematian dan modul `administration` lengkap belum ada;
  - `death_confirmations` sudah dibuat minimum, tetapi koreksi/administrasi terkait belum diimplementasikan.
- Sudah di-commit, di-push, dan merged ke `development` melalui PR #4 (`946c41f`).

## 2026-12-02 — Audit log selesai (slice)

- Schema audit ditambahkan ke `prisma/schema.prisma`: `AuditLog`, `AuditLogChange`, `AuditLogAccess`; id memakai default database `gen_random_uuid()`.
- Migration manual `20261202000000_add_audit_log` dibuat dan diterapkan ke Neon:
  - `audit_logs` dipartisi bulanan (`audit_logs_YYYY_MM`) + partisi default;
  - fungsi `ensure_audit_log_partitions(months_ahead)` membuat bulan berjalan + 2 bulan ke depan;
  - index per partisi, FK komposit `audit_log_changes`, constraint append-only;
  - trigger `reject_audit_mutation()` pada ketiga tabel.
- Modul `src/modules/audit-log` dibuat:
  - allowlist action, tipe input, sanitizer metadata/perubahan, hash filter;
  - `recordAudit`, `recordAuditBestEffort`, `listAuditLogs`, `getAuditLog`, `listAuditAccesses`, `exportAuditLogs`;
  - export CSV/XLSX memakai `exceljs`, maksimal 10.000 baris, formula injection dicegah, akses + event export ditulis setelah file berhasil dibuat.
- Route read-only dibuat: `GET /api/v1/audit-logs`, `/audit-logs/[id]`, `/audit-logs/accesses`, `/audit-logs/export`; method lain mengembalikan 405 `METHOD_NOT_ALLOWED`.
- Integrasi event:
  - auth: login sukses/gagal, logout, permintaan reset, reset selesai, ganti password;
  - access: undangan akun, perubahan role, perubahan permission, pembuatan/penghapusan role.
- Unit test audit ditambahkan untuk allowlist action dan sanitasi (sensitive value, nilai panjang, metadata allowlist, hash filter, masking identifier).
- Verifikasi:
  - `npm test` lolos: 8 file, 26 test;
  - `npm run lint`, `npm run typecheck`, `npm run build` lolos;
  - smoke test DB: insert masuk partisi `audit_logs_2026_12`, perubahan tersimpan, trigger menolak UPDATE/DELETE;
  - smoke test API: daftar/detail/akses 200, 403 tanpa permission, 405 untuk POST, 422 rentang > 1 tahun, 422 format export salah, CSV/XLSX valid, akses `VIEW`/`EXPORT` dan `AUDIT_LOG_EXPORTED` tercatat;
  - data smoke dibersihkan dari database setelah pengujian.
- Dependensi baru: `exceljs@4.4.0`. `npm audit` mencatat 6 advisory (1 critical `cross-spawn` dari toolchain, 3 high `effect`/Prisma, 2 moderate termasuk `uuid` dari `exceljs`); belum di-`--force` karena akan menurunkan versi paket.
- Batas slice / belum dikerjakan:
  - outbox/retry queue untuk event non-transaksional belum dibuat (auth masih best-effort + log monitoring);
  - event domain members/keuangan/konten/dokumen/backup belum diintegrasikan karena modulnya belum ada;
  - `LOGIN_HISTORY_VIEWED` belum ditambahkan;
  - `SCOPE_CHANGED` belum ada endpoint scope.
- Sudah di-commit, di-push, dan merged ke `development` melalui PR #3 (`516b35e`).

## 2026-12-01 — Audit log dimulai

- Branch `feature/backend-audit-log` sudah dibuat dari `development` setelah merge auth/access (`c6e1899`).
- Cakupan: tabel audit append-only + partisi bulanan, service penulisan/validasi/sanitasi, query daftar/detail/akses/export, route `/api/v1/audit-logs`, dan integrasi event auth/access.
- Belum ada perubahan yang di-commit.

## 2026-12-01 — Auth & access selesai (slice)

- Unit test baru: `username-base`, password Argon2id, schema auth, dan masking IP. Total `npm test` = 6 file, 18 test, semuanya lolos.
- Smoke test API end-to-end dengan akun sementara `admin_gereja`:
  - login 200, cookie session + CSRF terpasang;
  - `GET /auth/me` 200 dan role/permission terbaca;
  - `GET /users` dengan session 200, tanpa session 401;
  - logout dengan CSRF 204, lalu `/auth/me` kembali 401.
- Perbaikan hasil review:
  - respons login/aktivasi tidak lagi memuat `csrfToken`; token CSRF dibaca dari cookie non-HttpOnly;
  - pengecekan status `PENDING_ACTIVATION`/`INACTIVE` hanya mengembalikan 403 setelah password terverifikasi;
  - respons `POST /users` memakai objek role (`id`, `code`, `name`) sesuai spesifikasi;
  - cookie session memakai `Max-Age=8 jam`; idle timeout 30 menit tetap ditegakkan server;
  - rate limit ditambahkan untuk aktivasi (10/jam/IP) dan ganti password (20/jam/user), selain login, forgot/reset password;
  - `Cache-Control: no-store`, validasi IP header, timeout Upstash/Resend, dan sanitasi `x-request-id`.
- Verifikasi akhir: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` semuanya lolos.
- Catatan: `AGENTS.md` berubah otomatis karena `next dev` menulis blok `agentFeedback`; tidak diedit manual.
- Batas slice / belum dikerjakan:
  - audit log domain dan event `LOGIN_HISTORY_VIEWED` belum ada;
  - rate limit belum diterapkan seragam ke semua endpoint users/roles/sessions;
  - Auth.js belum dipakai; perlu ADR bila keputusan session store sendiri dipertahankan;
  - Playwright smoke test belum dijalankan.
- Belum di-commit dan belum di-push; menunggu konfirmasi.

## 2026-12-01 — Auth & access: core dan route API

- Modul `src/modules/auth`: password Argon2id, session cookie + SHA-256, token aktivasi/reset, CSRF, rate limit Upstash, validasi Zod, service login/logout/aktivasi/reset/ganti password.
- Modul `src/modules/access`: daftar/buat/ubah akun, aktivasi/nonaktivasi, kirim ulang undangan, riwayat login, assign role, CRUD role kustom, daftar permission.
- Endpoint `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/roles/*`, `/api/v1/permissions` dibuat.
- `ApiError` diperluas untuk kode domain auth/access dan header rate limit.
- `npm run typecheck` lolos; `npm run lint` lolos tanpa error (satu warning unused sudah diperbaiki); `npm run build` lolos dan seluruh route terdeteksi.
- Belum diuji end-to-end dengan akun nyata dan belum ada unit test baru untuk auth/access.
- Belum di-commit.

## 2026-12-01 — Auth & access dimulai

- Branch `feature/backend-auth-access` dibuat dari `development` yang sudah menerima merge foundation (`1958d4d`).
- Cakupan slice: login/logout, session, aktivasi, reset/ganti password, manajemen akun, role/permission, rate limit, CSRF, dan permission check runtime.
- Catatan keputusan: Auth.js v5 Credentials + session database tidak didukung langsung oleh adapter bawaan. Implementasi memakai session store sendiri dengan cookie token acak, hash SHA-256 di database, dan Argon2id; ini mengikuti kontrak `auth/data.md`. Perlu ADR sebelum production bila tetap tidak memakai Auth.js.
- Belum ada perubahan yang di-commit; semua pekerjaan dicatat di file ini.

## 2026-12-01 — Backend foundation selesai (slice awal)

- Seed runner `prisma/seed/index.ts` dibuat; idempoten untuk 12 role dan 94 permission.
- Prisma client singleton `src/lib/prisma.ts` memakai `@prisma/adapter-pg`.
- Helper API `src/lib/api/errors.ts` dan `src/lib/api/responses.ts` dibuat (envelope `data`/`error`, request id, error handling).
- Endpoint `GET /api/v1/health` dan `GET /api/v1/health/db` dibuat.
- Vitest + 2 file test (6 test) dan Playwright config + smoke test health dibuat.
- Migration awal `20261201015514_init_auth_access` dibuat dan diterapkan ke database Neon.
- Seed database dijalankan: 12 role, 94 permission, 211 relasi role-permission.
- Verifikasi:
  - `npm run lint` lolos;
  - `npm run typecheck` lolos;
  - `npm test` lolos (6 test);
  - `npm run build` lolos;
  - smoke test runtime: `/api/v1/health` dan `/api/v1/health/db` mengembalikan `200`.
- Catatan: `npm audit` masih melaporkan 3 high dari dependensi CLI Prisma (`effect`); belum diubah karena `audit fix --force` menurunkan Prisma ke 6.x.
- Batas slice ini: autentikasi/Auth.js, manajemen akun, permission check runtime, audit log, dan notifikasi belum diimplementasikan. Itu masuk slice `feature/backend-auth-access`.
- Backup tetap nonaktif (`BACKUP_ENABLED=false`); tidak ada route/job backup.
- Pekerjaan slice ini sudah di-commit pada branch `feature/backend-foundation`; working tree bersih.

## 2026-12-01 — Status cek dan data seed

- `progress.md` dipindah ke `dev/progress.md` agar seluruh catatan pengerjaan berada di `dev/`.
- `prisma/seed/data.ts` dibuat dari `roles.md` dan `permission-matrix.md`: 12 role, 94 permission.
- `prisma/schema.prisma` lolos `npx prisma validate`.
- `npm run lint` lolos.
- `npm run typecheck` sempat gagal karena `.next/types` masih menunjuk `app/` lama; sudah diperbaiki dengan `next typegen`. Script `typecheck` sekarang menjalankan `next typegen && tsc --noEmit`.
- Belum selesai: seed runner, Prisma client singleton, API response helpers, health endpoint, test runner config, migrasi awal, dan seed database.

## 2026-12-01 — Fondasi backend dimulai

- Branch `feature/backend-foundation` sudah tersedia dan digunakan.
- Dependensi ditambahkan lewat npm:
  - runtime: `@prisma/client@7`, `@prisma/adapter-pg`, `pg`, `zod`, `@node-rs/argon2`;
  - dev: `prisma@7`, `tsx`, `vitest`, `@playwright/test`, `dotenv`, `@types/pg`.
- Struktur scaffold dipindah dari `app/` ke `src/app/`; alias `@/*` diubah ke `./src/*`.
- `prisma/schema.prisma` dibuat untuk fondasi auth/access:
  - `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `user_role_histories`, `sessions`, `login_histories`, `account_tokens`, `user_scopes`;
  - enum `user_status`, `role_change_action`, `login_result`, `account_token_type`, `scope_type`.
- `prisma7.config.ts` dibuat; migration memakai `DIRECT_URL` jika tersedia.
- `src/generated/` ditambahkan ke `.gitignore`; Prisma client berhasil di-generate.
- Script npm ditambahkan: `typecheck`, `test`, `test:e2e`, `db:generate`, `db:migrate`, `db:seed`, `db:studio`; `build` menjalankan `prisma generate` dulu.
- `src/lib/env.ts` dibuat dengan validasi Zod; `BACKUP_ENABLED=false` tidak memblokir variabel arsip backup yang masih placeholder.
- Backup tetap dinonaktifkan; tidak ada modul/route backup yang dibuat.

Status saat ini: pekerjaan belum di-commit. Migrasi database belum dijalankan.
