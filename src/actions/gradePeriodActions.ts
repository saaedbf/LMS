"use server";

import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import {
  createGradePeriodSchema,
  updateGradePeriodSchema,
} from "@/lib/schemas/gradePeriod";
import { getCurrentContext } from "./authActions";
import { parseExamString } from "@/lib/utils/examParser";

const GRADE_PERIOD_ROUTE = "/dashboard/manager/grade-periods";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

/**
 * شناسه‌های مدارس یک نوبت؛ اگر مدرسه نوبت مخالف (دو نوبته) داشته باشد
 * کلاس‌ها و پایه‌های هر دو نوبت با هم در دسترس هستند.
 */
async function getShiftSchoolIds(schoolId: number) {
  const school = await prisma.school.findUnique({
    where: { id: schoolId },
    select: { id: true, oppositeSchoolId: true },
  });
  const ids = [schoolId];
  if (school?.oppositeSchoolId) ids.push(school.oppositeSchoolId);
  return Array.from(new Set(ids));
}

export async function getGradePeriods(options?: {
  sortField?: string;
  sortOrder?: "asc" | "desc";
  searchField?: string;
  searchValue?: string;
  page?: number;
  pageSize?: number;
}) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return { items: [], total: 0 };

  const { schoolId, academicYearId } = scope;

  const {
    sortField = "createdAt",
    sortOrder = "desc",
    searchField,
    searchValue,
    page = 1,
    pageSize = 10,
  } = options ?? {};

  const skip = (page - 1) * pageSize;

  const where: any = {
    schoolId,
    academicYearId,
    isTeacherExamPeriod: false,
  };

  if (searchField && searchValue?.trim()) {
    const val = searchValue.trim();
    if (searchField === "title") {
      where.title = { contains: val, mode: "insensitive" };
    } else if (searchField === "description") {
      where.description = { contains: val, mode: "insensitive" };
    }
  }

  let orderBy: any = { createdAt: sortOrder };
  if (sortField === "title") orderBy = { title: sortOrder };

  try {
    const [items, total] = await prisma.$transaction([
      prisma.gradePeriod.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        include: {
          klassPeriods: {
            include: {
              klass: {
                include: {
                  paye: { select: { id: true, title: true } },
                  reshtehTahsili: { select: { id: true, title: true } },
                },
              },
            },
          },
          lessonPeriods: {
            include: {
              darsPayeReshteh: {
                include: {
                  reshtehTadris: { select: { id: true, title: true } },
                  paye: { select: { id: true, title: true } },
                  reshtehTahsili: { select: { id: true, title: true } },
                },
              },
              klass: { select: { id: true, title: true } },
            },
          },
          _count: {
            select: { klassPeriods: true, lessonPeriods: true },
          },
        },
      }),
      prisma.gradePeriod.count({ where }),
    ]);

    return { items, total };
  } catch (err) {
    console.error("getGradePeriods error:", err);
    return { items: [], total: 0 };
  }
}

export async function getClassesAndLessonsForPeriod() {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const { schoolId, academicYearId } = scope;

  try {
    const schoolIds = await getShiftSchoolIds(schoolId);
    const klasses = await prisma.klass.findMany({
      where: { schoolId: { in: schoolIds }, academicYearId },
      include: {
        school: { select: { id: true, title: true } },
        paye: { select: { id: true, title: true } },
        reshtehTahsili: { select: { id: true, title: true } },
      },
      orderBy: [{ paye: { id: "asc" } }, { title: "asc" }],
    });

    const payeReshtehPairs = new Map<
      string,
      { payeId: number; reshtehId: number }
    >();
    for (const k of klasses) {
      const key = `${k.payeId}-${k.reshtehTahsiliId}`;
      if (!payeReshtehPairs.has(key)) {
        payeReshtehPairs.set(key, {
          payeId: k.payeId,
          reshtehId: k.reshtehTahsiliId,
        });
      }
    }

    const lessonsByPair = new Map<string, any[]>();

    for (const [key, pair] of payeReshtehPairs) {
      const lessons = await prisma.darsPayeReshteh.findMany({
        where: { payeId: pair.payeId, reshtehTahsiliId: pair.reshtehId },
        include: { reshtehTadris: { select: { id: true, title: true } } },
        orderBy: { reshtehTadris: { title: "asc" } },
      });
      lessonsByPair.set(key, lessons);
    }

    const payeMap = new Map<
      number,
      {
        payeId: number;
        payeTitle: string;
        klasses: any[];
        lessons: any[];
      }
    >();

    for (const k of klasses) {
      if (!payeMap.has(k.payeId)) {
        payeMap.set(k.payeId, {
          payeId: k.payeId,
          payeTitle: k.paye.title,
          klasses: [],
          lessons: [],
        });
      }
      const entry = payeMap.get(k.payeId)!;
      entry.klasses.push({
        id: k.id,
        title: k.title,
        reshtehTahsiliId: k.reshtehTahsiliId,
        reshtehTahsiliTitle: k.reshtehTahsili.title,
        schoolId: k.schoolId,
        schoolTitle: k.school.title,
      });
    }

    for (const [key, lessons] of lessonsByPair) {
      const [payeIdStr] = key.split("-");
      const payeId = Number(payeIdStr);
      const entry = payeMap.get(payeId);
      if (!entry) continue;

      for (const lesson of lessons) {
        if (!entry.lessons.find((l) => l.id === lesson.id)) {
          entry.lessons.push({
            id: lesson.id,
            title: lesson.reshtehTadris.title,
            units: lesson.units,
            reshtehTahsiliId: lesson.reshtehTahsiliId,
            payeId: lesson.payeId,
          });
        }
      }
    }

    return success(Array.from(payeMap.values()));
  } catch (err) {
    console.error("getClassesAndLessonsForPeriod error:", err);
    return error("خطا در دریافت اطلاعات");
  }
}

export async function createGradePeriod(input: unknown) {
  const parsed = createGradePeriodSchema.safeParse(input);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message || "داده نامعتبر");
  }

  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const { schoolId, academicYearId, username } = scope;

  try {
    const schoolIds = await getShiftSchoolIds(schoolId);
    const validKlasses = await prisma.klass.findMany({
      where: {
        id: { in: parsed.data.klassIds },
        schoolId: { in: schoolIds },
        academicYearId,
      },
      select: { id: true, payeId: true },
    });

    if (validKlasses.length !== parsed.data.klassIds.length) {
      return error("برخی از کلاس‌های انتخاب‌شده معتبر نیستند");
    }

    const allLessonIds = parsed.data.lessonsByPaye.flatMap((l) => l.lessonIds);
    const validLessons = await prisma.darsPayeReshteh.findMany({
      where: { id: { in: allLessonIds } },
      select: { id: true },
    });

    if (validLessons.length !== allLessonIds.length) {
      return error("برخی از دروس انتخاب‌شده معتبر نیستند");
    }

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.gradePeriod.create({
        data: {
          title: parsed.data.title,
          description: parsed.data.description || null,
          startDate: parsed.data.startDate
            ? new Date(parsed.data.startDate)
            : null,
          endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
          isActive: parsed.data.isActive,
          isVisible: parsed.data.isVisible, // ⬅️ اضافه شد
          schoolId,
          academicYearId,
          // ⬅️ اضافه شدن فیلدهای جدید
          examType: parsed.data.examType,
          hasNegativeScore: parsed.data.hasNegativeScore,
          hasOnlineExam: parsed.data.hasOnlineExam,
          onlineExamMode: parsed.data.onlineExamMode,
          lastEditedByUsername: username,
        },
      });

      // ایجاد رابطه دوره با کلاس‌ها (برای نمایش در جدول)
      await tx.gradePeriodKlass.createMany({
        data: parsed.data.klassIds.map((klassId) => ({
          gradePeriodId: period.id,
          klassId,
        })),
        skipDuplicates: true,
      });

      const lessonPeriods: {
        gradePeriodId: string;
        darsPayeReshtehId: string;
        klassId: string;
      }[] = [];

      // ⬅️ اصلاح اصلی: گرفتن تمام کلاس‌های فعلی آن پایه در هر دو نوبت مدرسه
      for (const { payeId, lessonIds } of parsed.data.lessonsByPaye) {
        const payeKlasses = await tx.klass.findMany({
          where: { schoolId: { in: schoolIds }, academicYearId, payeId },
          select: { id: true },
        });

        for (const lessonId of lessonIds) {
          for (const klass of payeKlasses) {
            lessonPeriods.push({
              gradePeriodId: period.id,
              darsPayeReshtehId: lessonId,
              klassId: klass.id,
            });
          }
        }
      }

      if (lessonPeriods.length > 0) {
        await tx.gradePeriodLesson.createMany({
          data: lessonPeriods,
          skipDuplicates: true,
        });
      }

      return period;
    });

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success(result);
  } catch (err) {
    console.error("createGradePeriod error:", err);
    return error("خطا در ایجاد دوره");
  }
}

export async function updateGradePeriod(input: unknown) {
  const parsed = updateGradePeriodSchema.safeParse(input);
  if (!parsed.success) {
    return error(parsed.error.issues[0]?.message || "داده نامعتبر");
  }

  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const { schoolId, academicYearId, username } = scope;

  try {
    const existing = await prisma.gradePeriod.findFirst({
      where: { id: parsed.data.id, schoolId, academicYearId },
    });

    if (!existing) return error("دوره یافت نشد");

    // ⬅️ اگر تنظیمات آزمون آنلاین تغییر کند و دانش‌آموزی آزمون را شروع کرده باشد،
    // اجازه تغییر نمی‌دهیم تا پاسخ‌های ثبت‌شده از بین نروند.
    const onlineExamSettingsChanged =
      existing.hasOnlineExam !== parsed.data.hasOnlineExam ||
      existing.onlineExamMode !== parsed.data.onlineExamMode;

    if (onlineExamSettingsChanged) {
      const attemptsCount = await prisma.onlineExamAttempt.count({
        where: { onlineExam: { gradePeriodId: parsed.data.id } },
      });
      if (attemptsCount > 0) {
        return error(
          "امکان تغییر تنظیمات آزمون آنلاین پس از شروع آزمون توسط دانش‌آموزان وجود ندارد. برای تغییر، ابتدا از صفحه «دوره‌های ثبت نمره» گزینه «پاک کردن نمرات دوره» را اجرا کنید.",
        );
      }
    }

    // با تغییر حالت (مجموعه‌ای/جدا) یا غیرفعال شدن آزمون آنلاین، طراحی قبلی حذف می‌شود.
    const shouldResetOnlineExams =
      existing.onlineExamMode !== parsed.data.onlineExamMode ||
      (existing.hasOnlineExam && !parsed.data.hasOnlineExam);

    const schoolIds = await getShiftSchoolIds(schoolId);
    const validKlasses = await prisma.klass.findMany({
      where: {
        id: { in: parsed.data.klassIds },
        schoolId: { in: schoolIds },
        academicYearId,
      },
      select: { id: true, payeId: true, title: true },
    });

    if (validKlasses.length !== parsed.data.klassIds.length) {
      return error("برخی از کلاس‌های انتخاب‌شده معتبر نیستند");
    }

    const allLessonIds = parsed.data.lessonsByPaye.flatMap((l) => l.lessonIds);
    const validLessons = await prisma.darsPayeReshteh.findMany({
      where: { id: { in: allLessonIds } },
      select: { id: true },
    });

    if (validLessons.length !== allLessonIds.length) {
      return error("برخی از دروس انتخاب‌شده معتبر نیستند");
    }

    const requiredLessonPeriods: {
      gradePeriodId: string;
      darsPayeReshtehId: string;
      klassId: string;
    }[] = [];

    // ⬅️ اصلاح اصلی: گرفتن تمام کلاس‌های فعلی آن پایه در هر دو نوبت مدرسه
    for (const { payeId, lessonIds } of parsed.data.lessonsByPaye) {
      const payeKlasses = await prisma.klass.findMany({
        where: { schoolId: { in: schoolIds }, academicYearId, payeId },
        select: { id: true },
      });

      for (const lessonId of lessonIds) {
        for (const klass of payeKlasses) {
          requiredLessonPeriods.push({
            gradePeriodId: parsed.data.id,
            darsPayeReshtehId: lessonId,
            klassId: klass.id,
          });
        }
      }
    }

    const existingLessonPeriods = await prisma.gradePeriodLesson.findMany({
      where: { gradePeriodId: parsed.data.id },
      select: { id: true, darsPayeReshtehId: true, klassId: true },
    });

    const existingKey = new Map(
      existingLessonPeriods.map((l) => [
        `${l.darsPayeReshtehId}-${l.klassId}`,
        l.id,
      ]),
    );

    const requiredKey = new Set(
      requiredLessonPeriods.map((l) => `${l.darsPayeReshtehId}-${l.klassId}`),
    );

    const toDeleteIds: string[] = [];
    for (const [key, id] of existingKey) {
      if (!requiredKey.has(key)) {
        toDeleteIds.push(id);
      }
    }

    if (toDeleteIds.length > 0) {
      const gradesOnDeleted = await prisma.grade.findMany({
        where: { gradePeriodLessonId: { in: toDeleteIds } },
        select: { gradePeriodLessonId: true },
        distinct: ["gradePeriodLessonId"],
      });

      if (gradesOnDeleted.length > 0) {
        const deletedIdsWithGrades = gradesOnDeleted.map(
          (g) => g.gradePeriodLessonId,
        );

        const details = await prisma.gradePeriodLesson.findMany({
          where: { id: { in: deletedIdsWithGrades } },
          include: {
            darsPayeReshteh: {
              include: {
                reshtehTadris: { select: { title: true } },
                paye: { select: { title: true } },
              },
            },
            klass: { select: { title: true } },
            _count: { select: { grades: true } },
          },
        });

        const lines = details.map(
          (d) =>
            `• ${d.klass.title} - ${d.darsPayeReshteh.reshtehTadris.title} (${d._count.grades} نمره)`,
        );

        return error(
          `امکان حذف دروس زیر وجود ندارد چون نمره ثبت شده دارند:\n${lines.join("\n")}\n\nابتدا نمرات را حذف کنید یا این دروس را در دوره نگه دارید.`,
        );
      }

      await prisma.gradePeriodLesson.deleteMany({
        where: { id: { in: toDeleteIds } },
      });
    }

    const toCreate = requiredLessonPeriods.filter(
      (l) => !existingKey.has(`${l.darsPayeReshtehId}-${l.klassId}`),
    );

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.gradePeriod.update({
        where: { id: parsed.data.id },
        data: {
          title: parsed.data.title,
          description: parsed.data.description || null,
          startDate: parsed.data.startDate
            ? new Date(parsed.data.startDate)
            : null,
          endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
          isActive: parsed.data.isActive,
          isVisible: parsed.data.isVisible, // ⬅️ اضافه شد
          // ⬅️ اضافه شدن فیلدهای جدید
          examType: parsed.data.examType,
          hasNegativeScore: parsed.data.hasNegativeScore,
          hasOnlineExam: parsed.data.hasOnlineExam,
          onlineExamMode: parsed.data.onlineExamMode,
          lastEditedByUsername: username,
        },
      });

      if (shouldResetOnlineExams) {
        await tx.onlineExam.deleteMany({
          where: { gradePeriodId: period.id },
        });
      }

      // آپدیت کلاس‌های دوره
      await tx.gradePeriodKlass.deleteMany({
        where: {
          gradePeriodId: period.id,
          klassId: { notIn: parsed.data.klassIds },
        },
      });

      const existingKlassIds = (
        await tx.gradePeriodKlass.findMany({
          where: { gradePeriodId: period.id },
          select: { klassId: true },
        })
      ).map((k) => k.klassId);

      const newKlassIds = parsed.data.klassIds.filter(
        (id) => !existingKlassIds.includes(id),
      );

      if (newKlassIds.length > 0) {
        await tx.gradePeriodKlass.createMany({
          data: newKlassIds.map((klassId) => ({
            gradePeriodId: period.id,
            klassId,
          })),
          skipDuplicates: true,
        });
      }

      if (toDeleteIds.length > 0) {
        await tx.gradePeriodLesson.deleteMany({
          where: { id: { in: toDeleteIds } },
        });
      }

      if (toCreate.length > 0) {
        await tx.gradePeriodLesson.createMany({
          data: toCreate,
          skipDuplicates: true,
        });
      }

      return period;
    });

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success({
      ...result,
      added: toCreate.length,
      removed: toDeleteIds.length,
    });
  } catch (err) {
    console.error("updateGradePeriod error:", err);
    return error("خطا در ویرایش دوره");
  }
}
export async function toggleGradePeriodVisibility(id: string) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const existing = await prisma.gradePeriod.findFirst({
      where: {
        id,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
    });

    if (!existing) return error("دوره یافت نشد");

    const updated = await prisma.gradePeriod.update({
      where: { id },
      data: { isVisible: !existing.isVisible },
    });

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success(updated);
  } catch (err) {
    console.error("toggleGradePeriodVisibility error:", err);
    return error("خطا در تغییر وضعیت نمایش");
  }
}
export async function deleteGradePeriod(id: string) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const existing = await prisma.gradePeriod.findFirst({
      where: {
        id,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
      include: {
        lessonPeriods: {
          select: {
            id: true,
            darsPayeReshteh: {
              select: {
                reshtehTadris: { select: { title: true } },
              },
            },
            klass: { select: { title: true } },
          },
        },
      },
    });

    if (!existing) return error("دوره یافت نشد");

    const lessonPeriodIds = existing.lessonPeriods.map((lp) => lp.id);

    if (lessonPeriodIds.length > 0) {
      const gradesCount = await prisma.grade.count({
        where: {
          gradePeriodLessonId: { in: lessonPeriodIds },
        },
      });

      if (gradesCount > 0) {
        const lessonsWithGrades = await prisma.gradePeriodLesson.findMany({
          where: {
            id: { in: lessonPeriodIds },
            grades: { some: {} },
          },
          select: {
            klass: { select: { title: true } },
            darsPayeReshteh: {
              select: { reshtehTadris: { select: { title: true } } },
            },
          },
        });

        const lines = lessonsWithGrades.map(
          (l) =>
            `• ${l.klass.title} - ${l.darsPayeReshteh.reshtehTadris.title}`,
        );

        return error(
          `امکان حذف این دوره وجود ندارد زیرا در برخی از دروس آن نمره ثبت شده است:\n${lines.join("\n")}\n\nابتدا نمرات را حذف کنید یا دوره را غیرفعال کنید.`,
        );
      }
    }

    await prisma.gradePeriod.delete({ where: { id } });

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success({ id });
  } catch (err) {
    console.error("deleteGradePeriod error:", err);
    return error("خطا در حذف دوره");
  }
}

export async function clearGradePeriodGrades(id: string) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const existing = await prisma.gradePeriod.findFirst({
      where: {
        id,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
      select: {
        id: true,
        lessonPeriods: { select: { id: true } },
      },
    });
    if (!existing) return error("دوره یافت نشد");

    const lessonPeriodIds = existing.lessonPeriods.map((lp) => lp.id);

    const result = await prisma.$transaction(async (tx) => {
      // پاسخ‌برگ‌های آزمون آنلاین هم باید پاک شوند تا دانش‌آموزان بتوانند
      // دوباره آزمون بدهند و قفل ویرایش طراحی آزمون برداشته شود.
      const attempts = await tx.onlineExamAttempt.deleteMany({
        where: { onlineExam: { gradePeriodId: id } },
      });
      const grades =
        lessonPeriodIds.length > 0
          ? await tx.grade.deleteMany({
              where: { gradePeriodLessonId: { in: lessonPeriodIds } },
            })
          : { count: 0 };
      const examAnswers = await tx.studentExamAnswer.deleteMany({
        where: { gradePeriodId: id },
      });
      return {
        grades: grades.count,
        attempts: attempts.count,
        examAnswers: examAnswers.count,
      };
    });

    revalidatePath(GRADE_PERIOD_ROUTE);
    revalidatePath(`${GRADE_PERIOD_ROUTE}/${id}`);
    revalidatePath(`${GRADE_PERIOD_ROUTE}/${id}/online-exam`);
    revalidatePath("/dashboard/manager/exams");
    revalidatePath("/student");
    revalidatePath("/student/exams");
    return success(result);
  } catch (err) {
    console.error("clearGradePeriodGrades error:", err);
    return error("خطا در پاک کردن نمرات دوره");
  }
}

export async function toggleGradePeriodActive(id: string) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const existing = await prisma.gradePeriod.findFirst({
      where: {
        id,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
    });

    if (!existing) return error("دوره یافت نشد");

    const updated = await prisma.gradePeriod.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success(updated);
  } catch (err) {
    console.error("toggleGradePeriodActive error:", err);
    return error("خطا در تغییر وضعیت");
  }
}
export async function updateLessonExamSettings(
  gradePeriodId: string,
  settings: {
    gradePeriodLessonIds: string[]; // ⬅️ حالا یک لیست از IDها می‌گیریم
    questionCount: number;
    questionRange: string;
  }[],
) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    // جمع کردن همه‌ی ID ها برای آپدیت دسته‌جمعی
    const allIds = settings.flatMap((s) => s.gradePeriodLessonIds);

    // استفاده از Promise.all برای سرعت بیشتر
    await prisma.$transaction(
      settings.flatMap((item) =>
        item.gradePeriodLessonIds.map((id) =>
          prisma.gradePeriodLesson.update({
            where: { id },
            data: {
              questionCount: item.questionCount,
              questionRange: item.questionRange,
            },
          }),
        ),
      ),
    );

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success({
      message: "تنظیمات آزمون با موفقیت برای همه کلاس‌ها ذخیره شد",
    });
  } catch (err) {
    console.error("updateLessonExamSettings error:", err);
    return error("خطا در ذخیره تنظیمات آزمون");
  }
}
// ==========================================
// گرفتن لیست پایه‌هایی که در این دوره درس تستی دارن
// (برای انتخاب پایه در مودال‌ها)
// ==========================================
// ==========================================
// گرفتن لیست پایه‌هایی که در این دوره درس تستی دارن
// ==========================================
export async function getPayesForExam(gradePeriodId: string) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const lessons = await prisma.gradePeriodLesson.findMany({
      where: {
        gradePeriodId,
        gradePeriod: {
          schoolId: scope.schoolId,
          academicYearId: scope.academicYearId,
          examType: "TEST",
        },
      },
      include: {
        darsPayeReshteh: {
          include: { paye: { select: { id: true, title: true } } },
        },
      },
    });

    const payeMap = new Map<number, { payeId: number; payeTitle: string }>();
    for (const l of lessons) {
      const p = l.darsPayeReshteh.paye;
      if (!payeMap.has(p.id)) {
        payeMap.set(p.id, { payeId: p.id, payeTitle: p.title });
      }
    }
    return success(Array.from(payeMap.values()));
  } catch (err) {
    console.error("getPayesForExam error:", err);
    return error("خطا در گرفتن پایه‌ها");
  }
}

// ==========================================
// ذخیره کلید برای یک پایه در یک دوره
// ==========================================
export async function saveExamKeyForPaye(input: {
  gradePeriodId: string;
  payeId: number;
  keyString: string;
}) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const parsedKey = parseExamString(input.keyString);
  const questionCount = Object.keys(parsedKey).length;
  if (questionCount === 0) return error("فرمت کلید نامعتبر است");

  try {
    const lessonsCount = await prisma.gradePeriodLesson.count({
      where: {
        gradePeriodId: input.gradePeriodId,
        darsPayeReshteh: { payeId: input.payeId },
        gradePeriod: {
          schoolId: scope.schoolId,
          academicYearId: scope.academicYearId,
        },
      },
    });
    if (lessonsCount === 0) return error("درسی برای این پایه یافت نشد");

    await prisma.gradePeriodPayeKey.upsert({
      where: {
        gradePeriodId_payeId: {
          gradePeriodId: input.gradePeriodId,
          payeId: input.payeId,
        },
      },
      update: { answerKey: parsedKey, questionCount },
      create: {
        gradePeriodId: input.gradePeriodId,
        payeId: input.payeId,
        answerKey: parsedKey,
        questionCount,
      },
    });

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success({ count: lessonsCount, questionCount });
  } catch (err) {
    console.error("saveExamKeyForPaye error:", err);
    return error("خطا در ذخیره کلید");
  }
}

// ==========================================
// گرفتن کلید فعلی یک پایه
// ==========================================
export async function getExamKeyForPaye(gradePeriodId: string, payeId: number) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return { answerKey: null, questionCount: null };

  const row = await prisma.gradePeriodPayeKey.findUnique({
    where: { gradePeriodId_payeId: { gradePeriodId, payeId } },
  });
  if (!row) return { answerKey: null, questionCount: null };
  return {
    answerKey: row.answerKey as Record<string, number> | null,
    questionCount: row.questionCount,
  };
}

// ==========================================
// ثبت گروهی پاسخ‌ها برای یک پایه
// ==========================================
export async function bulkSaveStudentAnswersByPaye(input: {
  gradePeriodId: string;
  payeId: number;
  rows: { nationalCode: string; answers: string }[];
}) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  const { schoolId, academicYearId, username } = scope;

  try {
    const enrollments = await prisma.studentEnrollment.findMany({
      where: { schoolId, academicYearId, payeId: input.payeId },
      include: { student: { select: { nationalCode: true } } },
    });

    const normalize = (code: string) => {
      let c = String(code).replace(/\D/g, "");
      if (c.length === 8) c = "00" + c;
      else if (c.length === 9) c = "0" + c;
      return c;
    };

    const enrollmentMap = new Map(
      enrollments.map((e) => [normalize(e.student.nationalCode), e]),
    );

    let updated = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const row of input.rows) {
      const code = normalize(row.nationalCode);
      const enrollment = enrollmentMap.get(code);
      if (!enrollment) {
        skipped++;
        errors.push(`کد ملی ${row.nationalCode} در این پایه یافت نشد`);
        continue;
      }

      const parsedAnswers = parseExamString(row.answers);
      if (Object.keys(parsedAnswers).length === 0) {
        skipped++;
        errors.push(`فرمت پاسخ‌های کد ملی ${row.nationalCode} نامعتبر است`);
        continue;
      }

      await prisma.studentExamAnswer.upsert({
        where: {
          studentEnrollmentId_gradePeriodId_payeId: {
            studentEnrollmentId: enrollment.id,
            gradePeriodId: input.gradePeriodId,
            payeId: input.payeId,
          },
        },
        update: {
          answers: parsedAnswers,
          lastEditedByUsername: username,
        },
        create: {
          studentEnrollmentId: enrollment.id,
          gradePeriodId: input.gradePeriodId,
          payeId: input.payeId,
          answers: parsedAnswers,
          lastEditedByUsername: username,
        },
      });
      updated++;
    }

    revalidatePath(GRADE_PERIOD_ROUTE);
    return success({ updated, skipped, errors });
  } catch (err) {
    console.error("bulkSaveStudentAnswersByPaye error:", err);
    return error("خطا در ثبت گروهی پاسخ‌ها");
  }
}
