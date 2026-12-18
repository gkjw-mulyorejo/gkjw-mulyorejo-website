import type { ReportFormat, ReportType } from "./constants";

export type ReportFilterType = "date" | "period" | "uuid" | "enum" | "boolean" | "text";

export type ReportFilterDefinition = {
  key: string;
  type: ReportFilterType;
  required: boolean;
  options?: readonly string[];
  label?: string;
};

export type ReportColumnType = "text" | "number" | "currency" | "date";

export type ReportColumn = {
  key: string;
  label: string;
  type: ReportColumnType;
};

export type ReportDefinition = {
  code: ReportType;
  name: string;
  description: string;
  permission: string;
  group: "Keanggotaan" | "Pelayanan" | "Keuangan" | "Administrasi";
  formats: readonly ReportFormat[];
  filters: readonly ReportFilterDefinition[];
};

export const REPORT_DEFINITIONS: Record<ReportType, ReportDefinition> = {
  MEMBERS: {
    code: "MEMBERS",
    name: "Daftar Anggota",
    description: "Daftar anggota dengan kategori, status, keluarga, dan komisi.",
    permission: "members.read",
    group: "Keanggotaan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "categoryId", type: "uuid", required: false },
      {
        key: "status",
        type: "enum",
        required: false,
        options: ["ACTIVE", "INACTIVE", "TRANSFERRED", "DECEASED"],
      },
      { key: "joinedFrom", type: "date", required: false },
      { key: "joinedTo", type: "date", required: false },
      { key: "includeContact", type: "boolean", required: false },
    ],
  },
  FAMILIES: {
    code: "FAMILIES",
    name: "Daftar Keluarga",
    description: "Daftar keluarga dengan kepala keluarga, status, dan jumlah anggota.",
    permission: "families.read",
    group: "Keanggotaan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "status", type: "enum", required: false, options: ["ACTIVE", "INACTIVE"] },
      { key: "categoryId", type: "uuid", required: false },
      { key: "createdFrom", type: "date", required: false },
      { key: "createdTo", type: "date", required: false },
    ],
  },
  MINISTRIES: {
    code: "MINISTRIES",
    name: "Keanggotaan Komisi",
    description: "Keanggotaan komisi per periode beserta jabatan aktif.",
    permission: "ministries.read",
    group: "Pelayanan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "ministryId", type: "uuid", required: false },
      { key: "periodId", type: "uuid", required: false },
      { key: "status", type: "enum", required: false, options: ["ACTIVE", "INACTIVE"] },
    ],
  },
  WORSHIP_ATTENDANCE: {
    code: "WORSHIP_ATTENDANCE",
    name: "Rekap Ibadah",
    description: "Rekap kehadiran ibadah per jadwal dalam rentang tanggal.",
    permission: "worship.read",
    group: "Pelayanan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "dateFrom", type: "date", required: false },
      { key: "dateTo", type: "date", required: false },
      { key: "categoryId", type: "uuid", required: false },
      {
        key: "status",
        type: "enum",
        required: false,
        options: ["DRAFT", "PUBLISHED", "COMPLETED", "CANCELLED"],
      },
    ],
  },
  EVENTS: {
    code: "EVENTS",
    name: "Rekap Event",
    description: "Rekap event dan jumlah peserta dalam rentang tanggal.",
    permission: "events.read",
    group: "Pelayanan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "dateFrom", type: "date", required: false },
      { key: "dateTo", type: "date", required: false },
      {
        key: "category",
        type: "enum",
        required: false,
        options: ["IBADAH", "PELAYANAN", "PENDIDIKAN", "SOSIAL", "LAINNYA"],
      },
      {
        key: "status",
        type: "enum",
        required: false,
        options: ["DRAFT", "PUBLISHED", "COMPLETED", "CANCELLED"],
      },
    ],
  },
  ADMINISTRATION: {
    code: "ADMINISTRATION",
    name: "Rekap Administrasi",
    description: "Rekap administrasi gerejawi berdasarkan jenis dan status.",
    permission: "administration.read",
    group: "Administrasi",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "dateFrom", type: "date", required: false },
      { key: "dateTo", type: "date", required: false },
      { key: "typeId", type: "uuid", required: false },
      {
        key: "status",
        type: "enum",
        required: false,
        options: [
          "DRAFT",
          "SUBMITTED",
          "VERIFIED",
          "APPROVED",
          "ISSUED",
          "REJECTED",
          "ARCHIVED",
        ],
      },
    ],
  },
  FINANCE_SUMMARY: {
    code: "FINANCE_SUMMARY",
    name: "Ringkasan Keuangan",
    description: "Pendapatan, beban, dan saldo per akun dari transaksi posted.",
    permission: "finance.read",
    group: "Keuangan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "periodFrom", type: "period", required: true },
      { key: "periodTo", type: "period", required: true },
      { key: "accountId", type: "uuid", required: false },
      { key: "categoryId", type: "uuid", required: false },
    ],
  },
  FINANCE_TRANSACTIONS: {
    code: "FINANCE_TRANSACTIONS",
    name: "Transaksi Keuangan",
    description: "Transaksi keuangan posted dengan debit dan kredit.",
    permission: "finance.read",
    group: "Keuangan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "dateFrom", type: "date", required: false },
      { key: "dateTo", type: "date", required: false },
      { key: "accountId", type: "uuid", required: false },
      { key: "categoryId", type: "uuid", required: false },
      {
        key: "type",
        type: "enum",
        required: false,
        options: ["INCOME", "EXPENSE"],
      },
    ],
  },
  FINANCE_TRANSFERS: {
    code: "FINANCE_TRANSFERS",
    name: "Transfer Keuangan",
    description: "Transfer antar akun posted, terpisah dari pendapatan dan beban.",
    permission: "finance.read",
    group: "Keuangan",
    formats: ["PDF", "XLSX", "CSV"],
    filters: [
      { key: "dateFrom", type: "date", required: false },
      { key: "dateTo", type: "date", required: false },
      { key: "fromAccountId", type: "uuid", required: false },
      { key: "toAccountId", type: "uuid", required: false },
    ],
  },
};

export const REPORT_COLUMNS: Record<ReportType, readonly ReportColumn[]> = {
  MEMBERS: [
    { key: "memberNumber", label: "No. Anggota", type: "text" },
    { key: "fullName", label: "Nama", type: "text" },
    { key: "category", label: "Kategori", type: "text" },
    { key: "status", label: "Status", type: "text" },
    { key: "birthDate", label: "Tanggal Lahir", type: "date" },
    { key: "joinedAt", label: "Bergabung", type: "date" },
    { key: "familyName", label: "Keluarga", type: "text" },
    { key: "commission", label: "Komisi", type: "text" },
  ],
  FAMILIES: [
    { key: "familyNumber", label: "No. Keluarga", type: "text" },
    { key: "name", label: "Nama Keluarga", type: "text" },
    { key: "headName", label: "Kepala Keluarga", type: "text" },
    { key: "status", label: "Status", type: "text" },
    { key: "memberCount", label: "Jumlah Anggota", type: "number" },
    { key: "address", label: "Alamat", type: "text" },
    { key: "phone", label: "Telepon", type: "text" },
    { key: "createdAt", label: "Dibuat", type: "date" },
  ],
  MINISTRIES: [
    { key: "ministry", label: "Komisi", type: "text" },
    { key: "category", label: "Kategori", type: "text" },
    { key: "memberNumber", label: "No. Anggota", type: "text" },
    { key: "memberName", label: "Nama", type: "text" },
    { key: "position", label: "Jabatan", type: "text" },
    { key: "period", label: "Periode", type: "text" },
    { key: "joinedAt", label: "Bergabung", type: "date" },
    { key: "leftAt", label: "Keluar", type: "date" },
    { key: "status", label: "Status", type: "text" },
  ],
  WORSHIP_ATTENDANCE: [
    { key: "serviceDate", label: "Tanggal", type: "date" },
    { key: "category", label: "Kategori", type: "text" },
    { key: "theme", label: "Tema", type: "text" },
    { key: "status", label: "Status", type: "text" },
    { key: "memberCount", label: "Anggota", type: "number" },
    { key: "guestCount", label: "Tamu", type: "number" },
    { key: "totalCount", label: "Total", type: "number" },
  ],
  EVENTS: [
    { key: "title", label: "Judul", type: "text" },
    { key: "category", label: "Kategori", type: "text" },
    { key: "status", label: "Status", type: "text" },
    { key: "firstScheduleDate", label: "Jadwal Pertama", type: "date" },
    { key: "lastScheduleDate", label: "Jadwal Terakhir", type: "date" },
    { key: "scheduleCount", label: "Jumlah Jadwal", type: "number" },
    { key: "participantCount", label: "Jumlah Peserta", type: "number" },
  ],
  ADMINISTRATION: [
    { key: "administrationNumber", label: "Nomor", type: "text" },
    { key: "type", label: "Jenis", type: "text" },
    { key: "subjectName", label: "Nama Subjek", type: "text" },
    { key: "eventDate", label: "Tanggal Acara", type: "date" },
    { key: "recordedDate", label: "Tanggal Dicatat", type: "date" },
    { key: "status", label: "Status", type: "text" },
  ],
  FINANCE_SUMMARY: [
    { key: "accountCode", label: "Kode Akun", type: "text" },
    { key: "accountName", label: "Nama Akun", type: "text" },
    { key: "accountType", label: "Tipe Akun", type: "text" },
    { key: "openingBalance", label: "Saldo Awal", type: "currency" },
    { key: "income", label: "Pendapatan", type: "currency" },
    { key: "expense", label: "Beban", type: "currency" },
    { key: "closingBalance", label: "Saldo Akhir", type: "currency" },
  ],
  FINANCE_TRANSACTIONS: [
    { key: "transactionDate", label: "Tanggal", type: "date" },
    { key: "transactionNumber", label: "Nomor", type: "text" },
    { key: "account", label: "Akun", type: "text" },
    { key: "category", label: "Kategori", type: "text" },
    { key: "description", label: "Deskripsi", type: "text" },
    { key: "type", label: "Jenis", type: "text" },
    { key: "debit", label: "Debit", type: "currency" },
    { key: "credit", label: "Kredit", type: "currency" },
  ],
  FINANCE_TRANSFERS: [
    { key: "transferDate", label: "Tanggal", type: "date" },
    { key: "transferNumber", label: "Nomor", type: "text" },
    { key: "fromAccount", label: "Akun Asal", type: "text" },
    { key: "toAccount", label: "Akun Tujuan", type: "text" },
    { key: "amount", label: "Nominal", type: "currency" },
    { key: "description", label: "Deskripsi", type: "text" },
  ],
};
