"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import {
  orderExamSeatingStudents,
  type ExamSeatOrderMode,
  type ExamRoomRange,
  type ExamSeatingGradeGroup,
  type ExamSeatingStudent,
  type ExamSeatingStudentInput,
  type FirstCycleGradeKey,
} from "@/lib/examSeating";

const SEAT_NUMBERS_ROUTE = "/dashboard/manager/seat-numbers";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

function toRoomRange(room: {
  id: string;
  name: string;
  seatStart: number;
  seatEnd: number;
}): ExamRoomRange {
  return {
    id: room.id,
    name: room.name,
    seatStart: room.seatStart,
    seatEnd: room.seatEnd,
  };
}

async function listExamRooms(schoolId: number, academicYearId: number) {
  const rooms = await prisma.examRoom.findMany({
    where: { schoolId, academicYearId },
    select: { id: true, name: true, seatStart: true, seatEnd: true },
    orderBy: [{ seatStart: "asc" }, { seatEnd: "asc" }, { name: "asc" }],
  });
  return rooms.map(toRoomRange);
}

function validateRoomInput(input: {
  name: unknown;
  seatStart: unknown;
  seatEnd: unknown;
}):
  | { ok: true; name: string; seatStart: number; seatEnd: number }
  | { ok: false; error: string } {
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const seatStart = Number(input?.seatStart);
  const seatEnd = Number(input?.seatEnd);

  if (!name) return { ok: false, error: "نام اتاق را وارد کنید" };
  if (name.length > 80) {
    return { ok: false, error: "نام اتاق نباید بیشتر از ۸۰ کاراکتر باشد" };
  }
  if (!Number.isInteger(seatStart) || seatStart < 1) {
    return { ok: false, error: "شماره صندلی شروع باید یک عدد مثبت باشد" };
  }
  if (!Number.isInteger(seatEnd) || seatEnd < 1) {
    return { ok: false, error: "شماره صندلی پایان باید یک عدد مثبت باشد" };
  }
  if (seatEnd < seatStart) {
    return {
      ok: false,
      error: "شماره صندلی پایان نباید کمتر از شماره صندلی شروع باشد",
    };
  }

  return { ok: true, name, seatStart, seatEnd };
}

export type ExamSeatingSetup = {
  schoolTitle: string;
  academicYearTitle: string;
  hasOppositeSchool: boolean;
  oppositeSchoolTitle: string | null;
  payes: { id: number; title: string }[];
  firstCyclePayes: {
    payeId: number;
    title: string;
    gradeKey: FirstCycleGradeKey;
  }[] | null;
};

function normalizePersianText(value: string) {
  return (value ?? "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, "")
    .trim();
}

function getFirstCyclePayes(payes: { id: number; title: string }[]) {
  const gradeMatchers: {
    gradeKey: FirstCycleGradeKey;
    keyword: string;
  }[] = [
    { gradeKey: "7", keyword: "هفتم" },
    { gradeKey: "8", keyword: "هشتم" },
    { gradeKey: "9", keyword: "نهم" },
  ];

  const matched: {
    payeId: number;
    title: string;
    gradeKey: FirstCycleGradeKey;
  }[] = [];

  for (const matcher of gradeMatchers) {
    const paye = payes.find((item) =>
      normalizePersianText(item.title).includes(matcher.keyword),
    );
    if (!paye) return null;
    matched.push({
      payeId: paye.id,
      title: paye.title,
      gradeKey: matcher.gradeKey,
    });
  }

  return matched;
}

export async function getExamSeatingSetup(): Promise<
  ActionSuccess<ExamSeatingSetup> | ActionError
> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const [school, academicYear] = await Promise.all([
      prisma.school.findUnique({
        where: { id: scope.schoolId },
        select: {
          id: true,
          title: true,
          oppositeSchoolId: true,
          doreTahsili: {
            select: {
              payes: {
                select: { id: true, title: true },
                orderBy: { id: "asc" },
              },
            },
          },
          oppositeSchool: {
            select: {
              title: true,
              doreTahsili: {
                select: {
                  payes: {
                    select: { id: true, title: true },
                    orderBy: { id: "asc" },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.academicYear.findUnique({
        where: { id: scope.academicYearId },
        select: { title: true },
      }),
    ]);

    if (!school) return error("مدرسه فعال یافت نشد");
    if (!academicYear) return error("سال تحصیلی فعال یافت نشد");

    const payeMap = new Map<number, string>();
    for (const paye of school.doreTahsili.payes) {
      payeMap.set(paye.id, paye.title);
    }
    for (const paye of school.oppositeSchool?.doreTahsili.payes ?? []) {
      if (!payeMap.has(paye.id)) payeMap.set(paye.id, paye.title);
    }

    const payes = Array.from(payeMap, ([id, title]) => ({ id, title })).sort(
      (a, b) => a.id - b.id,
    );

    const firstCyclePayes = getFirstCyclePayes(payes);

    return success({
      schoolTitle: school.title,
      academicYearTitle: academicYear.title,
      hasOppositeSchool: Boolean(school.oppositeSchoolId),
      oppositeSchoolTitle: school.oppositeSchool?.title ?? null,
      payes,
      firstCyclePayes,
    });
  } catch (err) {
    console.error("getExamSeatingSetup error:", err);
    return error("خطا در دریافت اطلاعات شماره صندلی");
  }
}

export async function getExamSeatingStudents(input: {
  payeId: number;
  includeBothShifts?: boolean;
  orderMode: ExamSeatOrderMode;
}): Promise<
  | ActionSuccess<{
      students: ExamSeatingStudent[];
      schoolTitle: string;
      academicYearTitle: string;
      payeTitle: string;
      includeBothShiftsUsed: boolean;
    }>
  | ActionError
> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const payeId = Number(input?.payeId);
  if (!Number.isInteger(payeId) || payeId <= 0) {
    return error("پایه انتخاب‌شده معتبر نیست");
  }

  const validModes: ExamSeatOrderMode[] = [
    "CLASS_SURNAME",
    "SURNAME",
    "RANDOM",
  ];
  const orderMode = input?.orderMode;
  if (!validModes.includes(orderMode)) {
    return error("ترتیب انتخاب‌شده معتبر نیست");
  }

  try {
    const [school, academicYear, paye] = await Promise.all([
      prisma.school.findUnique({
        where: { id: scope.schoolId },
        select: {
          id: true,
          title: true,
          oppositeSchoolId: true,
        },
      }),
      prisma.academicYear.findUnique({
        where: { id: scope.academicYearId },
        select: { title: true },
      }),
      prisma.paye.findUnique({
        where: { id: payeId },
        select: { id: true, title: true },
      }),
    ]);

    if (!school) return error("مدرسه فعال یافت نشد");
    if (!academicYear) return error("سال تحصیلی فعال یافت نشد");
    if (!paye) return error("پایه انتخاب‌شده یافت نشد");

    const includeBothShiftsUsed = Boolean(
      input?.includeBothShifts && school.oppositeSchoolId,
    );
    const schoolIds = includeBothShiftsUsed
      ? Array.from(new Set([school.id, school.oppositeSchoolId!]))
      : [school.id];

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        academicYearId: scope.academicYearId,
        payeId,
        schoolId: { in: schoolIds },
      },
      select: {
        id: true,
        student: {
          select: { nationalCode: true, firstName: true, lastName: true },
        },
        klass: { select: { id: true, title: true } },
      },
    });

    const rows: ExamSeatingStudentInput[] = enrollments.map((enrollment) => ({
      enrollmentId: enrollment.id,
      nationalCode: enrollment.student.nationalCode,
      firstName: enrollment.student.firstName,
      lastName: enrollment.student.lastName,
      klassId: enrollment.klass.id,
      klassTitle: enrollment.klass.title,
    }));

    const students = orderExamSeatingStudents(rows, orderMode);

    return success({
      students,
      schoolTitle: school.title,
      academicYearTitle: academicYear.title,
      payeTitle: paye.title,
      includeBothShiftsUsed,
    });
  } catch (err) {
    console.error("getExamSeatingStudents error:", err);
    return error("خطا در دریافت فهرست دانش‌آموزان");
  }
}

export async function getExamSeatingStudentsForAllGrades(input: {
  includeBothShifts?: boolean;
  orderMode: ExamSeatOrderMode;
}): Promise<
  | ActionSuccess<{
      grades: ExamSeatingGradeGroup[];
      schoolTitle: string;
      academicYearTitle: string;
      includeBothShiftsUsed: boolean;
    }>
  | ActionError
> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const validModes: ExamSeatOrderMode[] = [
    "CLASS_SURNAME",
    "SURNAME",
    "RANDOM",
  ];
  const orderMode = input?.orderMode;
  if (!validModes.includes(orderMode)) {
    return error("ترتیب انتخاب‌شده معتبر نیست");
  }

  try {
    const [school, academicYear] = await Promise.all([
      prisma.school.findUnique({
        where: { id: scope.schoolId },
        select: {
          id: true,
          title: true,
          oppositeSchoolId: true,
          doreTahsili: {
            select: {
              payes: {
                select: { id: true, title: true },
                orderBy: { id: "asc" },
              },
            },
          },
          oppositeSchool: {
            select: {
              doreTahsili: {
                select: {
                  payes: {
                    select: { id: true, title: true },
                    orderBy: { id: "asc" },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.academicYear.findUnique({
        where: { id: scope.academicYearId },
        select: { title: true },
      }),
    ]);

    if (!school) return error("مدرسه فعال یافت نشد");
    if (!academicYear) return error("سال تحصیلی فعال یافت نشد");

    const payeMap = new Map<number, string>();
    for (const paye of school.doreTahsili.payes) {
      payeMap.set(paye.id, paye.title);
    }
    for (const paye of school.oppositeSchool?.doreTahsili.payes ?? []) {
      if (!payeMap.has(paye.id)) payeMap.set(paye.id, paye.title);
    }

    const allPayes = Array.from(payeMap, ([id, title]) => ({ id, title }));
    const firstCyclePayes = getFirstCyclePayes(allPayes);
    if (!firstCyclePayes) {
      return error(
        "گزینه «هر سه پایه» فقط برای مدارس دوره اول متوسطه در دسترس است",
      );
    }

    const includeBothShiftsUsed = Boolean(
      input?.includeBothShifts && school.oppositeSchoolId,
    );
    const schoolIds = includeBothShiftsUsed
      ? Array.from(new Set([school.id, school.oppositeSchoolId!]))
      : [school.id];

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        academicYearId: scope.academicYearId,
        payeId: { in: firstCyclePayes.map((item) => item.payeId) },
        schoolId: { in: schoolIds },
      },
      select: {
        id: true,
        payeId: true,
        student: {
          select: { nationalCode: true, firstName: true, lastName: true },
        },
        klass: { select: { id: true, title: true } },
      },
    });

    const rowsByPaye = new Map<number, ExamSeatingStudentInput[]>();
    for (const enrollment of enrollments) {
      const list = rowsByPaye.get(enrollment.payeId) ?? [];
      list.push({
        enrollmentId: enrollment.id,
        nationalCode: enrollment.student.nationalCode,
        firstName: enrollment.student.firstName,
        lastName: enrollment.student.lastName,
        klassId: enrollment.klass.id,
        klassTitle: enrollment.klass.title,
      });
      rowsByPaye.set(enrollment.payeId, list);
    }

    const grades: ExamSeatingGradeGroup[] = firstCyclePayes.map((item) => ({
      payeId: item.payeId,
      payeTitle: item.title,
      gradeKey: item.gradeKey,
      students: orderExamSeatingStudents(
        rowsByPaye.get(item.payeId) ?? [],
        orderMode,
      ),
    }));

    return success({
      grades,
      schoolTitle: school.title,
      academicYearTitle: academicYear.title,
      includeBothShiftsUsed,
    });
  } catch (err) {
    console.error("getExamSeatingStudentsForAllGrades error:", err);
    return error("خطا در دریافت فهرست دانش‌آموزان سه پایه");
  }
}

export async function getExamRooms(): Promise<
  ActionSuccess<ExamRoomRange[]> | ActionError
> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const rooms = await listExamRooms(scope.schoolId, scope.academicYearId);
    return success(rooms);
  } catch (err) {
    console.error("getExamRooms error:", err);
    return error("خطا در دریافت فهرست اتاق‌ها");
  }
}

export async function createExamRoom(input: {
  name: string;
  seatStart: number;
  seatEnd: number;
}): Promise<ActionSuccess<ExamRoomRange[]> | ActionError> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const parsed = validateRoomInput(input);
  if (!parsed.ok) return error(parsed.error);

  const { schoolId, academicYearId } = scope;

  try {
    const duplicateName = await prisma.examRoom.findFirst({
      where: {
        schoolId,
        academicYearId,
        name: { equals: parsed.name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicateName) {
      return error("اتاقی با این نام قبلاً تعریف شده است");
    }

    const overlap = await prisma.examRoom.findFirst({
      where: {
        schoolId,
        academicYearId,
        seatStart: { lte: parsed.seatEnd },
        seatEnd: { gte: parsed.seatStart },
      },
      select: { name: true },
    });
    if (overlap) {
      return error(
        `بازه شماره صندلی با اتاق «${overlap.name}» هم‌پوشانی دارد`,
      );
    }

    await prisma.examRoom.create({
      data: {
        name: parsed.name,
        seatStart: parsed.seatStart,
        seatEnd: parsed.seatEnd,
        schoolId,
        academicYearId,
      },
    });

    revalidatePath(SEAT_NUMBERS_ROUTE);
    const rooms = await listExamRooms(schoolId, academicYearId);
    return success(rooms);
  } catch (err) {
    console.error("createExamRoom error:", err);
    return error("خطا در ثبت اتاق");
  }
}

export async function updateExamRoom(input: {
  id: string;
  name: string;
  seatStart: number;
  seatEnd: number;
}): Promise<ActionSuccess<ExamRoomRange[]> | ActionError> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const roomId = typeof input?.id === "string" ? input.id.trim() : "";
  if (!roomId) return error("شناسه اتاق معتبر نیست");

  const parsed = validateRoomInput(input);
  if (!parsed.ok) return error(parsed.error);

  const { schoolId, academicYearId } = scope;

  try {
    const existing = await prisma.examRoom.findFirst({
      where: { id: roomId, schoolId, academicYearId },
      select: { id: true },
    });
    if (!existing) return error("اتاق موردنظر یافت نشد");

    const duplicateName = await prisma.examRoom.findFirst({
      where: {
        schoolId,
        academicYearId,
        name: { equals: parsed.name, mode: "insensitive" },
        NOT: { id: roomId },
      },
      select: { id: true },
    });
    if (duplicateName) {
      return error("اتاقی با این نام قبلاً تعریف شده است");
    }

    const overlap = await prisma.examRoom.findFirst({
      where: {
        schoolId,
        academicYearId,
        NOT: { id: roomId },
        seatStart: { lte: parsed.seatEnd },
        seatEnd: { gte: parsed.seatStart },
      },
      select: { name: true },
    });
    if (overlap) {
      return error(
        `بازه شماره صندلی با اتاق «${overlap.name}» هم‌پوشانی دارد`,
      );
    }

    await prisma.examRoom.update({
      where: { id: roomId },
      data: {
        name: parsed.name,
        seatStart: parsed.seatStart,
        seatEnd: parsed.seatEnd,
      },
    });

    revalidatePath(SEAT_NUMBERS_ROUTE);
    const rooms = await listExamRooms(schoolId, academicYearId);
    return success(rooms);
  } catch (err) {
    console.error("updateExamRoom error:", err);
    return error("خطا در ویرایش اتاق");
  }
}

export async function deleteExamRoom(input: {
  id: string;
}): Promise<ActionSuccess<ExamRoomRange[]> | ActionError> {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const roomId = typeof input?.id === "string" ? input.id.trim() : "";
  if (!roomId) return error("شناسه اتاق معتبر نیست");

  const { schoolId, academicYearId } = scope;

  try {
    const existing = await prisma.examRoom.findFirst({
      where: { id: roomId, schoolId, academicYearId },
      select: { id: true },
    });
    if (!existing) return error("اتاق موردنظر یافت نشد");

    await prisma.examRoom.delete({ where: { id: roomId } });

    revalidatePath(SEAT_NUMBERS_ROUTE);
    const rooms = await listExamRooms(schoolId, academicYearId);
    return success(rooms);
  } catch (err) {
    console.error("deleteExamRoom error:", err);
    return error("خطا در حذف اتاق");
  }
}
