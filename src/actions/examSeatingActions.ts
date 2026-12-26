"use server";

import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import {
  orderExamSeatingStudents,
  type ExamSeatOrderMode,
  type ExamSeatingStudent,
  type ExamSeatingStudentInput,
} from "@/lib/examSeating";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

export type ExamSeatingSetup = {
  schoolTitle: string;
  academicYearTitle: string;
  hasOppositeSchool: boolean;
  oppositeSchoolTitle: string | null;
  payes: { id: number; title: string }[];
};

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

    return success({
      schoolTitle: school.title,
      academicYearTitle: academicYear.title,
      hasOppositeSchool: Boolean(school.oppositeSchoolId),
      oppositeSchoolTitle: school.oppositeSchool?.title ?? null,
      payes,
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
        student: { select: { firstName: true, lastName: true } },
        klass: { select: { id: true, title: true } },
      },
    });

    const rows: ExamSeatingStudentInput[] = enrollments.map((enrollment) => ({
      enrollmentId: enrollment.id,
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
