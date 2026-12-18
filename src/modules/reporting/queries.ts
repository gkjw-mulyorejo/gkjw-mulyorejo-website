import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { dateOnlyToUtc, formatDateOnly } from "@/modules/members/normalize";
import {
  REPORT_COLUMNS,
  type ReportColumn,
} from "./catalog";
import {
  MAX_EXPORT_ROWS,
  type ReportType,
} from "./constants";
import { getReportScope, type ReportActor } from "./scope";
import {
  periodDateRange,
  wibDateOnly,
  wibEndOfDay,
  wibStartOfDay,
} from "./utils";

export type ReportRow = Record<string, unknown>;

export type ExecuteReportOptions = {
  take?: number;
  skipFetch?: boolean;
};

export type ReportDataResult = {
  columns: ReportColumn[];
  rows: ReportRow[];
  totalCount: number;
};

function columnsFor(
  reportType: ReportType,
  includeContact: boolean,
): ReportColumn[] {
  const columns = [...REPORT_COLUMNS[reportType]];

  if (reportType === "MEMBERS" && includeContact) {
    columns.push(
      { key: "address", label: "Alamat", type: "text" },
      { key: "phone", label: "Telepon", type: "text" },
    );
  }

  return columns;
}

function filterString(
  filters: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = filters[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function joinAddress(input: {
  addressStreet: string | null;
  addressRt: string | null;
  addressRw: string | null;
  addressVillage: string | null;
  addressDistrict: string | null;
  addressCity: string | null;
  addressProvince: string | null;
  addressPostalCode: string | null;
}): string {
  const parts: string[] = [];

  if (input.addressStreet) {
    parts.push(input.addressStreet);
  }

  if (input.addressRt || input.addressRw) {
    parts.push(
      `RT ${input.addressRt ?? "-"}/RW ${input.addressRw ?? "-"}`,
    );
  }

  for (const value of [
    input.addressVillage,
    input.addressDistrict,
    input.addressCity,
    input.addressProvince,
    input.addressPostalCode,
  ]) {
    if (value) {
      parts.push(value);
    }
  }

  return parts.join(", ");
}

function emptyResult(
  reportType: ReportType,
  includeContact: boolean,
): ReportDataResult {
  return {
    columns: columnsFor(reportType, includeContact),
    rows: [],
    totalCount: 0,
  };
}

async function executeMembers(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const includeContact = filters.includeContact === true;
  const columns = columnsFor("MEMBERS", includeContact);

  if (!scope.all && scope.commissionIds.length === 0) {
    return emptyResult("MEMBERS", includeContact);
  }

  const status = (filterString(filters, "status") ?? "ACTIVE") as
    | "ACTIVE"
    | "INACTIVE"
    | "TRANSFERRED"
    | "DECEASED";
  const categoryId = filterString(filters, "categoryId");
  const joinedFrom = filterString(filters, "joinedFrom");
  const joinedTo = filterString(filters, "joinedTo");
  const where: Prisma.MemberWhereInput = {
    status,
    ...(categoryId ? { categoryId } : {}),
    ...(joinedFrom || joinedTo
      ? {
          createdAt: {
            ...(joinedFrom ? { gte: wibStartOfDay(joinedFrom) } : {}),
            ...(joinedTo ? { lte: wibEndOfDay(joinedTo) } : {}),
          },
        }
      : {}),
    ...(scope.all
      ? {}
      : {
          ministryMemberships: {
            some: {
              ministryId: { in: scope.commissionIds },
              leftAt: null,
            },
          },
        }),
  };

  const totalCount = await prisma.member.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const members = await prisma.member.findMany({
    where,
    orderBy: [{ fullName: "asc" }, { id: "asc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      id: true,
      memberNumber: true,
      fullName: true,
      status: true,
      birthDate: true,
      createdAt: true,
      addressStreet: true,
      addressRt: true,
      addressRw: true,
      addressVillage: true,
      addressDistrict: true,
      addressCity: true,
      addressProvince: true,
      addressPostalCode: true,
      category: { select: { name: true } },
      familyMemberships: {
        where: { leftAt: null },
        select: { family: { select: { name: true } } },
      },
      ministryMemberships: {
        where: { leftAt: null },
        select: { ministry: { select: { name: true } } },
      },
    },
  });

  const contactMap = new Map<string, { phone: string }>();

  if (includeContact && members.length > 0) {
    const contacts = await prisma.memberContact.findMany({
      where: { memberId: { in: members.map((member) => member.id) } },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      select: { memberId: true, type: true, value: true },
    });

    for (const contact of contacts) {
      if (contact.type !== "PHONE" && contact.type !== "WHATSAPP") {
        continue;
      }

      const current = contactMap.get(contact.memberId);
      if (!current) {
        contactMap.set(contact.memberId, { phone: contact.value });
      }
    }
  }

  const rows = members.map((member) => ({
    memberNumber: member.memberNumber,
    fullName: member.fullName,
    category: member.category.name,
    status: member.status,
    birthDate: member.birthDate ? formatDateOnly(member.birthDate) : null,
    joinedAt: wibDateOnly(member.createdAt),
    familyName: member.familyMemberships[0]?.family.name ?? "",
    commission: [
      ...new Set(
        member.ministryMemberships.map((item) => item.ministry.name),
      ),
    ].join(", "),
    ...(includeContact
      ? {
          address: joinAddress(member),
          phone: contactMap.get(member.id)?.phone ?? "",
        }
      : {}),
  }));

  return { columns, rows, totalCount };
}

async function executeFamilies(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("FAMILIES", false);

  if (!scope.all && scope.commissionIds.length === 0) {
    return emptyResult("FAMILIES", false);
  }

  const status = filterString(filters, "status") as
    | "ACTIVE"
    | "INACTIVE"
    | undefined;
  const categoryId = filterString(filters, "categoryId");
  const createdFrom = filterString(filters, "createdFrom");
  const createdTo = filterString(filters, "createdTo");
  const headMember: Prisma.MemberWhereInput = {
    ...(categoryId ? { categoryId } : {}),
    ...(scope.all
      ? {}
      : {
          ministryMemberships: {
            some: {
              ministryId: { in: scope.commissionIds },
              leftAt: null,
            },
          },
        }),
  };
  const where: Prisma.FamilyWhereInput = {
    ...(status ? { status } : {}),
    ...(createdFrom || createdTo
      ? {
          createdAt: {
            ...(createdFrom ? { gte: wibStartOfDay(createdFrom) } : {}),
            ...(createdTo ? { lte: wibEndOfDay(createdTo) } : {}),
          },
        }
      : {}),
    ...(Object.keys(headMember).length > 0 ? { headMember } : {}),
  };

  const totalCount = await prisma.family.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const families = await prisma.family.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      familyNumber: true,
      name: true,
      status: true,
      addressStreet: true,
      addressRt: true,
      addressRw: true,
      addressVillage: true,
      addressDistrict: true,
      addressCity: true,
      addressProvince: true,
      addressPostalCode: true,
      phone: true,
      createdAt: true,
      headMember: { select: { fullName: true } },
      _count: { select: { members: { where: { leftAt: null } } } },
    },
  });

  const rows = families.map((family) => ({
    familyNumber: family.familyNumber,
    name: family.name,
    headName: family.headMember.fullName,
    status: family.status,
    memberCount: family._count.members,
    address: joinAddress(family),
    phone: family.phone ?? "",
    createdAt: wibDateOnly(family.createdAt),
  }));

  return { columns, rows, totalCount };
}

async function executeMinistries(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("MINISTRIES", false);
  const ministryId = filterString(filters, "ministryId");
  const periodId = filterString(filters, "periodId");
  const status = filterString(filters, "status");

  if (ministryId) {
    const ministry = await prisma.ministry.findUnique({
      where: { id: ministryId },
      select: { id: true },
    });

    if (!ministry) {
      throw new ApiError(
        422,
        "REPORT_FILTER_INVALID",
        "Filter laporan tidak valid.",
      );
    }

    if (!scope.all && !scope.commissionIds.includes(ministryId)) {
      throw new ApiError(
        403,
        "REPORT_ACCESS_DENIED",
        "Anda tidak memiliki akses ke laporan ini.",
      );
    }
  }

  if (periodId) {
    const period = await prisma.ministryPeriod.findUnique({
      where: { id: periodId },
      select: { id: true },
    });

    if (!period) {
      throw new ApiError(
        422,
        "REPORT_FILTER_INVALID",
        "Filter laporan tidak valid.",
      );
    }
  }

  if (!scope.all && scope.commissionIds.length === 0) {
    return emptyResult("MINISTRIES", false);
  }

  const where: Prisma.MinistryMembershipWhereInput = {
    ...(ministryId ? { ministryId } : {}),
    ...(periodId ? { periodId } : {}),
    ...(status === "ACTIVE"
      ? { leftAt: null }
      : status === "INACTIVE"
        ? { leftAt: { not: null } }
        : {}),
    ...(scope.all
      ? {}
      : { ministryId: { in: scope.commissionIds } }),
  };

  const totalCount = await prisma.ministryMembership.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const memberships = await prisma.ministryMembership.findMany({
    where,
    orderBy: [{ joinedAt: "desc" }, { id: "asc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      joinedAt: true,
      leftAt: true,
      ministry: {
        select: {
          name: true,
          category: { select: { name: true } },
        },
      },
      period: { select: { name: true } },
      member: { select: { memberNumber: true, fullName: true } },
      assignments: {
        where: { isActive: true },
        select: { position: { select: { name: true } } },
      },
    },
  });

  const rows = memberships.map((membership) => ({
    ministry: membership.ministry.name,
    category: membership.ministry.category.name,
    memberNumber: membership.member.memberNumber,
    memberName: membership.member.fullName,
    position: [
      ...new Set(
        membership.assignments.map((assignment) => assignment.position.name),
      ),
    ].join(", "),
    period: membership.period.name,
    joinedAt: formatDateOnly(membership.joinedAt),
    leftAt: membership.leftAt ? formatDateOnly(membership.leftAt) : null,
    status: membership.leftAt ? "INACTIVE" : "ACTIVE",
  }));

  return { columns, rows, totalCount };
}

async function executeWorship(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("WORSHIP_ATTENDANCE", false);

  if (!scope.all) {
    return emptyResult("WORSHIP_ATTENDANCE", false);
  }

  const dateFrom = filterString(filters, "dateFrom") as string;
  const dateTo = filterString(filters, "dateTo") as string;
  const categoryId = filterString(filters, "categoryId");
  const status = filterString(filters, "status");
  const where: Prisma.WorshipScheduleWhereInput = {
    serviceDate: {
      gte: dateOnlyToUtc(dateFrom),
      lte: dateOnlyToUtc(dateTo),
    },
    ...(categoryId ? { categoryId } : {}),
    ...(status ? { status: status as never } : {}),
  };

  const totalCount = await prisma.worshipSchedule.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const schedules = await prisma.worshipSchedule.findMany({
    where,
    orderBy: [{ serviceDate: "desc" }, { startTime: "desc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      serviceDate: true,
      theme: true,
      status: true,
      category: { select: { name: true } },
      attendanceSummary: {
        select: { memberCount: true, guestCount: true, totalCount: true },
      },
    },
  });

  const rows = schedules.map((schedule) => ({
    serviceDate: formatDateOnly(schedule.serviceDate),
    category: schedule.category.name,
    theme: schedule.theme,
    status: schedule.status,
    memberCount: schedule.attendanceSummary?.memberCount ?? 0,
    guestCount: schedule.attendanceSummary?.guestCount ?? 0,
    totalCount: schedule.attendanceSummary?.totalCount ?? 0,
  }));

  return { columns, rows, totalCount };
}

async function executeEvents(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("EVENTS", false);

  if (!scope.all) {
    return emptyResult("EVENTS", false);
  }

  const dateFrom = filterString(filters, "dateFrom") as string;
  const dateTo = filterString(filters, "dateTo") as string;
  const category = filterString(filters, "category");
  const status = filterString(filters, "status");
  const where: Prisma.EventWhereInput = {
    firstScheduleDate: { lte: dateOnlyToUtc(dateTo) },
    lastScheduleDate: { gte: dateOnlyToUtc(dateFrom) },
    ...(category ? { category: category as never } : {}),
    ...(status ? { status: status as never } : {}),
  };

  const totalCount = await prisma.event.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const events = await prisma.event.findMany({
    where,
    orderBy: [{ firstScheduleDate: "desc" }, { id: "asc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      title: true,
      category: true,
      status: true,
      firstScheduleDate: true,
      lastScheduleDate: true,
      _count: { select: { schedules: true, participants: true } },
    },
  });

  const rows = events.map((event) => ({
    title: event.title,
    category: event.category,
    status: event.status,
    firstScheduleDate: event.firstScheduleDate
      ? formatDateOnly(event.firstScheduleDate)
      : null,
    lastScheduleDate: event.lastScheduleDate
      ? formatDateOnly(event.lastScheduleDate)
      : null,
    scheduleCount: event._count.schedules,
    participantCount: event._count.participants,
  }));

  return { columns, rows, totalCount };
}

async function executeAdministration(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("ADMINISTRATION", false);

  if (!scope.all) {
    return emptyResult("ADMINISTRATION", false);
  }

  const dateFrom = filterString(filters, "dateFrom") as string;
  const dateTo = filterString(filters, "dateTo") as string;
  const typeId = filterString(filters, "typeId");
  const status = filterString(filters, "status");
  const where: Prisma.AdministrationWhereInput = {
    eventDate: {
      gte: dateOnlyToUtc(dateFrom),
      lte: dateOnlyToUtc(dateTo),
    },
    ...(typeId ? { typeId } : {}),
    ...(status ? { status: status as never } : {}),
  };

  const totalCount = await prisma.administration.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const records = await prisma.administration.findMany({
    where,
    orderBy: [{ eventDate: "desc" }, { id: "asc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      administrationNumber: true,
      subjectName: true,
      eventDate: true,
      recordedDate: true,
      status: true,
      type: { select: { name: true } },
    },
  });

  const rows = records.map((record) => ({
    administrationNumber: record.administrationNumber ?? "",
    type: record.type.name,
    subjectName: record.subjectName,
    eventDate: formatDateOnly(record.eventDate),
    recordedDate: formatDateOnly(record.recordedDate),
    status: record.status,
  }));

  return { columns, rows, totalCount };
}

async function executeFinanceSummary(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("FINANCE_SUMMARY", false);

  if (!scope.all && scope.commissionIds.length === 0) {
    return emptyResult("FINANCE_SUMMARY", false);
  }

  const periodFrom = filterString(filters, "periodFrom") as string;
  const periodTo = filterString(filters, "periodTo") as string;
  const range = periodDateRange(periodFrom, periodTo);
  const accountId = filterString(filters, "accountId");
  const categoryId = filterString(filters, "categoryId");

  if (categoryId) {
    const category = await prisma.transactionCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });

    if (!category) {
      throw new ApiError(
        422,
        "REPORT_FILTER_INVALID",
        "Filter laporan tidak valid.",
      );
    }
  }

  let accounts: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    coaAccountId: string;
  }>;

  if (accountId) {
    const account = await prisma.financialAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        coaAccountId: true,
        ministryId: true,
      },
    });

    if (!account) {
      throw new ApiError(
        422,
        "REPORT_FILTER_INVALID",
        "Filter laporan tidak valid.",
      );
    }

    if (
      !scope.all &&
      (!account.ministryId ||
        !scope.commissionIds.includes(account.ministryId))
    ) {
      throw new ApiError(
        403,
        "REPORT_ACCESS_DENIED",
        "Anda tidak memiliki akses ke laporan ini.",
      );
    }

    accounts = [account];
  } else {
    accounts = await prisma.financialAccount.findMany({
      where: {
        isActive: true,
        ...(scope.all
          ? {}
          : { ministryId: { in: scope.commissionIds } }),
      },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        coaAccountId: true,
      },
    });
  }

  const totalCount = accounts.length;

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const from = dateOnlyToUtc(range.from);
  const to = dateOnlyToUtc(range.to);
  const coaIds = accounts.map((account) => account.coaAccountId);
  const accountIds = accounts.map((account) => account.id);

  const [openingRows, closingRows, transactionRows] =
    accounts.length === 0
      ? [[], [], []]
      : await Promise.all([
          prisma.journalLine.groupBy({
            by: ["coaAccountId"],
            where: {
              coaAccountId: { in: coaIds },
              journal: { journalDate: { lt: from } },
            },
            _sum: { debit: true, credit: true },
          }),
          prisma.journalLine.groupBy({
            by: ["coaAccountId"],
            where: {
              coaAccountId: { in: coaIds },
              journal: { journalDate: { lte: to } },
            },
            _sum: { debit: true, credit: true },
          }),
          prisma.financialTransaction.groupBy({
            by: ["accountId", "type", "kind"],
            where: {
              accountId: { in: accountIds },
              status: "POSTED",
              deletedAt: null,
              transactionDate: { gte: from, lte: to },
              ...(categoryId ? { categoryId } : {}),
              type: { in: ["INCOME", "EXPENSE"] },
            },
            _sum: { amount: true },
          }),
        ]);

  const balanceMap = (
    rows: Array<{
      coaAccountId: string;
      _sum: { debit: bigint | null; credit: bigint | null };
    }>,
  ) =>
    new Map(
      rows.map((row) => [
        row.coaAccountId,
        Number((row._sum.debit ?? BigInt(0)) - (row._sum.credit ?? BigInt(0))),
      ]),
    );
  const openingMap = balanceMap(openingRows);
  const closingMap = balanceMap(closingRows);
  const incomeMap = new Map<string, number>();
  const expenseMap = new Map<string, number>();

  for (const row of transactionRows) {
    const signed =
      (row.kind === "REVERSAL" ? -1 : 1) *
      Number(row._sum.amount ?? BigInt(0));
    const target = row.type === "INCOME" ? incomeMap : expenseMap;
    target.set(row.accountId, (target.get(row.accountId) ?? 0) + signed);
  }

  const rows = accounts.map((account) => ({
    accountCode: account.code,
    accountName: account.name,
    accountType: account.type,
    openingBalance: openingMap.get(account.coaAccountId) ?? 0,
    income: incomeMap.get(account.id) ?? 0,
    expense: expenseMap.get(account.id) ?? 0,
    closingBalance: closingMap.get(account.coaAccountId) ?? 0,
  }));

  return {
    columns,
    rows: options.take !== undefined ? rows.slice(0, options.take) : rows,
    totalCount,
  };
}

async function executeFinanceTransactions(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("FINANCE_TRANSACTIONS", false);

  if (!scope.all && scope.commissionIds.length === 0) {
    return emptyResult("FINANCE_TRANSACTIONS", false);
  }

  const dateFrom = filterString(filters, "dateFrom") as string;
  const dateTo = filterString(filters, "dateTo") as string;
  const accountId = filterString(filters, "accountId");
  const categoryId = filterString(filters, "categoryId");
  const type = filterString(filters, "type");
  const where: Prisma.FinancialTransactionWhereInput = {
    status: "POSTED",
    deletedAt: null,
    transactionDate: {
      gte: dateOnlyToUtc(dateFrom),
      lte: dateOnlyToUtc(dateTo),
    },
    ...(accountId ? { accountId } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(type ? { type } : {}),
    ...(scope.all
      ? {}
      : { account: { ministryId: { in: scope.commissionIds } } }),
  };

  const totalCount = await prisma.financialTransaction.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const transactions = await prisma.financialTransaction.findMany({
    where,
    orderBy: [
      { transactionDate: "desc" },
      { transactionNumber: "desc" },
    ],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      transactionDate: true,
      transactionNumber: true,
      description: true,
      type: true,
      kind: true,
      amount: true,
      account: { select: { name: true } },
      category: { select: { name: true } },
    },
  });

  const rows = transactions.map((transaction) => {
    const amount = Number(transaction.amount);
    const reversal = transaction.kind === "REVERSAL";
    const debit =
      transaction.type === "INCOME"
        ? reversal
          ? 0
          : amount
        : reversal
          ? amount
          : 0;
    const credit =
      transaction.type === "INCOME"
        ? reversal
          ? amount
          : 0
        : reversal
          ? 0
          : amount;

    return {
      transactionDate: formatDateOnly(transaction.transactionDate),
      transactionNumber: transaction.transactionNumber,
      account: transaction.account.name,
      category: transaction.category.name,
      description: transaction.description,
      type: transaction.type,
      debit,
      credit,
    };
  });

  return { columns, rows, totalCount };
}

async function executeFinanceTransfers(
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions,
): Promise<ReportDataResult> {
  const scope = getReportScope(actor);
  const columns = columnsFor("FINANCE_TRANSFERS", false);

  if (!scope.all && scope.commissionIds.length === 0) {
    return emptyResult("FINANCE_TRANSFERS", false);
  }

  const dateFrom = filterString(filters, "dateFrom") as string;
  const dateTo = filterString(filters, "dateTo") as string;
  const fromAccountId = filterString(filters, "fromAccountId");
  const toAccountId = filterString(filters, "toAccountId");
  const where: Prisma.TransferWhereInput = {
    status: "POSTED",
    transferDate: {
      gte: dateOnlyToUtc(dateFrom),
      lte: dateOnlyToUtc(dateTo),
    },
    ...(fromAccountId ? { fromAccountId } : {}),
    ...(toAccountId ? { toAccountId } : {}),
    ...(scope.all
      ? {}
      : {
          fromAccount: { ministryId: { in: scope.commissionIds } },
          toAccount: { ministryId: { in: scope.commissionIds } },
        }),
  };

  const totalCount = await prisma.transfer.count({ where });

  if (options.skipFetch) {
    return { columns, rows: [], totalCount };
  }

  const transfers = await prisma.transfer.findMany({
    where,
    orderBy: [{ transferDate: "desc" }, { transferNumber: "desc" }],
    ...(options.take !== undefined ? { take: options.take } : {}),
    select: {
      transferDate: true,
      transferNumber: true,
      amount: true,
      description: true,
      fromAccount: { select: { name: true } },
      toAccount: { select: { name: true } },
    },
  });

  const rows = transfers.map((transfer) => ({
    transferDate: formatDateOnly(transfer.transferDate),
    transferNumber: transfer.transferNumber,
    fromAccount: transfer.fromAccount.name,
    toAccount: transfer.toAccount.name,
    amount: Number(transfer.amount),
    description: transfer.description,
  }));

  return { columns, rows, totalCount };
}

export async function executeReport(
  reportType: ReportType,
  filters: Record<string, unknown>,
  actor: ReportActor,
  options: ExecuteReportOptions = {},
): Promise<ReportDataResult> {
  const normalizedOptions: ExecuteReportOptions = {
    ...options,
    ...(options.take !== undefined
      ? { take: Math.min(options.take, MAX_EXPORT_ROWS + 1) }
      : {}),
  };

  switch (reportType) {
    case "MEMBERS":
      return executeMembers(filters, actor, normalizedOptions);
    case "FAMILIES":
      return executeFamilies(filters, actor, normalizedOptions);
    case "MINISTRIES":
      return executeMinistries(filters, actor, normalizedOptions);
    case "WORSHIP_ATTENDANCE":
      return executeWorship(filters, actor, normalizedOptions);
    case "EVENTS":
      return executeEvents(filters, actor, normalizedOptions);
    case "ADMINISTRATION":
      return executeAdministration(filters, actor, normalizedOptions);
    case "FINANCE_SUMMARY":
      return executeFinanceSummary(filters, actor, normalizedOptions);
    case "FINANCE_TRANSACTIONS":
      return executeFinanceTransactions(filters, actor, normalizedOptions);
    case "FINANCE_TRANSFERS":
      return executeFinanceTransfers(filters, actor, normalizedOptions);
  }
}
