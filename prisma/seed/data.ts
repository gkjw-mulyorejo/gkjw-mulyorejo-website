// Data kanonik dari dev/spec/03-roles-permissions/roles.md dan permission-matrix.md.
// Jangan mengubah kode tanpa memperbarui dokumen sumber.

export const roleSeedData = [
  {
    code: "super_admin",
    name: "Super Admin",
    description: "Pengelolaan teknis, konfigurasi sistem, audit, dan backup.",
    isSystem: true,
  },
  {
    code: "admin_gereja",
    name: "Admin Gereja",
    description: "Pengelolaan operasional CMS dan akun pengguna.",
    isSystem: false,
  },
  {
    code: "pendeta",
    name: "Pendeta",
    description: "Pelayanan, jadwal ibadah, dan persetujuan administrasi gerejawi.",
    isSystem: false,
  },
  {
    code: "ketua_majelis",
    name: "Ketua Majelis",
    description: "Pengawasan organisasi dan persetujuan kebijakan.",
    isSystem: false,
  },
  {
    code: "wakil_ketua_majelis",
    name: "Wakil Ketua Majelis",
    description: "Pendamping pengawasan majelis.",
    isSystem: false,
  },
  {
    code: "anggota_majelis",
    name: "Anggota Majelis",
    description: "Aktivitas organisasi dan pelayanan.",
    isSystem: false,
  },
  {
    code: "sekretaris",
    name: "Sekretaris",
    description: "Data anggota, keluarga, administrasi, dan dokumen.",
    isSystem: false,
  },
  {
    code: "bendahara_umum",
    name: "Bendahara Umum",
    description: "Konsolidasi keuangan, verifikasi, dan posting.",
    isSystem: false,
  },
  {
    code: "bendahara_komisi",
    name: "Bendahara Komisi",
    description: "Kas dan transaksi satu komisi.",
    isSystem: false,
  },
  {
    code: "diaken",
    name: "Diaken",
    description: "Pelayanan diakonia.",
    isSystem: false,
  },
  {
    code: "pelayan_duka",
    name: "Pelayan Duka",
    description: "Konfirmasi peristiwa kematian.",
    isSystem: false,
  },
  {
    code: "pengelola_konten",
    name: "Pengelola Konten",
    description: "Konten website publik.",
    isSystem: false,
  },
] as const;

export const faqCategorySeedData = [
  { name: "Umum", slug: "umum", sortOrder: 0 },
  { name: "Ibadah", slug: "ibadah", sortOrder: 10 },
  { name: "Keanggotaan", slug: "keanggotaan", sortOrder: 20 },
  { name: "Pelayanan", slug: "pelayanan", sortOrder: 30 },
] as const;

export const memberCategorySeedData = [
  {
    code: "BAPTIS",
    name: "Baptis",
    description: "Anggota yang telah dibaptis.",
    sortOrder: 10,
  },
  {
    code: "SIDI",
    name: "Sidi",
    description: "Anggota yang telah sidi.",
    sortOrder: 20,
  },
  {
    code: "BELUM_SIDI",
    name: "Belum Sidi",
    description: "Anggota yang belum sidi.",
    sortOrder: 30,
  },
] as const;

export const administrationTypeSeedData = [
  {
    code: "BAPTIS",
    name: "Baptis",
    description: "Administrasi baptis dewasa dan anak.",
    requiresNumber: true,
    sortOrder: 10,
  },
  {
    code: "SIDI",
    name: "Sidi",
    description: "Administrasi sidi anggota jemaat.",
    requiresNumber: true,
    sortOrder: 20,
  },
  {
    code: "PERNIKAHAN",
    name: "Pernikahan",
    description: "Administrasi pernikahan gerejawi.",
    requiresNumber: true,
    sortOrder: 30,
  },
  {
    code: "KEMATIAN",
    name: "Kematian",
    description: "Administrasi dan pencatatan kematian anggota.",
    requiresNumber: true,
    sortOrder: 40,
  },
  {
    code: "PINDAH_MASUK",
    name: "Pindah Masuk",
    description: "Administrasi penerimaan anggota pindahan.",
    requiresNumber: true,
    sortOrder: 50,
  },
  {
    code: "PINDAH_KELUAR",
    name: "Pindah Keluar",
    description: "Administrasi pengeluaran anggota pindah.",
    requiresNumber: true,
    sortOrder: 60,
  },
  {
    code: "SURAT_KETERANGAN",
    name: "Surat Keterangan",
    description: "Surat keterangan umum jemaat.",
    requiresNumber: true,
    sortOrder: 70,
  },
] as const;

export const documentNumberRuleSeedData = [
  {
    category: "ADMINISTRASI",
    code: "ADM",
    format: "{seq:3}/ADM/{roman_month}/{year}",
    resetPeriod: "YEAR",
  },
  {
    category: "KEUANGAN",
    code: "KEU",
    format: "{seq:3}/KEU/{roman_month}/{year}",
    resetPeriod: "YEAR",
  },
  {
    category: "HUKUM",
    code: "HUK",
    format: "{seq:3}/HUK/{roman_month}/{year}",
    resetPeriod: "YEAR",
  },
  {
    category: "NOTULEN",
    code: "NOT",
    format: "{seq:3}/NOT/{roman_month}/{year}",
    resetPeriod: "YEAR",
  },
  {
    category: "KEBIJAKAN",
    code: "KEB",
    format: "{seq:3}/KEB/{roman_month}/{year}",
    resetPeriod: "YEAR",
  },
  {
    category: "LAINNYA",
    code: "UMM",
    format: "{seq:3}/UMM/{roman_month}/{year}",
    resetPeriod: "YEAR",
  },
] as const;

export const ministryCategorySeedData = [
  {
    code: "ANAK",
    name: "Anak",
    description: "Pelayanan anak dan sekolah minggu.",
    sortOrder: 10,
  },
  {
    code: "PEMUDA",
    name: "Pemuda",
    description: "Pelayanan pemuda dan remaja.",
    sortOrder: 20,
  },
  {
    code: "DEWASA",
    name: "Dewasa",
    description: "Pelayanan anggota dewasa.",
    sortOrder: 30,
  },
  {
    code: "MUSIK",
    name: "Musik",
    description: "Pelayanan musik dan pujian.",
    sortOrder: 40,
  },
  {
    code: "DIAKONIA",
    name: "Diakonia",
    description: "Pelayanan diakonia dan kasih.",
    sortOrder: 50,
  },
  {
    code: "UMUM",
    name: "Umum",
    description: "Pelayanan komisi umum.",
    sortOrder: 60,
  },
] as const;

export const worshipCategorySeedData = [
  {
    code: "IBADAH_MINGGU",
    name: "Ibadah Minggu",
    description: "Ibadah umum hari Minggu.",
    defaultDay: 7,
    defaultTime: "07:00",
    sortOrder: 10,
  },
  {
    code: "IBADAH_PEMUDA",
    name: "Ibadah Pemuda",
    description: "Ibadah pemuda dan remaja.",
    defaultDay: 6,
    defaultTime: "17:00",
    sortOrder: 20,
  },
  {
    code: "IBADAH_ANAK",
    name: "Ibadah Anak",
    description: "Ibadah anak dan sekolah minggu.",
    defaultDay: 7,
    defaultTime: "09:00",
    sortOrder: 30,
  },
  {
    code: "IBADAH_KELUARGA",
    name: "Ibadah Keluarga",
    description: "Ibadah keluarga jemaat.",
    defaultDay: 5,
    defaultTime: "18:00",
    sortOrder: 40,
  },
  {
    code: "IBADAH_KAUM_BAPAK",
    name: "Ibadah Kaum Bapak",
    description: "Ibadah kaum bapak.",
    defaultDay: 6,
    defaultTime: "05:00",
    sortOrder: 50,
  },
  {
    code: "IBADAH_KAUM_PEREMPUAN",
    name: "Ibadah Kaum Perempuan",
    description: "Ibadah kaum perempuan.",
    defaultDay: 4,
    defaultTime: "17:00",
    sortOrder: 60,
  },
] as const;

export const organizationPositionSeedData = [
  {
    code: "KETUA_MAJELIS",
    name: "Ketua Majelis",
    description: "Pimpinan majelis jemaat.",
    level: "MAJELIS",
    maxHolders: 1,
    isPublic: true,
    sortOrder: 10,
  },
  {
    code: "WAKIL_KETUA_MAJELIS",
    name: "Wakil Ketua Majelis",
    description: "Pendamping ketua majelis.",
    level: "MAJELIS",
    maxHolders: 1,
    isPublic: true,
    sortOrder: 20,
  },
  {
    code: "SEKRETARIS",
    name: "Sekretaris",
    description: "Pengelola administrasi dan catatan jemaat.",
    level: "MAJELIS",
    maxHolders: 1,
    isPublic: true,
    sortOrder: 30,
  },
  {
    code: "BENDAHARA",
    name: "Bendahara",
    description: "Pengelola keuangan jemaat.",
    level: "MAJELIS",
    maxHolders: 1,
    isPublic: true,
    sortOrder: 40,
  },
  {
    code: "ANGGOTA_MAJELIS",
    name: "Anggota Majelis",
    description: "Anggota majelis jemaat.",
    level: "MAJELIS",
    maxHolders: 10,
    isPublic: true,
    sortOrder: 50,
  },
  {
    code: "PENDETA_JEMAAT",
    name: "Pendeta Jemaat",
    description: "Pendeta yang melayani jemaat.",
    level: "PELAYANAN",
    maxHolders: 1,
    isPublic: true,
    sortOrder: 60,
  },
] as const;

export const permissionSeedData = [
  {
    code: "users.read",
    description: "Melihat daftar dan detail akun CMS",
    roles: ["admin_gereja"],
  },
  {
    code: "users.create",
    description: "Membuat akun dan mengirim invitation",
    roles: ["admin_gereja"],
  },
  {
    code: "users.update",
    description: "Mengubah data akun (nama, email)",
    roles: ["admin_gereja"],
  },
  {
    code: "users.activate",
    description: "Mengaktifkan akun",
    roles: ["admin_gereja"],
  },
  {
    code: "users.deactivate",
    description: "Menonaktifkan akun",
    roles: ["admin_gereja"],
  },
  {
    code: "users.role.assign",
    description: "Memberi dan mencabut role",
    roles: ["admin_gereja"],
  },
  {
    code: "users.login_history.read",
    description: "Melihat riwayat login pengguna",
    roles: ["admin_gereja"],
  },
  {
    code: "roles.read",
    description: "Melihat daftar role dan permission-nya",
    roles: ["admin_gereja"],
  },
  {
    code: "roles.manage",
    description: "Membuat, mengubah, menghapus role selain `super_admin`",
    roles: [],
  },
  {
    code: "members.read",
    description: "Melihat daftar dan detail anggota",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris", "diaken", "pelayan_duka"],
  },
  {
    code: "members.create",
    description: "Menambah anggota",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "members.update",
    description: "Mengubah data anggota",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "members.status.change",
    description: "Mengubah status selain `DECEASED`",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "members.status.deceased.confirm",
    description: "Mengonfirmasi status `DECEASED`",
    roles: ["admin_gereja", "sekretaris", "pelayan_duka"],
  },
  {
    code: "members.export",
    description: "Export data anggota",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "members.nik.read",
    description: "Melihat NIK lengkap",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "members.photo.upload",
    description: "Upload dan ganti foto anggota",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "families.read",
    description: "Melihat daftar dan detail keluarga",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris", "diaken", "pelayan_duka"],
  },
  {
    code: "families.create",
    description: "Membuat keluarga",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "families.update",
    description: "Mengubah data keluarga",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "families.member.assign",
    description: "Menambahkan anggota ke keluarga",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "families.member.remove",
    description: "Mengeluarkan anggota dari keluarga",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "families.export",
    description: "Export data keluarga",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "organization.read",
    description: "Melihat struktur organisasi dan periode",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris"],
  },
  {
    code: "organization.manage",
    description: "Mengelola periode, posisi, assignment",
    roles: ["admin_gereja"],
  },
  {
    code: "organization.publish",
    description: "Menentukan struktur yang tampil di website publik",
    roles: ["admin_gereja"],
  },
  {
    code: "ministries.read",
    description: "Melihat komisi dan keanggotaan",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris", "diaken"],
  },
  {
    code: "ministries.manage",
    description: "Membuat dan mengubah komisi, posisi, periode",
    roles: ["admin_gereja"],
  },
  {
    code: "ministries.member.manage",
    description: "Menambah dan mengeluarkan anggota komisi",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "worship.read",
    description: "Melihat jadwal ibadah",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris", "diaken", "pelayan_duka"],
  },
  {
    code: "worship.manage",
    description: "Membuat dan merevisi jadwal, petugas",
    roles: ["admin_gereja", "pendeta"],
  },
  {
    code: "worship.attendance.record",
    description: "Mencatat rekap kehadiran",
    roles: ["admin_gereja", "pendeta", "sekretaris"],
  },
  {
    code: "worship.publish",
    description: "Menampilkan jadwal di website publik",
    roles: ["admin_gereja", "pendeta"],
  },
  {
    code: "events.read",
    description: "Melihat event",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris", "diaken", "pengelola_konten"],
  },
  {
    code: "events.manage",
    description: "Membuat, mengubah, membatalkan event",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "events.registration.manage",
    description: "Membuka dan menutup pendaftaran, kuota",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "events.participant.manage",
    description: "Mengelola peserta dan statusnya",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "administration.read",
    description: "Melihat catatan administrasi",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "sekretaris", "pelayan_duka"],
  },
  {
    code: "administration.create",
    description: "Mencatat administrasi baru",
    roles: ["admin_gereja", "sekretaris", "pelayan_duka"],
  },
  {
    code: "administration.verify",
    description: "Memeriksa kelengkapan persyaratan",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "administration.approve",
    description: "Menyetujui administrasi",
    roles: ["admin_gereja", "pendeta"],
  },
  {
    code: "administration.issue",
    description: "Menerbitkan dokumen dan nomor",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "administration.type.manage",
    description: "Mengelola jenis administrasi dan persyaratan",
    roles: ["admin_gereja"],
  },
  {
    code: "finance.read",
    description: "Melihat transaksi dan saldo",
    roles: ["admin_gereja", "ketua_majelis", "bendahara_umum", "bendahara_komisi"],
  },
  {
    code: "finance.create",
    description: "Membuat transaksi draft",
    roles: ["bendahara_umum", "bendahara_komisi"],
  },
  {
    code: "finance.verify",
    description: "Verifikasi transaksi",
    roles: ["admin_gereja", "bendahara_umum"],
  },
  {
    code: "finance.approve",
    description: "Approval kedua transaksi besar",
    roles: ["admin_gereja", "ketua_majelis"],
  },
  {
    code: "finance.post",
    description: "Posting transaksi ke jurnal",
    roles: ["bendahara_umum"],
  },
  {
    code: "finance.transfer",
    description: "Transfer antarkas",
    roles: ["bendahara_umum"],
  },
  {
    code: "finance.coa.manage",
    description: "Mengelola akun kas, kategori transaksi, dan Chart of Accounts",
    roles: ["bendahara_umum"],
  },
  {
    code: "finance.import",
    description: "Import transaksi dari spreadsheet",
    roles: ["bendahara_umum", "bendahara_komisi"],
  },
  {
    code: "finance.report.read",
    description: "Laporan keuangan",
    roles: ["admin_gereja", "ketua_majelis", "bendahara_umum", "bendahara_komisi"],
  },
  {
    code: "finance.close",
    description: "Menutup periode",
    roles: ["bendahara_umum"],
  },
  {
    code: "finance.reopen",
    description: "Membuka ulang periode tertutup",
    roles: ["super_admin"],
  },
  {
    code: "content.read",
    description: "Melihat konten",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "content.create",
    description: "Membuat konten",
    roles: ["pengelola_konten"],
  },
  {
    code: "content.update",
    description: "Mengubah konten",
    roles: ["pengelola_konten"],
  },
  {
    code: "content.publish",
    description: "Mempublikasikan dan menjadwalkan konten",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "content.archive",
    description: "Mengarsipkan konten",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "gallery.read",
    description: "Melihat galeri",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "gallery.upload",
    description: "Upload foto galeri",
    roles: ["pengelola_konten"],
  },
  {
    code: "gallery.update",
    description: "Mengubah metadata foto",
    roles: ["pengelola_konten"],
  },
  {
    code: "gallery.delete",
    description: "Menghapus foto galeri",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "faq.read",
    description: "Melihat FAQ",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "faq.manage",
    description: "Membuat dan mengubah FAQ",
    roles: ["pengelola_konten"],
  },
  {
    code: "faq.publish",
    description: "Mempublikasikan FAQ",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "website_config.read",
    description: "Melihat konfigurasi website",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "website_config.manage",
    description: "Mengubah navbar, footer, tema musiman, pengaturan situs",
    roles: ["admin_gereja", "pengelola_konten"],
  },
  {
    code: "documents.read",
    description: "Melihat metadata dokumen di CMS",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "sekretaris", "bendahara_umum"],
  },
  {
    code: "documents.private.read",
    description: "Mengunduh dokumen privat",
    roles: ["admin_gereja", "sekretaris", "bendahara_umum"],
  },
  {
    code: "documents.upload",
    description: "Upload dokumen",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "documents.update",
    description: "Mengubah metadata dan versi dokumen",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "documents.archive",
    description: "Mengarsipkan dan memulihkan dokumen",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "documents.number.manage",
    description: "Mengelola format dan sequence nomor dokumen",
    roles: ["admin_gereja"],
  },
  {
    code: "notifications.read",
    description: "Melihat notifikasi miliknya",
    roles: ["super_admin", "admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "anggota_majelis", "sekretaris", "bendahara_umum", "bendahara_komisi", "diaken", "pelayan_duka", "pengelola_konten"],
  },
  {
    code: "notifications.send",
    description: "Mengirim notifikasi manual",
    roles: ["admin_gereja"],
  },
  {
    code: "notifications.template.manage",
    description: "Mengelola template notifikasi",
    roles: ["admin_gereja"],
  },
  {
    code: "notifications.rules.manage",
    description: "Mengelola rule notifikasi",
    roles: ["admin_gereja"],
  },
  {
    code: "contact.read",
    description: "Melihat pesan kontak",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "contact.reply",
    description: "Membalas pesan kontak",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "contact.spam",
    description: "Menandai pesan sebagai spam",
    roles: ["admin_gereja", "sekretaris"],
  },
  {
    code: "contact.delete",
    description: "Menghapus permanen pesan kontak",
    roles: ["admin_gereja"],
  },
  {
    code: "reporting.read",
    description: "Melihat laporan",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "wakil_ketua_majelis", "sekretaris", "bendahara_umum", "bendahara_komisi", "diaken", "pelayan_duka"],
  },
  {
    code: "reporting.export",
    description: "Export laporan",
    roles: ["admin_gereja", "pendeta", "ketua_majelis", "sekretaris", "bendahara_umum", "bendahara_komisi"],
  },
  {
    code: "reporting.schedule",
    description: "Membuat laporan terjadwal",
    roles: ["admin_gereja", "bendahara_umum"],
  },
  {
    code: "audit_log.read",
    description: "Melihat audit log",
    roles: ["admin_gereja", "ketua_majelis"],
  },
  {
    code: "audit_log.export",
    description: "Export audit log",
    roles: ["admin_gereja"],
  },
  {
    code: "monitoring.read",
    description: "Melihat system error log",
    roles: [],
  },
  {
    code: "monitoring.detail.read",
    description: "Melihat stack trace",
    roles: [],
  },
  {
    code: "backup.read",
    description: "Melihat riwayat backup",
    roles: [],
  },
  {
    code: "backup.create",
    description: "Menjalankan backup manual",
    roles: [],
  },
  {
    code: "backup.download",
    description: "Mengunduh file backup",
    roles: [],
  },
  {
    code: "backup.restore",
    description: "Menjalankan restore",
    roles: [],
  },
  {
    code: "backup.delete",
    description: "Menghapus file backup dengan retention safeguard",
    roles: [],
  },
] as const;

// Chart of Accounts dasar. Kode sistem tidak boleh diubah pengguna.
export const financeCoaSeedData = [
  { code: "1000", name: "Aset", accountType: "ASSET", normalBalance: "DEBIT", parentCode: null, isPostable: false, isSystem: true },
  { code: "1100", name: "Kas dan Setara Kas", accountType: "ASSET", normalBalance: "DEBIT", parentCode: "1000", isPostable: false, isSystem: true },
  { code: "1101", name: "Kas Umum", accountType: "ASSET", normalBalance: "DEBIT", parentCode: "1100", isPostable: true, isSystem: true },
  { code: "1102", name: "Bank Umum", accountType: "ASSET", normalBalance: "DEBIT", parentCode: "1100", isPostable: true, isSystem: true },
  { code: "1103", name: "Kas Komisi", accountType: "ASSET", normalBalance: "DEBIT", parentCode: "1100", isPostable: true, isSystem: true },
  { code: "1200", name: "Piutang", accountType: "ASSET", normalBalance: "DEBIT", parentCode: "1000", isPostable: false, isSystem: true },
  { code: "2000", name: "Liabilitas", accountType: "LIABILITY", normalBalance: "CREDIT", parentCode: null, isPostable: false, isSystem: true },
  { code: "2100", name: "Utang", accountType: "LIABILITY", normalBalance: "CREDIT", parentCode: "2000", isPostable: false, isSystem: true },
  { code: "3000", name: "Ekuitas", accountType: "EQUITY", normalBalance: "CREDIT", parentCode: null, isPostable: false, isSystem: true },
  { code: "3100", name: "Saldo Dana", accountType: "EQUITY", normalBalance: "CREDIT", parentCode: "3000", isPostable: true, isSystem: true },
  { code: "4000", name: "Pendapatan", accountType: "REVENUE", normalBalance: "CREDIT", parentCode: null, isPostable: false, isSystem: true },
  { code: "4100", name: "Persembahan", accountType: "REVENUE", normalBalance: "CREDIT", parentCode: "4000", isPostable: true, isSystem: true },
  { code: "4200", name: "Donasi", accountType: "REVENUE", normalBalance: "CREDIT", parentCode: "4000", isPostable: true, isSystem: true },
  { code: "4300", name: "Pendapatan Lain", accountType: "REVENUE", normalBalance: "CREDIT", parentCode: "4000", isPostable: true, isSystem: true },
  { code: "5000", name: "Beban", accountType: "EXPENSE", normalBalance: "DEBIT", parentCode: null, isPostable: false, isSystem: true },
  { code: "5100", name: "Beban Operasional", accountType: "EXPENSE", normalBalance: "DEBIT", parentCode: "5000", isPostable: true, isSystem: true },
  { code: "5200", name: "Beban Pelayanan", accountType: "EXPENSE", normalBalance: "DEBIT", parentCode: "5000", isPostable: true, isSystem: true },
  { code: "5300", name: "Beban Pembangunan", accountType: "EXPENSE", normalBalance: "DEBIT", parentCode: "5000", isPostable: true, isSystem: true },
  { code: "5400", name: "Beban Lain", accountType: "EXPENSE", normalBalance: "DEBIT", parentCode: "5000", isPostable: true, isSystem: true },
] as const;

export const financeCategorySeedData = [
  { code: "PERSEMBAHAN", name: "Persembahan", type: "INCOME", coaCode: "4100", sortOrder: 10 },
  { code: "DONASI", name: "Donasi", type: "INCOME", coaCode: "4200", sortOrder: 20 },
  { code: "PENDAPATAN_LAIN", name: "Pendapatan Lain", type: "INCOME", coaCode: "4300", sortOrder: 30 },
  { code: "OPERASIONAL", name: "Operasional", type: "EXPENSE", coaCode: "5100", sortOrder: 10 },
  { code: "PELAYANAN", name: "Pelayanan", type: "EXPENSE", coaCode: "5200", sortOrder: 20 },
  { code: "PEMBANGUNAN", name: "Pembangunan", type: "EXPENSE", coaCode: "5300", sortOrder: 30 },
  { code: "BEBAN_LAIN", name: "Beban Lain", type: "EXPENSE", coaCode: "5400", sortOrder: 40 },
] as const;

export const contentCategorySeedData = [
  { name: "Berita", slug: "berita", sortOrder: 0 },
  { name: "Pengumuman", slug: "pengumuman", sortOrder: 10 },
  { name: "Renungan", slug: "renungan", sortOrder: 20 },
  { name: "Halaman", slug: "halaman", sortOrder: 30 },
] as const;

export const contentTagSeedData = [
  { name: "ibadah", slug: "ibadah" },
  { name: "pelayanan", slug: "pelayanan" },
  { name: "komisi", slug: "komisi" },
  { name: "acara", slug: "acara" },
  { name: "renungan", slug: "renungan" },
] as const;

export const websiteSettingsSeedData = {
  churchName: "GKJW Jemaat Mulyorejo",
  tagline: "Bersekutu, Melayani, Bersaksi",
  description: "Website resmi GKJW Jemaat Mulyorejo.",
  address: "Jl. Mulyorejo No. 1, Surabaya",
  phone: "(031) 1234567",
  whatsapp: "6281234567890",
  email: "info@gkjwmulyorejo.or.id",
  footerAbout: "GKJW Jemaat Mulyorejo melayani dan bersekutu bersama seluruh jemaat.",
  footerCopyright: "© {year} GKJW Jemaat Mulyorejo",
  metaTitle: "GKJW Jemaat Mulyorejo",
  metaDescription: "Website resmi GKJW Jemaat Mulyorejo.",
  timezone: "Asia/Jakarta",
} as const;

export const navigationSeedData = [
  { key: "header-beranda", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Beranda", linkType: "INTERNAL", url: "/", target: "SELF", sortOrder: 0 },
  { key: "header-tentang", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Tentang", linkType: "INTERNAL", url: "/tentang", target: "SELF", sortOrder: 1 },
  { key: "header-profil", location: "HEADER", parentKey: "header-tentang", groupLabel: null, groupOrder: 0, label: "Profil", linkType: "INTERNAL", url: "/tentang/profil", target: "SELF", sortOrder: 0 },
  { key: "header-sejarah", location: "HEADER", parentKey: "header-tentang", groupLabel: null, groupOrder: 0, label: "Sejarah", linkType: "INTERNAL", url: "/tentang/sejarah", target: "SELF", sortOrder: 1 },
  { key: "header-visi-misi", location: "HEADER", parentKey: "header-tentang", groupLabel: null, groupOrder: 0, label: "Visi & Misi", linkType: "INTERNAL", url: "/tentang/visi-misi", target: "SELF", sortOrder: 2 },
  { key: "header-ibadah", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Ibadah", linkType: "INTERNAL", url: "/ibadah", target: "SELF", sortOrder: 2 },
  { key: "header-pelayanan", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Pelayanan", linkType: "INTERNAL", url: "/pelayanan", target: "SELF", sortOrder: 3 },
  { key: "header-berita", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Berita", linkType: "INTERNAL", url: "/berita", target: "SELF", sortOrder: 4 },
  { key: "header-galeri", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Galeri", linkType: "INTERNAL", url: "/galeri", target: "SELF", sortOrder: 5 },
  { key: "header-kontak", location: "HEADER", parentKey: null, groupLabel: null, groupOrder: 0, label: "Kontak", linkType: "INTERNAL", url: "/kontak", target: "SELF", sortOrder: 6 },
  { key: "footer-tentang", location: "FOOTER", parentKey: null, groupLabel: "Tentang", groupOrder: 0, label: "Tentang", linkType: "INTERNAL", url: "/tentang", target: "SELF", sortOrder: 0 },
  { key: "footer-profil", location: "FOOTER", parentKey: "footer-tentang", groupLabel: "Tentang", groupOrder: 0, label: "Profil", linkType: "INTERNAL", url: "/tentang/profil", target: "SELF", sortOrder: 0 },
  { key: "footer-sejarah", location: "FOOTER", parentKey: "footer-tentang", groupLabel: "Tentang", groupOrder: 0, label: "Sejarah", linkType: "INTERNAL", url: "/tentang/sejarah", target: "SELF", sortOrder: 1 },
  { key: "footer-pelayanan", location: "FOOTER", parentKey: null, groupLabel: "Pelayanan", groupOrder: 1, label: "Pelayanan", linkType: "INTERNAL", url: "/pelayanan", target: "SELF", sortOrder: 1 },
  { key: "footer-ibadah", location: "FOOTER", parentKey: "footer-pelayanan", groupLabel: "Pelayanan", groupOrder: 1, label: "Ibadah", linkType: "INTERNAL", url: "/ibadah", target: "SELF", sortOrder: 0 },
  { key: "footer-komisi", location: "FOOTER", parentKey: "footer-pelayanan", groupLabel: "Pelayanan", groupOrder: 1, label: "Komisi", linkType: "INTERNAL", url: "/pelayanan/komisi", target: "SELF", sortOrder: 1 },
  { key: "footer-kontak", location: "FOOTER", parentKey: null, groupLabel: "Kontak", groupOrder: 2, label: "Kontak", linkType: "INTERNAL", url: "/kontak", target: "SELF", sortOrder: 2 },
  { key: "footer-kontak-link", location: "FOOTER", parentKey: "footer-kontak", groupLabel: "Kontak", groupOrder: 2, label: "Kontak", linkType: "INTERNAL", url: "/kontak", target: "SELF", sortOrder: 0 },
  { key: "footer-lokasi", location: "FOOTER", parentKey: "footer-kontak", groupLabel: "Kontak", groupOrder: 2, label: "Lokasi", linkType: "INTERNAL", url: "/kontak/lokasi", target: "SELF", sortOrder: 1 },
] as const;
