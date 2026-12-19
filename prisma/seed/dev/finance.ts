import type { DevSeedContext } from "./common";
import { dateOffset, devId, timestampOffset } from "./common";

type FinancialAccountFixture = {
  key: string;
  code: string;
  name: string;
  coaCode: string;
  type: "CASH" | "BANK";
  bankName?: string;
  bankAccountNumber?: string;
  ministryCode?: string;
};

type TransactionFixture = {
  key: string;
  sequence: number;
  type: "INCOME" | "EXPENSE";
  accountKey: string;
  categoryCode: string;
  daysAgo: number;
  amount: number;
  description: string;
  externalReference: string;
};

const ACCOUNT_FIXTURES: FinancialAccountFixture[] = [
  {
    key: "kas-umum",
    code: "KAS-UMUM",
    name: "Kas Umum Jemaat",
    coaCode: "1101",
    type: "CASH",
  },
  {
    key: "bank-umum",
    code: "BANK-UMUM",
    name: "Bank Umum Jemaat",
    coaCode: "1102",
    type: "BANK",
    bankName: "Bank Jatim",
    bankAccountNumber: "0000000000",
  },
  {
    key: "kas-komisi",
    code: "KAS-KOMISI",
    name: "Kas Komisi Musik",
    coaCode: "1103",
    type: "CASH",
    ministryCode: "KOMISI_MUSIK",
  },
];

const TRANSACTION_FIXTURES: TransactionFixture[] = [
  {
    key: "persembahan-minggu-1",
    sequence: 1,
    type: "INCOME",
    accountKey: "kas-umum",
    categoryCode: "PERSEMBAHAN",
    daysAgo: 14,
    amount: 1_250_000,
    description: "Persembahan ibadah minggu pertama",
    externalReference: "DEV-INCOME-001",
  },
  {
    key: "donasi-bakti-sosial",
    sequence: 2,
    type: "INCOME",
    accountKey: "kas-umum",
    categoryCode: "DONASI",
    daysAgo: 10,
    amount: 500_000,
    description: "Donasi kegiatan bakti sosial jemaat",
    externalReference: "DEV-INCOME-002",
  },
  {
    key: "persembahan-minggu-2",
    sequence: 3,
    type: "INCOME",
    accountKey: "bank-umum",
    categoryCode: "PERSEMBAHAN",
    daysAgo: 7,
    amount: 1_575_000,
    description: "Persembahan ibadah minggu kedua",
    externalReference: "DEV-INCOME-003",
  },
  {
    key: "operasional-utilitas",
    sequence: 4,
    type: "EXPENSE",
    accountKey: "bank-umum",
    categoryCode: "OPERASIONAL",
    daysAgo: 5,
    amount: 425_000,
    description: "Pembayaran listrik dan air gereja",
    externalReference: "DEV-EXPENSE-001",
  },
  {
    key: "pelayanan-musik",
    sequence: 5,
    type: "EXPENSE",
    accountKey: "kas-komisi",
    categoryCode: "PELAYANAN",
    daysAgo: 3,
    amount: 200_000,
    description: "Pembelian perlengkapan pelayanan musik",
    externalReference: "DEV-EXPENSE-002",
  },
];

function financeNumber(prefix: "TRX" | "JRN", year: number, sequence: number) {
  return `${prefix}-${year}-${String(sequence).padStart(6, "0")}`;
}

export async function seedFinanceFixtures(
  ctx: DevSeedContext,
): Promise<number> {
  const coaCodes = [
    ...new Set([
      ...ACCOUNT_FIXTURES.map((item) => item.coaCode),
      "4100",
      "4200",
      "5100",
      "5200",
    ]),
  ];
  const coas = await ctx.tx.chartOfAccount.findMany({
    where: { code: { in: coaCodes } },
    select: { id: true, code: true },
  });
  const coaByCode = new Map(coas.map((item) => [item.code, item.id]));
  const categories = await ctx.tx.transactionCategory.findMany({
    where: {
      code: {
        in: [...new Set(TRANSACTION_FIXTURES.map((item) => item.categoryCode))],
      },
    },
    select: { id: true, code: true, coaAccountId: true },
  });
  const categoryByCode = new Map(
    categories.map((item) => [item.code, item]),
  );
  const ministry = await ctx.tx.ministry.findUnique({
    where: { code: "KOMISI_MUSIK" },
    select: { id: true },
  });
  const accountByKey = new Map<
    string,
    { id: string; coaAccountId: string }
  >();
  let created = 0;

  for (const fixture of ACCOUNT_FIXTURES) {
    const id = devId(`finance-account:${fixture.key}`);
    const existing = await ctx.tx.financialAccount.findFirst({
      where: { OR: [{ id }, { code: fixture.code }] },
      select: { id: true, coaAccountId: true },
    });

    if (existing) {
      accountByKey.set(fixture.key, existing);
      continue;
    }

    const coaAccountId = coaByCode.get(fixture.coaCode);
    const ministryId =
      fixture.ministryCode && ministry ? ministry.id : null;

    if (!coaAccountId || (fixture.ministryCode && !ministryId)) {
      throw new Error(
        `Fixture keuangan dilewati: COA ${fixture.coaCode} atau komisi ${fixture.ministryCode ?? "-"} belum tersedia.`,
      );
    }

    await ctx.tx.financialAccount.create({
      data: {
        id,
        code: fixture.code,
        name: fixture.name,
        ministryId,
        coaAccountId,
        type: fixture.type,
        bankName: fixture.bankName ?? null,
        bankAccountNumber: fixture.bankAccountNumber ?? null,
        isActive: true,
        createdBy: ctx.actorId,
      },
    });
    accountByKey.set(fixture.key, { id, coaAccountId });
  }

  const year = ctx.today.getUTCFullYear();

  for (const fixture of TRANSACTION_FIXTURES) {
    const transactionNumber = financeNumber(
      "TRX",
      year,
      fixture.sequence,
    );
    const transactionId = devId(`finance-transaction:${fixture.key}`);
    const existing = await ctx.tx.financialTransaction.findFirst({
      where: { OR: [{ id: transactionId }, { transactionNumber }] },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const account = accountByKey.get(fixture.accountKey);
    const category = categoryByCode.get(fixture.categoryCode);

    if (!account || !category) {
      throw new Error(
        `Fixture keuangan dilewati: akun ${fixture.accountKey} atau kategori ${fixture.categoryCode} belum tersedia.`,
      );
    }

    const journalId = devId(`finance-journal:${fixture.key}`);
    const transactionDate = dateOffset(ctx, -fixture.daysAgo);
    const baseTime = timestampOffset(ctx, -fixture.daysAgo);
    const submittedAt = baseTime;
    const verifiedAt = new Date(baseTime.getTime() + 2 * 3_600_000);
    const approvedAt = new Date(baseTime.getTime() + 3 * 3_600_000);
    const postedAt = new Date(baseTime.getTime() + 4 * 3_600_000);
    const amount = BigInt(fixture.amount);

    await ctx.tx.financialTransaction.create({
      data: {
        id: transactionId,
        transactionNumber,
        type: fixture.type,
        kind: "NORMAL",
        accountId: account.id,
        categoryId: category.id,
        transactionDate,
        amount,
        description: fixture.description,
        externalReference: fixture.externalReference,
        status: "POSTED",
        submittedAt,
        verifiedAt,
        verifiedBy: ctx.actorId,
        approvedAt,
        approvedBy: ctx.actorId,
        postedAt,
        postedBy: ctx.actorId,
        createdBy: ctx.actorId,
      },
    });

    await ctx.tx.transactionApproval.createMany({
      data: [
        {
          id: devId(`finance-approval:${fixture.key}:verify`),
          subjectType: "TRANSACTION",
          transactionId,
          level: "VERIFICATION",
          action: "VERIFIED",
          actorId: ctx.actorId,
          notes: "Verifikasi data contoh pengembangan.",
          createdAt: verifiedAt,
        },
        {
          id: devId(`finance-approval:${fixture.key}:approve`),
          subjectType: "TRANSACTION",
          transactionId,
          level: "APPROVAL",
          action: "APPROVED",
          actorId: ctx.actorId,
          notes: "Persetujuan data contoh pengembangan.",
          createdAt: approvedAt,
        },
      ],
    });

    await ctx.tx.journal.create({
      data: {
        id: journalId,
        journalNumber: financeNumber("JRN", year, fixture.sequence),
        journalDate: transactionDate,
        sourceType: "TRANSACTION",
        sourceId: transactionId,
        description: fixture.description,
        postedBy: ctx.actorId,
        postedAt,
        createdAt: postedAt,
        lines: {
          create: [
            {
              id: devId(`finance-journal-line:${fixture.key}:1`),
              lineNo: 1,
              coaAccountId:
                fixture.type === "INCOME"
                  ? account.coaAccountId
                  : category.coaAccountId,
              debit: amount,
              credit: BigInt(0),
              memo: fixture.description,
            },
            {
              id: devId(`finance-journal-line:${fixture.key}:2`),
              lineNo: 2,
              coaAccountId:
                fixture.type === "INCOME"
                  ? category.coaAccountId
                  : account.coaAccountId,
              debit: BigInt(0),
              credit: amount,
              memo: fixture.description,
            },
          ],
        },
      },
    });
    created += 1;
  }

  await ctx.tx.$queryRaw`
    SELECT setval(
      'financial_transaction_number_seq',
      GREATEST((SELECT last_value FROM financial_transaction_number_seq), ${TRANSACTION_FIXTURES.length}),
      true
    )
  `;
  await ctx.tx.$queryRaw`
    SELECT setval(
      'financial_journal_number_seq',
      GREATEST((SELECT last_value FROM financial_journal_number_seq), ${TRANSACTION_FIXTURES.length}),
      true
    )
  `;

  return created;
}
