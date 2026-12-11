# Documents — UI

**Versi:** 0.1 · **Status:** Draft · **Referensi:** `06-arsitektur/design-system.md`

## 1. Daftar layar

| Layar | Route | Permission | FR |
| :--- | :--- | :--- | :--- |
| Daftar dokumen CMS | `/cms/documents` | `documents.read` | FR-DOC-001..006 |
| Tambah dokumen | `/cms/documents/new` | `documents.upload` | FR-DOC-001 |
| Detail dokumen | `/cms/documents/:id` | `documents.read` | FR-DOC-002..004, 006 |
| Format nomor | `/cms/documents/number-rules` | `documents.read` | FR-DOC-005 |
| Dokumen publik | `/dokumen` | publik | FR-DOC-003 |
| Detail publik | `/dokumen/[id]` | publik | FR-DOC-003 |

## 2. Daftar dokumen CMS

Header: \"Dokumen\" + deskripsi + tombol \"Tambah Dokumen\".

Filter: pencarian, kategori, visibilitas, status, tahun, tag, rentang tanggal.

Tabel:

| Kolom | Isi |
| :--- | :--- |
| Nomor | Nomor dokumen; `—` bila belum |
| Judul | Judul + deskripsi kecil (maks 1 baris) |
| Kategori | Badge netral |
| Visibilitas | Badge `Publik` hijau / `Privat` abu |
| Status | `Aktif` / `Diarsipkan` |
| Tanggal | Tanggal dokumen |
| Versi | `v2` |
| Aksi | Unduh, Detail, menu `⋯` (Tambah Versi, Arsipkan) |

State: skeleton 6 baris; empty \"Belum ada dokumen.\" + Tambah; empty filter + Reset; error; 403.

Mobile: kartu nomor/judul, badge, tanggal, aksi.

## 3. Tambah dokumen

Layout dua kolom: tautan Drive (45%) dan form (55%); mobile satu kolom.

### Tautan Google Drive

- Input URL wajib dengan placeholder `https://drive.google.com/file/d/.../view`.
- Hanya tautan berkas, bukan folder atau Google Docs.
- Pilih tipe dokumen: PDF, DOCX, atau XLSX.
- Nama berkas dan ukuran opsional; ukuran hanya untuk tampilan.
- Peringatan: \"Pastikan berkas dapat diakses. Untuk dokumen privat, atur sharing Drive ke Restricted.\"
- Tidak ada pratinjau inline.

### Form metadata

| Field | Kontrol | Catatan |
| :--- | :--- | :--- |
| Judul | Input | 3–150 |
| Deskripsi | Textarea | maks 500 |
| Kategori | Select | mengubah field metadata tambahan |
| Tanggal dokumen | Date picker | tidak masa depan |
| Visibilitas | Radio Publik/Privat | default Privat |
| Tag | Tag input | maks 10 |
| Administrasi | Searchable select | opsional |

Metadata dinamis:

| Kategori | Field |
| :--- | :--- |
| `ADMINISTRASI` | Penerbit (opsional) |
| `KEUANGAN` | Periode `YYYY-MM` |
| `HUKUM` | Tanggal berlaku |
| `NOTULEN` | Tanggal rapat |
| `KEBIJAKAN` | Tanggal berlaku |
| `LAINNYA` | Tidak ada |

Nomor dokumen ditampilkan sebagai \"Dibuat otomatis setelah simpan\" dan preview format kategori.

Tombol \"Simpan Dokumen\" + \"Batal\". Setelah sukses, arahkan ke detail dengan toast \"Dokumen ditambahkan.\"

### Pesan validasi

| Kondisi | Pesan |
| :--- | :--- |
| Ukuran > 20 MB | `Ukuran dokumen maksimal 20 MB.` |
| Tipe salah | `Tipe dokumen tidak didukung.` |
| Bukan tautan berkas Drive | `Gunakan tautan berkas Google Drive, bukan folder atau Google Docs.` |
| Ekstensi nama tidak cocok | `Nama berkas tidak sesuai tipe dokumen.` |
| Judul < 3 | `Judul dokumen wajib diisi (3–150 karakter).` |
| Periode kosong | `Periode wajib diisi (YYYY-MM).` |
| Tanggal berlaku kosong | `Tanggal berlaku wajib diisi.` |
| Tanggal rapat kosong | `Tanggal rapat wajib diisi.` |
| Tag > 10 | `Maksimal 10 tag.` |
| Administrasi tidak ada | `Administrasi tidak ditemukan.` |

## 4. Detail dokumen

Header: nomor, judul, badge kategori/visibilitas/status, tanggal.

Layout dua kolom: metadata dan versi (65%) + panel aksi (35%); mobile satu kolom.

### Metadata

- Field dapat diedit bila `documents.update` dan status `ACTIVE`.
- Kategori dan nomor read-only dengan ikon kunci dan bantuan \"Tidak dapat diubah setelah nomor terbit.\"
- Visibilitas radio; perubahan menampilkan konfirmasi \"Dokumen akan tampil/hilang dari publik. Sesuaikan sharing Google Drive secara manual.\"
- Metadata kategori dinamis.
- Tag.
- Administrasi tertaut (tautan ke detail administrasi).

### Versi

Tabel versi: Versi, Berkas, Ukuran, Catatan, Ditambahkan oleh, Waktu, Aksi.

- Versi current diberi badge \"Aktif\".
- Tombol unduh per versi (izin privat).
- Tombol \"Tambah Versi\" di atas; dialog tautan Drive + tipe + catatan 5–300.
- Versi lama read-only.
- Tidak ada hapus versi.

### Panel aksi

- Unduh current (primary).
- Tambah Versi.
- Arsipkan (dialog alasan 10–300).
- Pulihkan bila arsip.
- Tidak ada tombol hapus.

Arsip: dialog destruktif menjelaskan dokumen hilang dari publik tetapi tautan dan versi tetap disimpan.

## 5. Format nomor

Tabel per kategori: Kategori, Kode, Format, Nomor Berikutnya, Reset, Pratinjau, Aksi.

- Hanya AG (`documents.number.manage`) yang melihat tombol Ubah.
- Form: format (input dengan token yang dapat diklik), reset period, preview langsung.
- Token yang tersedia ditampilkan sebagai chip: `{seq}`, `{seq:3}`, `{code}`, `{year}`, `{month}`, `{roman_month}`.
- Pesan: `Format nomor wajib memuat token urutan.`, `Token nomor tidak dikenal.`, `Nomor dokumen sudah dipakai.`
- Peringatan: \"Perubahan hanya berlaku untuk nomor berikutnya. Nomor lama tidak berubah.\"

## 6. Dokumen publik `/dokumen`

- Header \"Dokumen\" + deskripsi.
- Pencarian, filter kategori, tahun, tag.
- Daftar kartu/baris: nomor, judul, kategori, tanggal, ukuran, tombol Unduh.
- Pagination 12.
- Hanya dokumen `PUBLIC` + `ACTIVE`.
- Badge kategori netral; tidak menampilkan status internal.
- Empty: \"Belum ada dokumen.\"; filter kosong: \"Tidak ada dokumen yang cocok.\" + Reset.
- Tombol unduh mengalihkan ke Google Drive; teks \"PDF · 512 KB\" bila ukuran diisi.
- Peringatan kecil: \"Dokumen diunduh apa adanya. Pastikan sumber tepercaya.\"
- Tidak ada preview inline.

### Detail publik

- Breadcrumb: Dokumen / Judul.
- Judul, nomor, kategori, tanggal, deskripsi, tag.
- Versi current dan ukuran.
- Tombol \"Unduh Dokumen\".
- Metadata dokumen tidak menampilkan informasi internal.
- Dokumen tidak ditemukan/arsip/privat → 404.
- SEO title/description dari judul/deskripsi.

## 7. State dan responsif

| State | Tampilan |
| :--- | :--- |
| Loading CMS | Skeleton tabel |
| Loading publik | Skeleton 3 baris |
| Empty | Pesan + aksi |
| Error | \"Gagal memuat dokumen. Coba lagi.\" |
| Menyimpan | Tombol disabled + spinner |
| Gagal simpan | Pesan; form tetap terisi |
| Tautan Drive tidak dapat diakses | Pesan dari Google Drive setelah redirect |
| 403 privat | Halaman akses ditolak |
| 404 publik | Halaman tidak ditemukan |

Mobile: form satu kolom; tabel menjadi kartu; panel aksi menjadi sticky bottom bar; metadata panjang dapat dilipat.

## 8. Aksesibilitas

- Input tautan memiliki label dan dapat dioperasikan keyboard.
- Status simpan diumumkan `aria-live=\"polite\"`.
- Tabel memiliki caption/heading.
- Badge status selalu berteks.
- Dialog arsip/visibilitas memerangkap fokus; `Esc` membatalkan.
- Tombol unduh memiliki label yang menyebut judul.
- Input tautan memiliki teks bantuan format dan tipe yang didukung.
- Kontras badge dan teks minimal 4,5:1.
- Tidak ada preview otomatis yang dapat mengeksekusi konten.
- Link unduhan publik memakai tombol, bukan ikon tanpa label.

## 9. Permission-driven UI

| Permission | Efek |
| :--- | :--- |
| `documents.read` | Menu Dokumen, daftar, detail, versi |
| `documents.private.read` | Tombol unduh dokumen privat dan versi |
| `documents.upload` | Tambah dokumen dan versi baru |
| `documents.update` | Form metadata, visibilitas |
| `documents.archive` | Arsipkan/pulihkan |
| `documents.number.manage` | Ubah format nomor |

Tanpa `documents.private.read`, tombol unduh privat tampil nonaktif dengan bantuan \"Anda tidak memiliki akses ke dokumen privat.\" Tanpa `documents.update`, form read-only. Tanpa `documents.number.manage`, tab format nomor read-only.
