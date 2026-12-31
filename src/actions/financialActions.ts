"use server";

import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import {
  createDebtSchema,
  CreateDebtSchema,
  createPaymentSchema,
  CreatePaymentSchema,
  updateFinancialTransactionSchema,
  UpdateFinancialTransactionSchema,
  deleteFinancialTransactionSchema,
  DeleteFinancialTransactionSchema,
  deleteFinancialTransactionsSchema,
  DeleteFinancialTransactionsSchema,
} from "@/lib/schemas/financialSchemas";
import { ActionResult } from "@/types/index";
import { ListOptions } from "@/types/myTypes";
import { revalidatePath } from "next/cache";
import { parseJalaliDate } from "@/lib/dateUtils";
import {
  DebtType,
  PaymentMethod,
  PaymentPurpose,
  TransactionType,
} from "@prisma/client";
import {
  DEBT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_PURPOSE_LABELS,
} from "@/lib/financialLabels";

const FINANCIAL_ROUTE = "/dashboard/manager/financial";

export type FinancialListOptions = ListOptions & {
  transactionType?: string;
  fromDate?: string;
  toDate?: string;
  category?: string;
  purpose?: string;
};

export type FinancialListItem = {
  id: string;
  type: TransactionType; // ⬅️ به جای "DEBT" | "PAYMENT"
  amount: bigint;
  debtType: DebtType | null; // ⬅️ به جای string | null
  paymentMethod: PaymentMethod | null; // ⬅️ به جای string | null
  paymentPurpose: PaymentPurpose | null;
  date: Date;
  description: string | null;
  studentEnrollment: {
    student: { id: string; firstName: string; lastName: string };
    paye: { id: number; title: string } | null;
    klass: { id: string; title: string } | null;
  };
};

// ==========================================
// ۱. دریافت لیست تراکنش‌ها
// ==========================================
export async function getFinancialTransactions(
  page: number,
  pageSize: number,
  options?: FinancialListOptions,
): Promise<{ items: FinancialListItem[]; total: number }> {
  const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
  if (isScopeError(scope)) return { items: [], total: 0 };

  const { schoolId, academicYearId } = scope;

  const {
    sortField = "date",
    sortOrder = "desc",
    searchField,
    searchValue,
    transactionType,
    fromDate,
    toDate,
    category,
    purpose,
  } = options ?? {};

  const skip = (page - 1) * pageSize;

  const where: any = {
    studentEnrollment: {
      schoolId,
      academicYearId,
    },
  };

  const andFilters: any[] = [];

  if (transactionType === "DEBT" || transactionType === "PAYMENT") {
    andFilters.push({ type: transactionType });
  }

  if (category?.trim()) {
    const [categoryKind, categoryValue] = category.trim().split(":");

    if (
      categoryKind === "debt" &&
      Object.values(DebtType).includes(categoryValue as DebtType)
    ) {
      andFilters.push({ type: "DEBT", debtType: categoryValue as DebtType });
    } else if (
      categoryKind === "payment" &&
      Object.values(PaymentMethod).includes(categoryValue as PaymentMethod)
    ) {
      andFilters.push({
        type: "PAYMENT",
        paymentMethod: categoryValue as PaymentMethod,
      });
    }
  }

  if (purpose?.trim()) {
    const purposeValue = purpose.trim() as PaymentPurpose;
    if (Object.values(PaymentPurpose).includes(purposeValue)) {
      if (purposeValue === "OTHER") {
        andFilters.push({
          type: "PAYMENT",
          OR: [
            { paymentPurpose: "OTHER" },
            // رکوردهای قدیمی که فیلد بابت ندارند «سایر» محسوب می‌شوند.
            { paymentPurpose: null },
          ],
        });
      } else {
        andFilters.push({ type: "PAYMENT", paymentPurpose: purposeValue });
      }
    }
  }

  if (andFilters.length > 0) {
    where.AND = andFilters;
  }

  const dateFilter: { gte?: Date; lte?: Date } = {};
  if (fromDate?.trim()) {
    const parsedFrom = parseJalaliDate(fromDate.trim());
    if (parsedFrom) {
      const startOfDay = new Date(parsedFrom);
      startOfDay.setHours(0, 0, 0, 0);
      dateFilter.gte = startOfDay;
    }
  }
  if (toDate?.trim()) {
    const parsedTo = parseJalaliDate(toDate.trim());
    if (parsedTo) {
      const endOfDay = new Date(parsedTo);
      endOfDay.setHours(23, 59, 59, 999);
      dateFilter.lte = endOfDay;
    }
  }
  if (dateFilter.gte || dateFilter.lte) {
    where.date = dateFilter;
  }

  if (searchField && searchValue?.trim()) {
    const val = searchValue.trim();

    switch (searchField) {
      case "studentName":
        where.studentEnrollment.student = {
          OR: [
            { firstName: { contains: val, mode: "insensitive" } },
            { lastName: { contains: val, mode: "insensitive" } },
          ],
        };
        break;
      case "paye":
        // ستون «پایه / کلاس» هر دو مقدار را جستجو می‌کند؛ مثلاً 806 کلاس را پیدا می‌کند.
        where.studentEnrollment.OR = [
          { paye: { title: { contains: val, mode: "insensitive" } } },
          { klass: { title: { contains: val, mode: "insensitive" } } },
        ];
        break;
      case "klass":
        where.studentEnrollment.klass = {
          title: { contains: val, mode: "insensitive" },
        };
        break;
      case "description":
        where.description = { contains: val, mode: "insensitive" };
        break;
      case "date": {
        const jalaliDate = parseJalaliDate(val);
        if (jalaliDate) {
          const startOfDay = new Date(jalaliDate);
          startOfDay.setHours(0, 0, 0, 0);
          const endOfDay = new Date(jalaliDate);
          endOfDay.setHours(23, 59, 59, 999);
          where.date = { gte: startOfDay, lte: endOfDay };
        }
        break;
      }
    }
  }

  let orderBy: any = { date: sortOrder };

  switch (sortField) {
    case "studentName":
      orderBy = { studentEnrollment: { student: { firstName: sortOrder } } };
      break;
    case "amount":
      orderBy = { amount: sortOrder };
      break;
    case "date":
      orderBy = { date: sortOrder };
      break;
    case "description":
      orderBy = { description: sortOrder };
      break;
    case "type":
      orderBy = { type: sortOrder };
      break;
  }

  try {
    const [items, total] = await prisma.$transaction([
      prisma.financialTransaction.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        include: {
          studentEnrollment: {
            include: {
              student: {
                select: { id: true, firstName: true, lastName: true },
              },
              paye: { select: { id: true, title: true } },
              klass: { select: { id: true, title: true } },
            },
          },
        },
      }),
      prisma.financialTransaction.count({ where }),
    ]);

    return { items: items as FinancialListItem[], total };
  } catch (error) {
    console.error("getFinancialTransactions error:", error);
    return { items: [], total: 0 };
  }
}

// ==========================================
// ۲. ایجاد بدهکاری (گروهی)
// ==========================================
export async function createDebtsAction(
  data: CreateDebtSchema,
): Promise<ActionResult<{ created: number; skipped: number }>> {
  try {
    const parsed = createDebtSchema.safeParse(data);
    if (!parsed.success) {
      return {
        status: "error",
        error: parsed.error.issues[0]?.message || "داده‌های ورودی نامعتبر است",
      };
    }

    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const { schoolId, academicYearId, username } = scope;
    const { enrollmentIds, debtType, date, description, amount } = parsed.data;

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return { status: "error", error: "تاریخ نامعتبر است" };
    }

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        id: { in: enrollmentIds },
        schoolId,
        academicYearId,
      },
      select: { id: true },
    });

    if (enrollments.length === 0) {
      return { status: "error", error: "دانش‌آموزی یافت نشد" };
    }

    const result = await prisma.$transaction(async (tx) => {
      let created = 0;

      for (const e of enrollments) {
        await tx.financialTransaction.create({
          data: {
            studentEnrollmentId: e.id,
            type: "DEBT",
            amount: BigInt(amount),
            debtType,
            date: parsedDate,
            description: description || null,
            lastEditedByUsername: username,
          },
        });
        created++;
      }

      return { created, skipped: enrollmentIds.length - created };
    });

    revalidatePath(FINANCIAL_ROUTE);
    return { status: "success", data: result };
  } catch (error) {
    console.error("createDebtsAction error:", error);
    return { status: "error", error: "خطا در ثبت بدهکاری" };
  }
}

// ==========================================
// ۳. ایجاد پرداخت (گروهی)
// ==========================================
export async function createPaymentsAction(
  data: CreatePaymentSchema,
): Promise<ActionResult<{ created: number; skipped: number }>> {
  try {
    const parsed = createPaymentSchema.safeParse(data);
    if (!parsed.success) {
      return {
        status: "error",
        error: parsed.error.issues[0]?.message || "داده‌های ورودی نامعتبر است",
      };
    }

    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const { schoolId, academicYearId, username } = scope;
    const {
      enrollmentIds,
      paymentMethod,
      paymentPurpose,
      date,
      description,
      amount,
    } = parsed.data;

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return { status: "error", error: "تاریخ نامعتبر است" };
    }

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        id: { in: enrollmentIds },
        schoolId,
        academicYearId,
      },
      select: { id: true },
    });

    if (enrollments.length === 0) {
      return { status: "error", error: "دانش‌آموزی یافت نشد" };
    }

    const result = await prisma.$transaction(async (tx) => {
      let created = 0;

      for (const e of enrollments) {
        await tx.financialTransaction.create({
          data: {
            studentEnrollmentId: e.id,
            type: "PAYMENT",
            amount: BigInt(amount),
            paymentMethod,
            paymentPurpose,
            date: parsedDate,
            description: description || null,
            lastEditedByUsername: username,
          },
        });
        created++;
      }

      return { created, skipped: enrollmentIds.length - created };
    });

    revalidatePath(FINANCIAL_ROUTE);
    return { status: "success", data: result };
  } catch (error) {
    console.error("createPaymentsAction error:", error);
    return { status: "error", error: "خطا در ثبت پرداخت" };
  }
}

// ==========================================
// ۴. ویرایش تراکنش
// ==========================================
export async function updateFinancialTransactionAction(
  data: UpdateFinancialTransactionSchema,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = updateFinancialTransactionSchema.safeParse(data);
    if (!parsed.success) {
      return {
        status: "error",
        error: parsed.error.issues[0]?.message || "داده‌های ورودی نامعتبر است",
      };
    }

    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const transaction = await prisma.financialTransaction.findFirst({
      where: {
        id: parsed.data.id,
        studentEnrollment: {
          schoolId: scope.schoolId,
          academicYearId: scope.academicYearId,
        },
      },
    });

    if (!transaction) {
      return { status: "error", error: "تراکنش یافت نشد" };
    }

    const parsedDate = new Date(parsed.data.date);
    if (isNaN(parsedDate.getTime())) {
      return { status: "error", error: "تاریخ نامعتبر است" };
    }

    const updateData: any = {
      amount: BigInt(parsed.data.amount),
      date: parsedDate,
      description: parsed.data.description || null,
      lastEditedByUsername: scope.username,
    };

    if (transaction.type === "DEBT" && parsed.data.debtType) {
      updateData.debtType = parsed.data.debtType;
    }

    if (transaction.type === "PAYMENT" && parsed.data.paymentMethod) {
      updateData.paymentMethod = parsed.data.paymentMethod;
    }

    if (transaction.type === "PAYMENT" && parsed.data.paymentPurpose) {
      updateData.paymentPurpose = parsed.data.paymentPurpose;
    }

    await prisma.financialTransaction.update({
      where: { id: transaction.id },
      data: updateData,
    });

    revalidatePath(FINANCIAL_ROUTE);
    return { status: "success", data: { id: transaction.id } };
  } catch (error) {
    console.error("updateFinancialTransactionAction error:", error);
    return { status: "error", error: "خطا در ویرایش تراکنش" };
  }
}

// ==========================================
// ۵. حذف تراکنش
// ==========================================
export async function deleteFinancialTransactionAction(
  data: DeleteFinancialTransactionSchema,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = deleteFinancialTransactionSchema.safeParse(data);
    if (!parsed.success) {
      return {
        status: "error",
        error: parsed.error.issues[0]?.message || "داده‌های ورودی نامعتبر است",
      };
    }

    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const transaction = await prisma.financialTransaction.findFirst({
      where: {
        id: parsed.data.id,
        studentEnrollment: {
          schoolId: scope.schoolId,
          academicYearId: scope.academicYearId,
        },
      },
      select: { id: true },
    });

    if (!transaction) {
      return { status: "error", error: "تراکنش یافت نشد" };
    }

    await prisma.financialTransaction.delete({ where: { id: transaction.id } });

    revalidatePath(FINANCIAL_ROUTE);
    return { status: "success", data: { id: transaction.id } };
  } catch (error) {
    console.error("deleteFinancialTransactionAction error:", error);
    return { status: "error", error: "خطا در حذف تراکنش" };
  }
}

// ==========================================
// ۵-۲. حذف گروهی تراکنش‌ها (فقط موارد انتخاب‌شده در صفحه جاری)
// ==========================================
export async function deleteFinancialTransactionsAction(
  data: DeleteFinancialTransactionsSchema,
): Promise<ActionResult<{ deleted: number }>> {
  try {
    const parsed = deleteFinancialTransactionsSchema.safeParse(data);
    if (!parsed.success) {
      return {
        status: "error",
        error: parsed.error.issues[0]?.message || "داده‌های ورودی نامعتبر است",
      };
    }

    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const uniqueIds = Array.from(new Set(parsed.data.ids));

    const transactions = await prisma.financialTransaction.findMany({
      where: {
        id: { in: uniqueIds },
        studentEnrollment: {
          schoolId: scope.schoolId,
          academicYearId: scope.academicYearId,
        },
      },
      select: { id: true },
    });

    if (transactions.length === 0) {
      return { status: "error", error: "تراکنشی برای حذف یافت نشد" };
    }

    const idsToDelete = transactions.map((t) => t.id);
    const result = await prisma.financialTransaction.deleteMany({
      where: {
        id: { in: idsToDelete },
        studentEnrollment: {
          schoolId: scope.schoolId,
          academicYearId: scope.academicYearId,
        },
      },
    });

    revalidatePath(FINANCIAL_ROUTE);
    return { status: "success", data: { deleted: result.count } };
  } catch (error) {
    console.error("deleteFinancialTransactionsAction error:", error);
    return { status: "error", error: "خطا در حذف گروهی تراکنش‌ها" };
  }
}

// ==========================================
// ۶. دریافت لیست دانش‌آموزان برای انتخاب
// ==========================================
export async function getStudentsForFinancial(filters: {
  payeId?: number;
  klassId?: string;
}): Promise<ActionResult<any[]>> {
  try {
    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const rows = await prisma.studentEnrollment.findMany({
      where: {
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
        ...(filters.payeId ? { payeId: filters.payeId } : {}),
        ...(filters.klassId ? { klassId: filters.klassId } : {}),
      },
      include: {
        student: { select: { firstName: true, lastName: true } },
        paye: { select: { title: true } },
        klass: { select: { title: true } },
      },
      orderBy: { student: { firstName: "asc" } },
    });

    return {
      status: "success",
      data: rows.map((r) => ({
        enrollmentId: r.id,
        fullName: `${r.student.firstName} ${r.student.lastName}`,
        klassTitle: r.klass?.title || "",
        payeTitle: r.paye?.title || "",
      })),
    };
  } catch (error) {
    console.error(error);
    return { status: "error", error: "خطا در دریافت دانش‌آموزان" };
  }
}

// ==========================================
// ۷. دریافت گزینه‌های فیلتر (پایه و کلاس)
// ==========================================
export async function getFinancialFilterOptions(): Promise<{
  status: "success" | "error";
  payes?: { id: number; title: string }[];
  klasses?: { id: string; title: string; payeId: number }[];
}> {
  try {
    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) return { status: "error" };

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
      select: {
        paye: { select: { id: true, title: true } },
        klass: { select: { id: true, title: true, payeId: true } },
      },
    });

    const payeMap = new Map<number, { id: number; title: string }>();
    const klassMap = new Map<
      string,
      { id: string; title: string; payeId: number }
    >();

    for (const e of enrollments) {
      if (e.paye) payeMap.set(e.paye.id, e.paye);
      if (e.klass) klassMap.set(e.klass.id, e.klass);
    }

    return {
      status: "success",
      payes: [...payeMap.values()].sort((a, b) => a.id - b.id),
      klasses: [...klassMap.values()].sort((a, b) =>
        a.title.localeCompare(b.title, "fa"),
      ),
    };
  } catch (error) {
    console.error(error);
    return { status: "error" };
  }
}
// ==========================================
// ۸. دریافت وضعیت مالی یک دانش‌آموز
// ==========================================
export type StudentFinancialSummary = {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    nationalCode: string;
  };
  enrollmentId: string;
  transactions: Array<{
    id: string;
    type: "DEBT" | "PAYMENT";
    amount: number;
    debtType: string | null;
    paymentMethod: string | null;
    paymentPurpose: string | null;
    date: Date;
    description: string | null;
  }>;
  totalDebt: number;
  totalPayment: number;
  balance: number; // مثبت = بدهکار، منفی = بستانکار
};

export async function getStudentFinancialSummary(
  enrollmentId: string,
): Promise<ActionResult<StudentFinancialSummary>> {
  try {
    const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
    if (isScopeError(scope)) {
      return { status: "error", error: scope.error };
    }

    const enrollment = await prisma.studentEnrollment.findFirst({
      where: {
        id: enrollmentId,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            nationalCode: true,
          },
        },
        financialTransactions: {
          orderBy: { date: "desc" },
        },
      },
    });

    if (!enrollment) {
      return { status: "error", error: "دانش‌آموز یافت نشد" };
    }

    const transactions = enrollment.financialTransactions.map((t) => ({
      id: t.id,
      type: t.type as "DEBT" | "PAYMENT",
      amount: Number(t.amount),
      debtType: t.debtType,
      paymentMethod: t.paymentMethod,
      paymentPurpose: t.paymentPurpose,
      date: t.date,
      description: t.description,
    }));

    const totalDebt = transactions
      .filter((t) => t.type === "DEBT")
      .reduce((sum, t) => sum + t.amount, 0);

    const totalPayment = transactions
      .filter((t) => t.type === "PAYMENT")
      .reduce((sum, t) => sum + t.amount, 0);

    const balance = totalDebt - totalPayment;

    return {
      status: "success",
      data: {
        student: enrollment.student,
        enrollmentId: enrollment.id,
        transactions,
        totalDebt,
        totalPayment,
        balance,
      },
    };
  } catch (error) {
    console.error("getStudentFinancialSummary error:", error);
    return { status: "error", error: "خطا در دریافت وضعیت مالی" };
  }
}

export type FinanceRow = {
  nationalCode: string;
  fullName: string;
  payeTitle: string;
  klassTitle: string;
  type: "DEBTOR" | "CREDITOR";
  amount: number;
  description: string;
};

export type FinanceRowExport = {
  nationalCode: string;
  fullName: string;
  payeTitle: string;
  klassTitle: string;
  type: "DEBTOR" | "CREDITOR"; // DEBT → DEBTOR، PAYMENT → CREDITOR
  amount: number;
  description: string;
  date: string; // شمسی
  debtType: string | null;
  paymentMethod: string | null;
  paymentPurpose: string | null;
};

export async function getFinanceData(params: {
  academicYearId?: number;
  payeId?: number;
  klassId?: string;
}): Promise<
  | {
      status: "success";
      data: FinanceRowExport[];
      meta: { schoolTitle: string; academicYearTitle: string };
    }
  | { status: "error"; error: string }
> {
  const scope = await getScope(PERMISSIONS.MANAGE_FINANCIAL);
  if (isScopeError(scope)) return { status: "error", error: scope.error };

  const { schoolId, academicYearId } = scope;

  try {
    const targetYearId = params.academicYearId ?? academicYearId;

    // ⬇⬇ کوئری روی FinancialTransaction (مدل واقعی)
    const transactions = await prisma.financialTransaction.findMany({
      where: {
        studentEnrollment: {
          schoolId,
          academicYearId: targetYearId,
          ...(params.klassId ? { klassId: params.klassId } : {}),
          ...(params.payeId ? { payeId: params.payeId } : {}),
        },
      },
      include: {
        studentEnrollment: {
          include: {
            student: {
              select: {
                nationalCode: true,
                firstName: true,
                lastName: true,
              },
            },
            paye: { select: { title: true } },
            klass: { select: { title: true } },
          },
        },
      },
      orderBy: { date: "desc" },
    });

    const [school, academicYear] = await Promise.all([
      prisma.school.findUnique({
        where: { id: schoolId },
        select: { title: true },
      }),
      prisma.academicYear.findUnique({
        where: { id: targetYearId },
        select: { title: true },
      }),
    ]);

    return {
      status: "success",
      data: transactions.map((t) => ({
        nationalCode: t.studentEnrollment.student.nationalCode,
        fullName: `${t.studentEnrollment.student.firstName} ${t.studentEnrollment.student.lastName}`,
        payeTitle: t.studentEnrollment.paye.title,
        klassTitle: t.studentEnrollment.klass.title,
        type: t.type === "DEBT" ? "DEBTOR" : "CREDITOR",
        amount: Number(t.amount), // BigInt → number
        description: t.description ?? "-",
        date: t.date.toLocaleDateString("fa-IR"),
        debtType: t.debtType
          ? (DEBT_TYPE_LABELS[t.debtType] ?? t.debtType)
          : null,
        paymentMethod: t.paymentMethod
          ? (PAYMENT_METHOD_LABELS[t.paymentMethod] ?? t.paymentMethod)
          : null,
        paymentPurpose:
          t.type === "PAYMENT"
            ? (PAYMENT_PURPOSE_LABELS[t.paymentPurpose || "OTHER"] ?? "سایر")
            : null,
      })),
      meta: {
        schoolTitle: school?.title ?? "-",
        academicYearTitle: academicYear?.title ?? "-",
      },
    };
  } catch (err) {
    console.error("getFinanceData error:", err);
    return { status: "error", error: "خطا در دریافت داده مالی" };
  }
}
