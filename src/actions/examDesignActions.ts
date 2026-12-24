"use server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth-server";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import type { OnlineQuestionType } from "@prisma/client";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

const MANAGER_PERIODS_ROUTE = "/dashboard/manager/grade-periods";
const TEACHER_EXAM_PERIOD_TITLE = "آزمون‌های معلمان";

// ==========================================
// ابزارهای مشترک
// ==========================================

async function getShiftSchoolIds(schoolId: number) {
  const school = await prisma.school.findUnique({
    where: { id: schoolId },
    select: { id: true, oppositeSchoolId: true },
  });
  const ids = [schoolId];
  if (school?.oppositeSchoolId) ids.push(school.oppositeSchoolId);
  return Array.from(new Set(ids));
}

async function getCurrentTeacher() {
  const user = await getCurrentUser();
  if (!user) return null;
  return prisma.teacher.findFirst({
    where: { userId: user.id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      nationalCode: true,
      userId: true,
    },
  });
}

async function getTeacherContext(schoolId: number) {
  const user = await getCurrentUser();
  if (!user) return { status: "error" as const, error: "ابتدا وارد حساب کاربری شوید" };

  const assignment = await prisma.teacherAssignment.findFirst({
    where: {
      teacher: { userId: user.id },
      schoolId,
      isActive: true,
    },
    include: { academicYear: { select: { id: true, title: true } } },
  });
  if (!assignment) {
    return { status: "error" as const, error: "شما به این مدرسه دسترسی ندارید" };
  }

  const teacher = await prisma.teacher.findFirst({
    where: { userId: user.id },
  });
  if (!teacher) {
    return { status: "error" as const, error: "پروفایل معلم یافت نشد" };
  }

  return {
    status: "success" as const,
    user,
    teacher,
    assignment,
    username:
      (user as any).username || user.email || user.name || user.id,
  };
}

export type ExamQuestionInput = {
  type: OnlineQuestionType;
  text: string;
  textHtml?: string | null;
  options: string[];
  optionsHtml?: string[] | null;
  correctOption: number | null;
  imageData?: string | null;
  answerText?: string | null;
  answerHtml?: string | null;
  score: number;
};

type PreparedQuestion = {
  darsPayeReshtehId: string;
  type: OnlineQuestionType;
  text: string;
  textHtml: string | null;
  options: string[] | null;
  optionsHtml: string[] | null;
  correctOption: number | null;
  imageData: string | null;
  answerText: string | null;
  answerHtml: string | null;
  score: number;
  order: number;
};

function isScoreStepValid(score: number) {
  if (!Number.isFinite(score) || score <= 0) return false;
  return Math.abs(score * 4 - Math.round(score * 4)) < 1e-6;
}

function plainTextFromHtml(html: string | null | undefined) {
  if (!html) return "";
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function prepareSchedule(input: {
  startAt: string;
  endAt: string;
  durationMinutes: number;
}) {
  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);
  if (isNaN(startAt.getTime()) || isNaN(endAt.getTime())) {
    throw new Error("تاریخ شروع یا پایان آزمون نامعتبر است");
  }
  if (startAt >= endAt) {
    throw new Error("تاریخ شروع آزمون باید قبل از تاریخ پایان باشد");
  }
  const duration = Number(input.durationMinutes);
  if (!Number.isInteger(duration) || duration <= 0) {
    throw new Error("مدت آزمون باید عددی صحیح و بزرگ‌تر از صفر باشد");
  }
  return { startAt, endAt, durationMinutes: duration };
}

function prepareQuestions(
  lessonId: string,
  questions: ExamQuestionInput[],
  startOrder = 0,
): PreparedQuestion[] {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("حداقل یک سوال باید اضافه شود");
  }

  return questions.map((q, index) => {
    if (!q || typeof q !== "object") throw new Error("داده سوال نامعتبر است");
    const type = q.type;
    if (
      type !== "MULTIPLE_CHOICE" &&
      type !== "FILL_BLANK" &&
      type !== "DESCRIPTIVE" &&
      type !== "PHOTO"
    ) {
      throw new Error("نوع سوال نامعتبر است");
    }

    const textHtml =
      typeof q.textHtml === "string" && q.textHtml.trim().length > 0
        ? q.textHtml.trim().slice(0, 2_000_000)
        : null;
    const rawText = String(q.text ?? "").trim();
    const text = rawText || plainTextFromHtml(textHtml).slice(0, 20_000);
    if (!text) throw new Error("متن سوال نمی‌تواند خالی باشد");

    const score = Number(q.score);
    if (!isScoreStepValid(score)) {
      throw new Error("بارم سوال باید مضربی از ۰/۲۵ و بزرگ‌تر از صفر باشد");
    }

    const imageData =
      typeof q.imageData === "string" && q.imageData.trim().length > 0
        ? q.imageData
        : null;
    if (imageData && imageData.length > 1_500_000) {
      throw new Error("حجم تصویر سوال بیش از حد مجاز است");
    }
    if (imageData && !/^data:image\//i.test(imageData)) {
      throw new Error("تصویر سوال نامعتبر است");
    }

    const answerText =
      typeof q.answerText === "string" && q.answerText.trim().length > 0
        ? q.answerText.trim().slice(0, 20_000)
        : null;
    const answerHtml =
      typeof q.answerHtml === "string" && q.answerHtml.trim().length > 0
        ? q.answerHtml.trim().slice(0, 2_000_000)
        : null;

    let options: string[] | null = null;
    let optionsHtml: string[] | null = null;
    let correctOption: number | null = null;

    if (type === "MULTIPLE_CHOICE") {
      const rawOptions = Array.isArray(q.options) ? q.options : [];
      const rawHtml = Array.isArray(q.optionsHtml) ? q.optionsHtml : [];

      const entries = rawOptions
        .map((opt, idx) => ({
          text: String(opt ?? "").trim(),
          html: typeof rawHtml[idx] === "string" ? rawHtml[idx]!.trim() : "",
          idx,
        }))
        .filter((o) => o.text.length > 0);

      if (entries.length < 2) {
        throw new Error("سوال چندگزینه‌ای باید حداقل دو گزینه داشته باشد");
      }

      const correctIndex = q.correctOption;
      const correctPos =
        typeof correctIndex === "number" && Number.isInteger(correctIndex)
          ? entries.findIndex((o) => o.idx === correctIndex)
          : -1;
      if (correctPos < 0) {
        throw new Error("گزینه صحیح سوال چندگزینه‌ای مشخص نشده است");
      }

      options = entries.map((o) => o.text);
      correctOption = correctPos;
      if (rawHtml.length > 0 && entries.some((o) => o.html.length > 0)) {
        optionsHtml = entries.map((o) =>
          o.html ? o.html.slice(0, 500_000) : "",
        );
      }
    }

    return {
      darsPayeReshtehId: lessonId,
      type,
      text,
      textHtml,
      options,
      optionsHtml,
      correctOption,
      imageData,
      answerText,
      answerHtml,
      score,
      order: startOrder + index,
    };
  });
}

// ==========================================
// مدیر: تفویض طراحی سوال به معلمان
// ==========================================

export async function getDesignDelegationData(gradePeriodId: string) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  try {
    const period = await prisma.gradePeriod.findFirst({
      where: {
        id: gradePeriodId,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
      include: {
        lessonPeriods: {
          include: {
            klass: { select: { id: true, title: true } },
            darsPayeReshteh: {
              include: {
                reshtehTadris: { select: { id: true, title: true } },
                paye: { select: { id: true, title: true } },
                reshtehTahsili: { select: { id: true, title: true } },
              },
            },
          },
        },
        designAssignments: true,
      },
    });
    if (!period) return error("دوره یافت نشد");

    const lessonMap = new Map<
      string,
      {
        darsPayeReshtehId: string;
        title: string;
        payeId: number;
        payeTitle: string;
        reshtehTahsiliId: number;
        reshtehTitle: string;
        klassTitles: string[];
        assignedTeacherId: string | null;
      }
    >();

    const assignedByLesson = new Map(
      period.designAssignments.map((a) => [a.darsPayeReshtehId, a.teacherId]),
    );

    for (const lp of period.lessonPeriods) {
      const d = lp.darsPayeReshteh;
      let entry = lessonMap.get(d.id);
      if (!entry) {
        entry = {
          darsPayeReshtehId: d.id,
          title: d.reshtehTadris.title,
          payeId: d.payeId,
          payeTitle: d.paye.title,
          reshtehTahsiliId: d.reshtehTahsiliId,
          reshtehTitle: d.reshtehTahsili.title,
          klassTitles: [],
          assignedTeacherId: assignedByLesson.get(d.id) ?? null,
        };
        lessonMap.set(d.id, entry);
      }
      if (!entry.klassTitles.includes(lp.klass.title)) {
        entry.klassTitles.push(lp.klass.title);
      }
    }

    const schoolIds = await getShiftSchoolIds(scope.schoolId);
    const teacherAssignments = await prisma.teacherAssignment.findMany({
      where: {
        schoolId: { in: schoolIds },
        academicYearId: scope.academicYearId,
        isActive: true,
      },
      include: {
        teacher: {
          select: { id: true, firstName: true, lastName: true, nationalCode: true },
        },
        school: { select: { id: true, title: true } },
      },
      orderBy: [{ teacher: { lastName: "asc" } }, { teacher: { firstName: "asc" } }],
    });

    const teacherMap = new Map<
      string,
      { id: string; name: string; nationalCode: string; schoolTitles: string[] }
    >();
    for (const ta of teacherAssignments) {
      let entry = teacherMap.get(ta.teacher.id);
      if (!entry) {
        entry = {
          id: ta.teacher.id,
          name: `${ta.teacher.firstName} ${ta.teacher.lastName}`.trim(),
          nationalCode: ta.teacher.nationalCode,
          schoolTitles: [],
        };
        teacherMap.set(ta.teacher.id, entry);
      }
      if (!entry.schoolTitles.includes(ta.school.title)) {
        entry.schoolTitles.push(ta.school.title);
      }
    }

    return success({
      period: {
        id: period.id,
        title: period.title,
        mode: period.onlineExamMode,
        hasOnlineExam: period.hasOnlineExam,
      },
      lessons: Array.from(lessonMap.values()).sort((a, b) => {
        if (a.payeId !== b.payeId) return a.payeId - b.payeId;
        return a.title.localeCompare(b.title, "fa");
      }),
      teachers: Array.from(teacherMap.values()),
    });
  } catch (err) {
    console.error("getDesignDelegationData error:", err);
    return error("خطا در دریافت اطلاعات تفویض طراحی");
  }
}

export async function saveDesignDelegationAssignments(
  gradePeriodId: string,
  assignments: { darsPayeReshtehId: string; teacherId: string | null }[],
) {
  const scope = await getScope(PERMISSIONS.MANAGE_GRADE_PERIODS);
  if (isScopeError(scope)) return error(scope.error);

  if (!Array.isArray(assignments)) return error("داده نامعتبر است");

  try {
    const period = await prisma.gradePeriod.findFirst({
      where: {
        id: gradePeriodId,
        schoolId: scope.schoolId,
        academicYearId: scope.academicYearId,
      },
      include: {
        lessonPeriods: {
          select: { darsPayeReshtehId: true },
          distinct: ["darsPayeReshtehId"],
        },
      },
    });
    if (!period) return error("دوره یافت نشد");

    const validLessonIds = new Set(
      period.lessonPeriods.map((lp) => lp.darsPayeReshtehId),
    );
    const schoolIds = await getShiftSchoolIds(scope.schoolId);
    const eligibleTeacherIds = new Set(
      (
        await prisma.teacherAssignment.findMany({
          where: {
            schoolId: { in: schoolIds },
            academicYearId: scope.academicYearId,
            isActive: true,
          },
          select: { teacherId: true },
        })
      ).map((ta) => ta.teacherId),
    );

    for (const item of assignments) {
      if (!item || !validLessonIds.has(item.darsPayeReshtehId)) {
        return error("برخی از دروس انتخاب‌شده در این دوره وجود ندارند");
      }
      if (item.teacherId && !eligibleTeacherIds.has(item.teacherId)) {
        return error("معلم انتخاب‌شده در این مدرسه/سال تحصیلی فعال نیست");
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const item of assignments) {
        if (!item.teacherId) {
          await tx.examDesignAssignment.deleteMany({
            where: {
              gradePeriodId,
              darsPayeReshtehId: item.darsPayeReshtehId,
            },
          });
        } else {
          await tx.examDesignAssignment.upsert({
            where: {
              gradePeriodId_darsPayeReshtehId: {
                gradePeriodId,
                darsPayeReshtehId: item.darsPayeReshtehId,
              },
            },
            update: {
              teacherId: item.teacherId,
              lastEditedByUsername: scope.username,
            },
            create: {
              gradePeriodId,
              darsPayeReshtehId: item.darsPayeReshtehId,
              teacherId: item.teacherId,
              lastEditedByUsername: scope.username,
            },
          });
        }
      }
    });

    revalidatePath(MANAGER_PERIODS_ROUTE);
    revalidatePath(`${MANAGER_PERIODS_ROUTE}/${gradePeriodId}/online-exam`);
    revalidatePath("/teacher");
    return success({ saved: assignments.length });
  } catch (err) {
    console.error("saveDesignDelegationAssignments error:", err);
    return error("خطا در ذخیره تفویض طراحی سوال");
  }
}

// ==========================================
// معلم: طراحی آزمون‌های تفویض‌شده
// ==========================================

export async function getTeacherDesignAssignments(schoolId: number) {
  const ctx = await getTeacherContext(schoolId);
  if (ctx.status === "error") return error(ctx.error);

  try {
    const schoolIds = await getShiftSchoolIds(schoolId);
    const assignments = await prisma.examDesignAssignment.findMany({
      where: {
        teacherId: ctx.teacher.id,
        gradePeriod: {
          schoolId: { in: schoolIds },
          academicYearId: ctx.assignment.academicYearId,
        },
      },
      include: {
        gradePeriod: {
          select: {
            id: true,
            title: true,
            onlineExamMode: true,
            hasOnlineExam: true,
            schoolId: true,
          },
        },
        darsPayeReshteh: {
          include: {
            reshtehTadris: { select: { title: true } },
            paye: { select: { title: true } },
            reshtehTahsili: { select: { title: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const items = await Promise.all(
      assignments.map(async (a) => {
        const lesson = a.darsPayeReshteh;
        const period = a.gradePeriod;

        const klassIds = Array.from(
          new Set(
            (
              await prisma.gradePeriodLesson.findMany({
                where: {
                  gradePeriodId: period.id,
                  darsPayeReshtehId: lesson.id,
                },
                select: { klassId: true },
              })
            ).map((lp) => lp.klassId),
          ),
        );
        const klassTitles = klassIds.length
          ? (
              await prisma.klass.findMany({
                where: { id: { in: klassIds } },
                select: { title: true },
              })
            ).map((k) => k.title)
          : [];

        const exam =
          period.onlineExamMode === "COLLECTIVE"
            ? await prisma.onlineExam.findFirst({
                where: {
                  gradePeriodId: period.id,
                  mode: "COLLECTIVE",
                  payeId: lesson.payeId,
                  reshtehTahsiliId: lesson.reshtehTahsiliId,
                },
                select: {
                  id: true,
                  startAt: true,
                  endAt: true,
                  durationMinutes: true,
                  isActive: true,
                  questions: {
                    where: { darsPayeReshtehId: lesson.id },
                    select: { id: true },
                  },
                },
              })
            : await prisma.onlineExam.findFirst({
                where: {
                  gradePeriodId: period.id,
                  mode: "SEPARATE",
                  darsPayeReshtehId: lesson.id,
                },
                select: {
                  id: true,
                  startAt: true,
                  endAt: true,
                  durationMinutes: true,
                  isActive: true,
                  questions: {
                    where: { darsPayeReshtehId: lesson.id },
                    select: { id: true },
                  },
                },
              });

        return {
          id: a.id,
          periodId: period.id,
          periodTitle: period.title,
          mode: period.onlineExamMode,
          hasOnlineExam: period.hasOnlineExam,
          lessonId: lesson.id,
          lessonTitle: lesson.reshtehTadris.title,
          payeId: lesson.payeId,
          payeTitle: lesson.paye.title,
          reshtehTahsiliId: lesson.reshtehTahsiliId,
          reshtehTitle: lesson.reshtehTahsili.title,
          klassTitles,
          examId: exam?.id ?? null,
          questionsCount: exam?.questions.length ?? 0,
          startAt: exam?.startAt.toISOString() ?? null,
          endAt: exam?.endAt.toISOString() ?? null,
          durationMinutes: exam?.durationMinutes ?? null,
          isActive: exam?.isActive ?? null,
        };
      }),
    );

    return success({ items });
  } catch (err) {
    console.error("getTeacherDesignAssignments error:", err);
    return error("خطا در دریافت آزمون‌های تفویض‌شده");
  }
}

export async function getTeacherExamDesignData(
  periodId: string,
  darsPayeReshtehId: string,
) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return error("ابتدا وارد حساب کاربری شوید");

  try {
    const assignment = await prisma.examDesignAssignment.findUnique({
      where: {
        gradePeriodId_darsPayeReshtehId: {
          gradePeriodId: periodId,
          darsPayeReshtehId,
        },
      },
      include: {
        gradePeriod: {
          include: {
            school: { select: { id: true, title: true } },
            lessonPeriods: {
              where: { darsPayeReshtehId },
              include: { klass: { select: { id: true, title: true } } },
            },
          },
        },
        darsPayeReshteh: {
          include: {
            reshtehTadris: { select: { title: true } },
            paye: { select: { id: true, title: true } },
            reshtehTahsili: { select: { id: true, title: true } },
          },
        },
      },
    });

    if (!assignment || assignment.teacherId !== teacher.id) {
      return error("این آزمون برای شما تفویض نشده است");
    }
    const period = assignment.gradePeriod;
    if (!period.hasOnlineExam) {
      return error("برای این دوره آزمون آنلاین فعال نشده است");
    }
    const periodSchoolIds = await getShiftSchoolIds(period.schoolId);
    const activeAssignment = await prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYearId: period.academicYearId,
        schoolId: { in: periodSchoolIds },
      },
      select: { id: true },
    });
    if (!activeAssignment) {
      return error("شما به این مدرسه دسترسی ندارید");
    }

    const lesson = assignment.darsPayeReshteh;
    const klassTitles = Array.from(
      new Set(period.lessonPeriods.map((lp) => lp.klass.title)),
    );

    const exam =
      period.onlineExamMode === "COLLECTIVE"
        ? await prisma.onlineExam.findFirst({
            where: {
              gradePeriodId: period.id,
              mode: "COLLECTIVE",
              payeId: lesson.payeId,
              reshtehTahsiliId: lesson.reshtehTahsiliId,
            },
            include: {
              questions: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] },
            },
          })
        : await prisma.onlineExam.findFirst({
            where: {
              gradePeriodId: period.id,
              mode: "SEPARATE",
              darsPayeReshtehId: lesson.id,
            },
            include: {
              questions: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] },
            },
          });

    const lessonQuestions = (exam?.questions ?? []).filter(
      (q) => q.darsPayeReshtehId === lesson.id,
    );

    return success({
      period: {
        id: period.id,
        title: period.title,
        mode: period.onlineExamMode,
        schoolId: period.schoolId,
        schoolTitle: period.school.title,
      },
      lesson: {
        id: lesson.id,
        title: lesson.reshtehTadris.title,
        payeId: lesson.paye.id,
        payeTitle: lesson.paye.title,
        reshtehTahsiliId: lesson.reshtehTahsili.id,
        reshtehTitle: lesson.reshtehTahsili.title,
        klassTitles,
      },
      exam: exam
        ? {
            id: exam.id,
            startAt: exam.startAt.toISOString(),
            endAt: exam.endAt.toISOString(),
            durationMinutes: exam.durationMinutes,
            isActive: exam.isActive,
            questions: lessonQuestions.map((q) => ({
              id: q.id,
              darsPayeReshtehId: q.darsPayeReshtehId,
              type: q.type,
              text: q.text,
              textHtml: q.textHtml,
              options: Array.isArray(q.options) ? (q.options as string[]) : [],
              optionsHtml: Array.isArray(q.optionsHtml)
                ? (q.optionsHtml as string[])
                : [],
              correctOption: q.correctOption,
              imageData: q.imageData,
              answerText: q.answerText,
              answerHtml: q.answerHtml,
              score: q.score,
            })),
          }
        : null,
    });
  } catch (err) {
    console.error("getTeacherExamDesignData error:", err);
    return error("خطا در دریافت اطلاعات طراحی");
  }
}

export async function saveTeacherExamDesign(
  periodId: string,
  darsPayeReshtehId: string,
  input: {
    startAt: string;
    endAt: string;
    durationMinutes: number;
    isActive: boolean;
    questions: ExamQuestionInput[];
    schoolId?: number;
  },
) {
  const teacher = await getCurrentTeacher();
  if (!teacher) return error("ابتدا وارد حساب کاربری شوید");

  try {
    const assignment = await prisma.examDesignAssignment.findUnique({
      where: {
        gradePeriodId_darsPayeReshtehId: {
          gradePeriodId: periodId,
          darsPayeReshtehId,
        },
      },
      include: {
        gradePeriod: {
          include: {
            lessonPeriods: {
              where: { darsPayeReshtehId },
              select: { klassId: true },
            },
          },
        },
        darsPayeReshteh: {
          select: { payeId: true, reshtehTahsiliId: true },
        },
      },
    });

    if (!assignment || assignment.teacherId !== teacher.id) {
      return error("این آزمون برای شما تفویض نشده است");
    }
    const period = assignment.gradePeriod;
    if (!period.hasOnlineExam) {
      return error("برای این دوره آزمون آنلاین فعال نشده است");
    }
    const periodSchoolIds = await getShiftSchoolIds(period.schoolId);
    const activeAssignment = await prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYearId: period.academicYearId,
        schoolId: { in: periodSchoolIds },
      },
      select: { id: true },
    });
    if (!activeAssignment) {
      return error("شما به این مدرسه دسترسی ندارید");
    }

    const schedule = prepareSchedule(input);
    const questions = prepareQuestions(darsPayeReshtehId, input.questions);
    const lesson = assignment.darsPayeReshteh;
    const username = teacher.firstName
      ? `${teacher.firstName} ${teacher.lastName}`.trim()
      : teacher.id;

    await prisma.$transaction(async (tx) => {
      if (period.onlineExamMode === "COLLECTIVE") {
        const exam = await tx.onlineExam.findFirst({
          where: {
            gradePeriodId: period.id,
            mode: "COLLECTIVE",
            payeId: lesson.payeId,
            reshtehTahsiliId: lesson.reshtehTahsiliId,
          },
        });

        if (exam) {
          const attemptsCount = await tx.onlineExamAttempt.count({
            where: { onlineExamId: exam.id },
          });
          if (attemptsCount > 0) {
            throw new Error(
              "امکان ویرایش طراحی پس از شروع آزمون توسط دانش‌آموزان وجود ندارد. برای ویرایش، مدیر باید از صفحه «دوره‌های ثبت نمره» گزینه «پاک کردن نمرات دوره» را اجرا کند.",
            );
          }
          await tx.onlineExam.update({
            where: { id: exam.id },
            data: {
              startAt: schedule.startAt,
              endAt: schedule.endAt,
              durationMinutes: schedule.durationMinutes,
              isActive: input.isActive !== false,
              designerTeacherId: teacher.id,
              lastEditedByUsername: username,
            },
          });
          const others = await tx.onlineExamQuestion.aggregate({
            where: {
              onlineExamId: exam.id,
              darsPayeReshtehId: { not: darsPayeReshtehId },
            },
            _max: { order: true },
          });
          const startOrder = (others._max.order ?? -1) + 1;
          await tx.onlineExamQuestion.deleteMany({
            where: {
              onlineExamId: exam.id,
              darsPayeReshtehId,
            },
          });
          await tx.onlineExamQuestion.createMany({
            data: questions.map((q, idx) => ({
              ...q,
              order: startOrder + idx,
              onlineExamId: exam.id,
              options: q.options ?? undefined,
              optionsHtml: q.optionsHtml ?? undefined,
            })),
          });
        } else {
          const created = await tx.onlineExam.create({
            data: {
              gradePeriodId: period.id,
              mode: "COLLECTIVE",
              payeId: lesson.payeId,
              reshtehTahsiliId: lesson.reshtehTahsiliId,
              startAt: schedule.startAt,
              endAt: schedule.endAt,
              durationMinutes: schedule.durationMinutes,
              isActive: input.isActive !== false,
              designerTeacherId: teacher.id,
              lastEditedByUsername: username,
            },
          });
          await tx.onlineExamQuestion.createMany({
            data: questions.map((q) => ({
              ...q,
              onlineExamId: created.id,
              options: q.options ?? undefined,
              optionsHtml: q.optionsHtml ?? undefined,
            })),
          });
        }
      } else {
        const klassIds = Array.from(
          new Set(period.lessonPeriods.map((lp) => lp.klassId)),
        );
        if (klassIds.length === 0) {
          throw new Error("کلاسی برای این درس در دوره وجود ندارد");
        }

        const existingExams = await tx.onlineExam.findMany({
          where: {
            gradePeriodId: period.id,
            mode: "SEPARATE",
            darsPayeReshtehId,
            klassId: { in: klassIds },
          },
        });
        if (existingExams.length > 0) {
          const attemptsCount = await tx.onlineExamAttempt.count({
            where: { onlineExamId: { in: existingExams.map((e) => e.id) } },
          });
          if (attemptsCount > 0) {
            throw new Error(
              "امکان ویرایش طراحی پس از شروع آزمون توسط دانش‌آموزان وجود ندارد. برای ویرایش، مدیر باید از صفحه «دوره‌های ثبت نمره» گزینه «پاک کردن نمرات دوره» را اجرا کند.",
            );
          }
        }

        for (const klassId of klassIds) {
          const existing = existingExams.find((e) => e.klassId === klassId);
          if (existing) {
            await tx.onlineExam.update({
              where: { id: existing.id },
              data: {
                startAt: schedule.startAt,
                endAt: schedule.endAt,
                durationMinutes: schedule.durationMinutes,
                isActive: input.isActive !== false,
                designerTeacherId: teacher.id,
                lastEditedByUsername: username,
              },
            });
            await tx.onlineExamQuestion.deleteMany({
              where: { onlineExamId: existing.id },
            });
            await tx.onlineExamQuestion.createMany({
              data: questions.map((q) => ({
                ...q,
                onlineExamId: existing.id,
                options: q.options ?? undefined,
                optionsHtml: q.optionsHtml ?? undefined,
              })),
            });
          } else {
            const created = await tx.onlineExam.create({
              data: {
                gradePeriodId: period.id,
                mode: "SEPARATE",
                payeId: lesson.payeId,
                reshtehTahsiliId: lesson.reshtehTahsiliId,
                klassId,
                darsPayeReshtehId,
                startAt: schedule.startAt,
                endAt: schedule.endAt,
                durationMinutes: schedule.durationMinutes,
                isActive: input.isActive !== false,
                designerTeacherId: teacher.id,
                lastEditedByUsername: username,
              },
            });
            await tx.onlineExamQuestion.createMany({
              data: questions.map((q) => ({
                ...q,
                onlineExamId: created.id,
                options: q.options ?? undefined,
                optionsHtml: q.optionsHtml ?? undefined,
              })),
            });
          }
        }
      }
    });

    revalidatePath(MANAGER_PERIODS_ROUTE);
    revalidatePath(`${MANAGER_PERIODS_ROUTE}/${periodId}/online-exam`);
    if (input.schoolId) {
      revalidatePath(`/teacher/${input.schoolId}/designer`, "layout");
      revalidatePath(`/teacher/${input.schoolId}/builder`);
    }
    revalidatePath("/student");
    revalidatePath("/student/exams");
    return success({ saved: true });
  } catch (err) {
    console.error("saveTeacherExamDesign error:", err);
    if (err instanceof Error) return error(err.message || "خطا در ذخیره طراحی");
    return error("خطا در ذخیره طراحی");
  }
}

// ==========================================
// معلم: آزمون‌ساز مستقل (آزمون‌های برگزار شده توسط معلمان)
// ==========================================

export async function getTeacherExamBuilderData(schoolId: number) {
  const ctx = await getTeacherContext(schoolId);
  if (ctx.status === "error") return error(ctx.error);

  try {
    const schoolIds = await getShiftSchoolIds(schoolId);

    const classCourses = await prisma.classCourse.findMany({
      where: {
        teacherId: ctx.teacher.id,
        klass: {
          schoolId: { in: schoolIds },
          academicYearId: ctx.assignment.academicYearId,
        },
      },
      include: {
        klass: {
          include: {
            paye: { select: { id: true, title: true } },
            reshtehTahsili: { select: { id: true, title: true } },
            school: { select: { id: true, title: true } },
            _count: { select: { studentEnrollments: true } },
          },
        },
        darsPayeReshteh: {
          include: {
            reshtehTadris: { select: { id: true, title: true } },
            paye: { select: { id: true, title: true } },
            reshtehTahsili: { select: { id: true, title: true } },
          },
        },
      },
    });

    const lessonMap = new Map<
      string,
      {
        darsPayeReshtehId: string;
        title: string;
        payeId: number;
        payeTitle: string;
        reshtehTahsiliId: number;
        reshtehTitle: string;
        schools: Map<
          number,
          {
            schoolId: number;
            schoolTitle: string;
            classes: {
              klassId: string;
              klassTitle: string;
              reshtehTitle: string;
              studentsCount: number;
            }[];
          }
        >;
      }
    >();

    for (const cc of classCourses) {
      const d = cc.darsPayeReshteh;
      let entry = lessonMap.get(d.id);
      if (!entry) {
        entry = {
          darsPayeReshtehId: d.id,
          title: d.reshtehTadris.title,
          payeId: d.payeId,
          payeTitle: d.paye.title,
          reshtehTahsiliId: d.reshtehTahsiliId,
          reshtehTitle: d.reshtehTahsili.title,
          schools: new Map(),
        };
        lessonMap.set(d.id, entry);
      }
      const school = cc.klass.school;
      let schoolEntry = entry.schools.get(school.id);
      if (!schoolEntry) {
        schoolEntry = {
          schoolId: school.id,
          schoolTitle: school.title,
          classes: [],
        };
        entry.schools.set(school.id, schoolEntry);
      }
      if (!schoolEntry.classes.some((c) => c.klassId === cc.klassId)) {
        schoolEntry.classes.push({
          klassId: cc.klassId,
          klassTitle: cc.klass.title,
          reshtehTitle: cc.klass.reshtehTahsili.title,
          studentsCount: cc.klass._count.studentEnrollments,
        });
      }
    }

    return success({
      lessons: Array.from(lessonMap.values())
        .map((l) => ({
          ...l,
          schools: Array.from(l.schools.values()).map((s) => ({
            ...s,
            classes: s.classes.sort((a, b) =>
              a.klassTitle.localeCompare(b.klassTitle, "fa"),
            ),
          })),
        }))
        .sort((a, b) => {
          if (a.payeId !== b.payeId) return a.payeId - b.payeId;
          return a.title.localeCompare(b.title, "fa");
        }),
    });
  } catch (err) {
    console.error("getTeacherExamBuilderData error:", err);
    return error("خطا در دریافت اطلاعات آزمون‌ساز");
  }
}

export async function createTeacherExam(
  schoolId: number,
  input: {
    darsPayeReshtehId: string;
    klassIds: string[];
    startAt: string;
    endAt: string;
    durationMinutes: number;
    isActive: boolean;
    questions: ExamQuestionInput[];
  },
) {
  const ctx = await getTeacherContext(schoolId);
  if (ctx.status === "error") return error(ctx.error);

  try {
    if (!input || typeof input !== "object") return error("داده نامعتبر است");
    const lessonId = String(input.darsPayeReshtehId || "");
    if (!lessonId) return error("درس انتخاب نشده است");
    const klassIds = Array.isArray(input.klassIds)
      ? Array.from(new Set(input.klassIds.filter(Boolean)))
      : [];
    if (klassIds.length === 0) {
      return error("حداقل یک کلاس را انتخاب کنید");
    }

    const lesson = await prisma.darsPayeReshteh.findUnique({
      where: { id: lessonId },
      include: {
        reshtehTadris: { select: { title: true } },
        paye: { select: { title: true } },
        reshtehTahsili: { select: { title: true } },
      },
    });
    if (!lesson) return error("درس انتخاب‌شده معتبر نیست");

    const classCourses = await prisma.classCourse.findMany({
      where: {
        teacherId: ctx.teacher.id,
        darsPayeReshtehId: lessonId,
        klassId: { in: klassIds },
        klass: { academicYearId: ctx.assignment.academicYearId },
      },
      include: {
        klass: {
          include: {
            school: { select: { id: true, title: true } },
          },
        },
      },
    });

    if (classCourses.length !== klassIds.length) {
      return error(
        "برخی از کلاس‌های انتخاب‌شده در درس مورد نظر توسط شما تدریس نمی‌شوند",
      );
    }

    const allowedSchoolIds = await getShiftSchoolIds(schoolId);
    if (
      classCourses.some(
        (cc) => !allowedSchoolIds.includes(cc.klass.schoolId),
      )
    ) {
      return error(
        "برخی از کلاس‌های انتخاب‌شده متعلق به مدرسه/نوبت فعلی نیستند",
      );
    }

    for (const cc of classCourses) {
      if (
        cc.klass.payeId !== lesson.payeId ||
        cc.klass.reshtehTahsiliId !== lesson.reshtehTahsiliId
      ) {
        return error("کلاس انتخاب‌شده با پایه و رشته درس هم‌خوانی ندارد");
      }
    }

    const schedule = prepareSchedule(input);
    const questions = prepareQuestions(lessonId, input.questions);

    const academicYearIds = Array.from(
      new Set(classCourses.map((cc) => cc.klass.academicYearId)),
    );
    if (academicYearIds.length !== 1) {
      return error("کلاس‌های انتخاب‌شده باید متعلق به یک سال تحصیلی باشند");
    }

    const bySchool = new Map<number, string[]>();
    for (const cc of classCourses) {
      const schoolIdOfClass = cc.klass.schoolId;
      const list = bySchool.get(schoolIdOfClass) ?? [];
      list.push(cc.klassId);
      bySchool.set(schoolIdOfClass, list);
    }

    const username = ctx.username;

    await prisma.$transaction(async (tx) => {
      for (const [periodSchoolId, classIds] of bySchool) {
        let period = await tx.gradePeriod.findFirst({
          where: {
            schoolId: periodSchoolId,
            academicYearId: academicYearIds[0],
            isTeacherExamPeriod: true,
          },
        });
        if (!period) {
          period = await tx.gradePeriod.create({
            data: {
              title: TEACHER_EXAM_PERIOD_TITLE,
              description: "آزمون‌های آنلاین طراحی‌شده توسط معلمان",
              schoolId: periodSchoolId,
              academicYearId: academicYearIds[0],
              isActive: true,
              isVisible: false,
              hasOnlineExam: true,
              onlineExamMode: "SEPARATE",
              examType: "NORMAL",
              hasNegativeScore: false,
              isTeacherExamPeriod: true,
              lastEditedByUsername: username,
            },
          });
        }

        for (const klassId of classIds) {
          await tx.gradePeriodKlass.upsert({
            where: {
              gradePeriodId_klassId: { gradePeriodId: period.id, klassId },
            },
            update: {},
            create: { gradePeriodId: period.id, klassId },
          });
          await tx.gradePeriodLesson.upsert({
            where: {
              gradePeriodId_darsPayeReshtehId_klassId: {
                gradePeriodId: period.id,
                darsPayeReshtehId: lessonId,
                klassId,
              },
            },
            update: {},
            create: {
              gradePeriodId: period.id,
              darsPayeReshtehId: lessonId,
              klassId,
            },
          });

          const created = await tx.onlineExam.create({
            data: {
              gradePeriodId: period.id,
              mode: "SEPARATE",
              payeId: lesson.payeId,
              reshtehTahsiliId: lesson.reshtehTahsiliId,
              klassId,
              darsPayeReshtehId: lessonId,
              startAt: schedule.startAt,
              endAt: schedule.endAt,
              durationMinutes: schedule.durationMinutes,
              isActive: input.isActive !== false,
              createdByTeacherId: ctx.teacher.id,
              designerTeacherId: ctx.teacher.id,
              lastEditedByUsername: username,
            },
          });

          await tx.onlineExamQuestion.createMany({
            data: questions.map((q) => ({
              ...q,
              onlineExamId: created.id,
              options: q.options ?? undefined,
              optionsHtml: q.optionsHtml ?? undefined,
            })),
          });
        }
      }
    });

    revalidatePath(`/teacher/${schoolId}/designer`);
    revalidatePath(`/teacher/${schoolId}/exams`);
    revalidatePath("/student");
    revalidatePath("/student/exams");
    revalidatePath("/student/teacher-exams");
    return success({ created: klassIds.length });
  } catch (err) {
    console.error("createTeacherExam error:", err);
    if (err instanceof Error) return error(err.message || "خطا در ایجاد آزمون");
    return error("خطا در ایجاد آزمون");
  }
}

export async function getTeacherCreatedExams(schoolId: number) {
  const ctx = await getTeacherContext(schoolId);
  if (ctx.status === "error") return error(ctx.error);

  try {
    const assignmentSchools = await prisma.teacherAssignment.findMany({
      where: {
        teacherId: ctx.teacher.id,
        academicYearId: ctx.assignment.academicYearId,
        isActive: true,
      },
      select: { schoolId: true },
    });
    const schoolIdSet = new Set<number>();
    for (const a of assignmentSchools) {
      for (const id of await getShiftSchoolIds(a.schoolId)) {
        schoolIdSet.add(id);
      }
    }
    const schoolIds = Array.from(schoolIdSet);
    if (schoolIds.length === 0) schoolIds.push(schoolId);

    const exams = await prisma.onlineExam.findMany({
      where: {
        createdByTeacherId: ctx.teacher.id,
        gradePeriod: {
          schoolId: { in: schoolIds },
          academicYearId: ctx.assignment.academicYearId,
          isTeacherExamPeriod: true,
        },
      },
      include: {
        gradePeriod: {
          include: { school: { select: { id: true, title: true } } },
        },
        klass: { select: { id: true, title: true } },
        paye: { select: { id: true, title: true } },
        reshtehTahsili: { select: { id: true, title: true } },
        darsPayeReshteh: {
          include: { reshtehTadris: { select: { title: true } } },
        },
        questions: {
          select: { id: true, type: true, score: true },
        },
        attempts: {
          include: {
            studentEnrollment: {
              include: {
                student: {
                  select: { firstName: true, lastName: true, nationalCode: true },
                },
              },
            },
          },
          orderBy: { startedAt: "asc" },
        },
      },
      orderBy: { startAt: "desc" },
    });

    return success({
      items: exams.map((exam) => ({
        id: exam.id,
        periodId: exam.gradePeriod.id,
        periodTitle: exam.gradePeriod.title,
        schoolId: exam.gradePeriod.schoolId,
        schoolTitle: exam.gradePeriod.school.title,
        mode: exam.mode,
        payeId: exam.payeId,
        reshtehTahsiliId: exam.reshtehTahsiliId,
        klassId: exam.klassId,
        darsPayeReshtehId: exam.darsPayeReshtehId,
        title: `${exam.klass?.title ?? ""} - ${exam.darsPayeReshteh?.reshtehTadris.title ?? ""}`,
        klassTitle: exam.klass?.title ?? "",
        payeTitle: exam.paye?.title ?? "",
        reshtehTitle: exam.reshtehTahsili?.title ?? "",
        lessonTitle: exam.darsPayeReshteh?.reshtehTadris.title ?? "",
        startAt: exam.startAt.toISOString(),
        endAt: exam.endAt.toISOString(),
        durationMinutes: exam.durationMinutes,
        isActive: exam.isActive,
        questionsCount: exam.questions.length,
        totalScore: exam.questions.reduce((sum, q) => sum + q.score, 0),
        hasSubjective: exam.questions.some((q) => q.type !== "MULTIPLE_CHOICE"),
        attemptsCount: exam.attempts.length,
        submittedCount: exam.attempts.filter((a) => a.submittedAt).length,
        attempts: exam.attempts.map((a) => ({
          id: a.id,
          studentName: `${a.studentEnrollment.student.firstName} ${a.studentEnrollment.student.lastName}`,
          nationalCode: a.studentEnrollment.student.nationalCode,
          submittedAt: a.submittedAt?.toISOString() ?? null,
          totalScore: a.totalScore,
        })),
      })),
    });
  } catch (err) {
    console.error("getTeacherCreatedExams error:", err);
    return error("خطا در دریافت آزمون‌های برگزار شده");
  }
}
