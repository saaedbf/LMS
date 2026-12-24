"use server";

import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/auth-helpers";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/auth-server";
import { getCurrentContext } from "@/actions/authActions";
import { revalidatePath } from "next/cache";
import type { OnlineExamMode, OnlineQuestionType } from "@prisma/client";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

const ONLINE_EXAM_ROUTE = "/dashboard/manager/grade-periods";

// فاصله زمانی نمایش پاسخ‌ها و پاسخ تشریحی به دانش‌آموز پس از پایان آزمون
const REVIEW_DELAY_MS = 48 * 60 * 60 * 1000;

type DesignQuestion = {
  darsPayeReshtehId: string;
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

type DesignExamInput = {
  mode: OnlineExamMode;
  payeId?: number | null;
  reshtehTahsiliId?: number | null;
  klassId?: string | null;
  darsPayeReshtehId?: string | null;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  isActive: boolean;
  questions: DesignQuestion[];
};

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

async function getStudentEnrollment() {
  const context = await getCurrentContext();
  if (!context?.user || !context.schoolId || !context.academicYearId) {
    return null;
  }

  const nationalCode = context.user.email?.split("@")[0];
  if (!nationalCode) return null;

  const student = await prisma.student.findUnique({
    where: { nationalCode },
    include: {
      enrollments: {
        where: {
          schoolId: context.schoolId,
          academicYearId: context.academicYearId,
        },
        take: 1,
      },
    },
  });

  return student?.enrollments[0] || null;
}

function getExamAccessCondition(enrollment: {
  payeId: number;
  reshtehTahsiliId: number;
  klassId: string;
}) {
  return {
    OR: [
      {
        mode: "COLLECTIVE" as const,
        payeId: enrollment.payeId,
        reshtehTahsiliId: enrollment.reshtehTahsiliId,
        // دانش‌آموز باید در کلاس یکی از درس‌های همین پایه/رشته در دوره باشد
        // (حتی کلاس‌های نوبت مخالف مدرسه).
        gradePeriod: {
          lessonPeriods: {
            some: {
              klassId: enrollment.klassId,
              darsPayeReshteh: {
                payeId: enrollment.payeId,
                reshtehTahsiliId: enrollment.reshtehTahsiliId,
              },
            },
          },
        },
      },
      {
        mode: "SEPARATE" as const,
        klassId: enrollment.klassId,
      },
    ],
  };
}

function isScoreStepValid(score: number) {
  if (!Number.isFinite(score) || score <= 0) return false;
  return Math.abs(score * 4 - Math.round(score * 4)) < 1e-6;
}

async function recalcAttemptTotalScore(attemptId: string) {
  const answers = await prisma.onlineExamAnswer.findMany({
    where: { attemptId, isGraded: true },
    select: { score: true },
  });
  const total = answers.reduce((sum, a) => sum + (a.score ?? 0), 0);
  await prisma.onlineExamAttempt.update({
    where: { id: attemptId },
    data: { totalScore: Math.round(total * 100) / 100 },
  });
  return Math.round(total * 100) / 100;
}

/**
 * تبدیل نمره خام آزمون به نمره از ۲۰ بر اساس بارم کل.
 * اگر مجموع بارم ۲۰ نباشد، به صورت متناسب مقیاس می‌شود.
 */
function normalizeScoreToTwenty(earned: number, maxScore: number) {
  if (!Number.isFinite(earned) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return 0;
  }
  const normalized = (earned / maxScore) * 20;
  return Math.round(Math.min(20, Math.max(0, normalized)) * 100) / 100;
}

/**
 * نوشتن نمره آزمون آنلاین در جدول نمرات (Grade).
 * برای هر درس، زمانی که تصحیح آن درس کامل شده باشد، نمره از ۲۰ محاسبه
 * و در درسِ متناظر همان دانش‌آموز ذخیره می‌شود. آزمون‌های کاملاً تستی
 * به صورت خودکار و بدون نیاز به تصحیح معلم ثبت می‌شوند.
 */
async function syncAttemptGradesToGradeTableInternal(
  attemptId: string,
  options?: { lessonId?: string },
) {
  const attempt = await prisma.onlineExamAttempt.findUnique({
    where: { id: attemptId },
    include: {
      onlineExam: {
        include: {
          questions: {
            select: {
              id: true,
              darsPayeReshtehId: true,
              type: true,
              score: true,
            },
          },
        },
      },
      answers: {
        select: {
          questionId: true,
          isGraded: true,
          score: true,
          isCorrect: true,
        },
      },
      studentEnrollment: { select: { id: true, klassId: true } },
    },
  });

  // فقط پاسخ‌برگ‌هایی که ثبت نهایی شده‌اند در جدول نمرات نوشته می‌شوند.
  if (!attempt || !attempt.submittedAt) return;

  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]));

  const lessonIds = Array.from(
    new Set(attempt.onlineExam.questions.map((q) => q.darsPayeReshtehId)),
  ).filter((lessonId) => !options?.lessonId || lessonId === options.lessonId);

  for (const lessonId of lessonIds) {
    const questions = attempt.onlineExam.questions.filter(
      (q) => q.darsPayeReshtehId === lessonId,
    );
    if (questions.length === 0) continue;

    // هر سوال تستی خودکار تصحیح شده است. برای سوالات تشریحی، اگر پاسخی
    // ثبت نشده باشد نمره صفر قطعی است؛ ولی پاسخ ثبت‌شده باید توسط معلم
    // تصحیح شده باشد تا نمره درس نهایی شود.
    const isComplete = questions.every((q) => {
      if (q.type === "MULTIPLE_CHOICE") return true;
      const answer = answerMap.get(q.id);
      return !answer || answer.isGraded;
    });
    if (!isComplete) continue;

    const maxScore = questions.reduce((sum, q) => sum + q.score, 0);
    const earned = questions.reduce((sum, q) => {
      const answer = answerMap.get(q.id);
      if (!answer?.isGraded) return sum;
      return sum + (answer.score ?? 0);
    }, 0);

    const score = normalizeScoreToTwenty(earned, maxScore);

    const gradePeriodLesson = await prisma.gradePeriodLesson.findFirst({
      where: {
        gradePeriodId: attempt.onlineExam.gradePeriodId,
        darsPayeReshtehId: lessonId,
        klassId: attempt.studentEnrollment.klassId,
      },
      select: { id: true },
    });
    if (!gradePeriodLesson) continue;

    const allMultipleChoice = questions.every(
      (q) => q.type === "MULTIPLE_CHOICE",
    );

    let correctCount: number | null = null;
    let wrongCount: number | null = null;
    let blankCount: number | null = null;

    if (allMultipleChoice) {
      correctCount = 0;
      wrongCount = 0;
      blankCount = 0;
      for (const q of questions) {
        const answer = answerMap.get(q.id);
        if (!answer) blankCount += 1;
        else if (answer.isCorrect) correctCount += 1;
        else wrongCount += 1;
      }
    }

    await prisma.grade.upsert({
      where: {
        studentEnrollmentId_gradePeriodLessonId: {
          studentEnrollmentId: attempt.studentEnrollment.id,
          gradePeriodLessonId: gradePeriodLesson.id,
        },
      },
      update: {
        score,
        ...(allMultipleChoice
          ? { correctCount, wrongCount, blankCount }
          : {}),
        lastEditedByUsername: "online-exam",
      },
      create: {
        studentEnrollmentId: attempt.studentEnrollment.id,
        gradePeriodLessonId: gradePeriodLesson.id,
        score,
        correctCount,
        wrongCount,
        blankCount,
        lastEditedByUsername: "online-exam",
      },
    });
  }
}

async function syncAttemptGradesToGradeTable(
  attemptId: string,
  options?: { lessonId?: string },
) {
  try {
    await syncAttemptGradesToGradeTableInternal(attemptId, options);
  } catch (err) {
    // خطای ثبت نمره نباید مانع ثبت نهایی آزمون دانش‌آموز یا تصحیح معلم شود.
    console.error("syncAttemptGradesToGradeTable error:", err);
  }
}

// ==========================================
// مدیریت: دریافت و ذخیره طراحی آزمون آنلاین
// ==========================================

export async function getOnlineExamDesignData(gradePeriodId: string) {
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
        school: { select: { id: true, title: true } },
        designAssignments: {
          include: {
            teacher: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
        lessonPeriods: {
          include: {
            klass: {
              select: {
                id: true,
                title: true,
                payeId: true,
                reshtehTahsiliId: true,
                schoolId: true,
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
        },
        onlineExams: {
          include: {
            questions: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!period) return error("دوره یافت نشد");
    if (!period.hasOnlineExam) {
      return error("برای این دوره آزمون آنلاین فعال نشده است");
    }

    const assignedByLesson = new Map(
      period.designAssignments.map((a) => [
        a.darsPayeReshtehId,
        `${a.teacher.firstName} ${a.teacher.lastName}`.trim(),
      ]),
    );

    type LessonInfo = {
      id: string;
      title: string;
      payeId: number;
      payeTitle: string;
      reshtehTahsiliId: number;
      reshtehTitle: string;
      klassIds: string[];
      klassTitles: string[];
      assignedTeacherName: string | null;
    };

    // درس‌های یکتا به همراه کلاس‌هایشان
    const lessonMap = new Map<string, LessonInfo>();
    for (const lp of period.lessonPeriods) {
      const d = lp.darsPayeReshteh;
      let entry = lessonMap.get(d.id);
      if (!entry) {
        entry = {
          id: d.id,
          title: d.reshtehTadris.title,
          payeId: d.payeId,
          payeTitle: d.paye.title,
          reshtehTahsiliId: d.reshtehTahsiliId,
          reshtehTitle: d.reshtehTahsili.title,
          klassIds: [],
          klassTitles: [],
          assignedTeacherName: assignedByLesson.get(d.id) ?? null,
        };
        lessonMap.set(d.id, entry);
      }
      if (!entry.klassIds.includes(lp.klassId)) {
        entry.klassIds.push(lp.klassId);
        entry.klassTitles.push(lp.klass.title);
      }
    }

    const lessons = Array.from(lessonMap.values()).sort((a, b) => {
      if (a.payeId !== b.payeId) return a.payeId - b.payeId;
      if (a.reshtehTahsiliId !== b.reshtehTahsiliId)
        return a.reshtehTahsiliId - b.reshtehTahsiliId;
      return a.title.localeCompare(b.title, "fa");
    });

    const mapExam = (exam: (typeof period.onlineExams)[number]) => ({
      id: exam.id,
      startAt: exam.startAt.toISOString(),
      endAt: exam.endAt.toISOString(),
      durationMinutes: exam.durationMinutes,
      isActive: exam.isActive,
      questions: exam.questions.map((q) => ({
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
        order: q.order,
      })),
    });

    if (period.onlineExamMode === "COLLECTIVE") {
      const groupMap = new Map<
        string,
        {
          key: string;
          payeId: number;
          payeTitle: string;
          reshtehTahsiliId: number;
          reshtehTitle: string;
          lessonInfos: LessonInfo[];
          exam: ReturnType<typeof mapExam> | null;
        }
      >();

      for (const lesson of lessons) {
        const key = `${lesson.payeId}-${lesson.reshtehTahsiliId}`;
        let group = groupMap.get(key);
        if (!group) {
          group = {
            key,
            payeId: lesson.payeId,
            payeTitle: lesson.payeTitle,
            reshtehTahsiliId: lesson.reshtehTahsiliId,
            reshtehTitle: lesson.reshtehTitle,
            lessonInfos: [],
            exam: null,
          };
          groupMap.set(key, group);
        }
        group.lessonInfos.push(lesson);
      }

      for (const exam of period.onlineExams) {
        if (exam.mode !== "COLLECTIVE") continue;
        const group = groupMap.get(
          `${exam.payeId}-${exam.reshtehTahsiliId}`,
        );
        if (group) group.exam = mapExam(exam);
      }

      return success({
        period: {
          id: period.id,
          title: period.title,
          mode: period.onlineExamMode,
          schoolId: period.schoolId,
          schoolTitle: period.school.title,
        },
        groups: Array.from(groupMap.values()).map((g) => {
          const exam = g.exam;
          // ترتیب دروس در حالت مجموعه‌ای بر اساس ترتیب سوالات ذخیره‌شده
          // (ناشی از جابه‌جایی دستی دروس) تعیین می‌شود.
          const orderByLesson = new Map<string, number>();
          for (const q of exam?.questions ?? []) {
            if (!orderByLesson.has(q.darsPayeReshtehId)) {
              orderByLesson.set(q.darsPayeReshtehId, q.order);
            }
          }
          const lessons = [...g.lessonInfos].sort((a, b) => {
            const oa = orderByLesson.get(a.id);
            const ob = orderByLesson.get(b.id);
            if (oa !== undefined && ob !== undefined) return oa - ob;
            if (oa !== undefined) return -1;
            if (ob !== undefined) return 1;
            return a.title.localeCompare(b.title, "fa");
          });
          return {
            key: g.key,
            mode: "COLLECTIVE" as const,
            payeId: g.payeId,
            payeTitle: g.payeTitle,
            reshtehTahsiliId: g.reshtehTahsiliId,
            reshtehTitle: g.reshtehTitle,
            klassTitle: null,
            exam,
            lessons: lessons.map((l) => ({
              id: l.id,
              title: l.title,
              klassIds: l.klassIds,
              klassTitles: l.klassTitles,
              assignedTeacherName: l.assignedTeacherName,
            })),
          };
        }),
      });
    }

    // حالت جدا: برای هر کلاس و درس یک گروه
    const groups = period.lessonPeriods
      .map((lp) => {
        const d = lp.darsPayeReshteh;
        const exam = period.onlineExams.find(
          (e) =>
            e.mode === "SEPARATE" &&
            e.klassId === lp.klassId &&
            e.darsPayeReshtehId === d.id,
        );
        return {
          key: `${lp.klassId}-${d.id}`,
          mode: "SEPARATE" as const,
          payeId: d.payeId,
          payeTitle: d.paye.title,
          reshtehTahsiliId: d.reshtehTahsiliId,
          reshtehTitle: d.reshtehTahsili.title,
          klassId: lp.klassId,
          klassTitle: lp.klass.title,
          darsPayeReshtehId: d.id,
          lessonTitle: d.reshtehTadris.title,
          exam: exam ? mapExam(exam) : null,
          lessons: [
            {
              id: d.id,
              title: d.reshtehTadris.title,
              klassIds: [lp.klassId],
              klassTitles: [lp.klass.title],
              assignedTeacherName: assignedByLesson.get(d.id) ?? null,
            },
          ],
        };
      })
      .sort((a, b) => {
        if (a.payeId !== b.payeId) return a.payeId - b.payeId;
        if (a.reshtehTahsiliId !== b.reshtehTahsiliId)
          return a.reshtehTahsiliId - b.reshtehTahsiliId;
        const byKlass = a.klassTitle.localeCompare(b.klassTitle, "fa");
        if (byKlass !== 0) return byKlass;
        return a.lessonTitle.localeCompare(b.lessonTitle, "fa");
      });

    return success({
      period: {
        id: period.id,
        title: period.title,
        mode: period.onlineExamMode,
        schoolId: period.schoolId,
        schoolTitle: period.school.title,
      },
      groups,
    });
  } catch (err) {
    console.error("getOnlineExamDesignData error:", err);
    return error("خطا در دریافت اطلاعات آزمون آنلاین");
  }
}

export async function saveOnlineExamDesign(
  gradePeriodId: string,
  exams: DesignExamInput[],
) {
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
          select: {
            klassId: true,
            darsPayeReshtehId: true,
            darsPayeReshteh: {
              select: { payeId: true, reshtehTahsiliId: true },
            },
          },
        },
      },
    });

    if (!period) return error("دوره یافت نشد");
    if (!period.hasOnlineExam) {
      return error("برای این دوره آزمون آنلاین فعال نشده است");
    }

    const attemptsCount = await prisma.onlineExamAttempt.count({
      where: { onlineExam: { gradePeriodId } },
    });
    if (attemptsCount > 0) {
      return error(
        "امکان ویرایش طراحی آزمون پس از شروع آزمون توسط دانش‌آموزان وجود ندارد. برای ویرایش، ابتدا از صفحه «دوره‌های ثبت نمره» گزینه «پاک کردن نمرات دوره» را اجرا کنید.",
      );
    }

    if (!Array.isArray(exams)) return error("داده نامعتبر است");

    const validLessonKeys = new Set(
      period.lessonPeriods.map((lp) => `${lp.klassId}-${lp.darsPayeReshtehId}`),
    );
    const lessonInfoMap = new Map(
      period.lessonPeriods.map((lp) => [
        lp.darsPayeReshtehId,
        {
          payeId: lp.darsPayeReshteh.payeId,
          reshtehTahsiliId: lp.darsPayeReshteh.reshtehTahsiliId,
        },
      ]),
    );

    const prepared: {
      data: {
        gradePeriodId: string;
        mode: OnlineExamMode;
        payeId: number | null;
        reshtehTahsiliId: number | null;
        klassId: string | null;
        darsPayeReshtehId: string | null;
        startAt: Date;
        endAt: Date;
        durationMinutes: number;
        isActive: boolean;
        lastEditedByUsername: string;
      };
      questions: {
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
      }[];
    }[] = [];

    for (const exam of exams) {
      if (exam.mode !== period.onlineExamMode) {
        return error("حالت آزمون با تنظیمات دوره هم‌خوانی ندارد");
      }

      const startAt = new Date(exam.startAt);
      const endAt = new Date(exam.endAt);
      const duration = Number(exam.durationMinutes);

      if (isNaN(startAt.getTime()) || isNaN(endAt.getTime())) {
        return error("تاریخ شروع یا پایان آزمون نامعتبر است");
      }
      if (startAt >= endAt) {
        return error("تاریخ شروع آزمون باید قبل از تاریخ پایان باشد");
      }
      if (!Number.isInteger(duration) || duration <= 0) {
        return error("مدت آزمون باید عددی مثبت باشد");
      }

      let payeId: number | null = null;
      let reshtehTahsiliId: number | null = null;
      let klassId: string | null = null;
      let darsPayeReshtehId: string | null = null;

      if (exam.mode === "COLLECTIVE") {
        payeId = Number(exam.payeId);
        reshtehTahsiliId = Number(exam.reshtehTahsiliId);
        if (!payeId || !reshtehTahsiliId) {
          return error("پایه و رشته آزمون مجموعه‌ای نامعتبر است");
        }
        const hasLesson = period.lessonPeriods.some(
          (lp) =>
            lp.darsPayeReshteh.payeId === payeId &&
            lp.darsPayeReshteh.reshtehTahsiliId === reshtehTahsiliId,
        );
        if (!hasLesson) {
          return error("برای این پایه و رشته درسی در دوره وجود ندارد");
        }
      } else {
        klassId = exam.klassId ?? null;
        darsPayeReshtehId = exam.darsPayeReshtehId ?? null;
        if (
          !klassId ||
          !darsPayeReshtehId ||
          !validLessonKeys.has(`${klassId}-${darsPayeReshtehId}`)
        ) {
          return error("کلاس یا درس انتخابی در این دوره وجود ندارد");
        }
      }

      if (!Array.isArray(exam.questions)) {
        return error("سوالات آزمون نامعتبر است");
      }

      const questions = exam.questions.map((q, index) => {
        const type = q.type;
        const text = String(q.text ?? "").trim();
        if (!text) {
          throw new Error("متن سوال نمی‌تواند خالی باشد");
        }
        const score = Number(q.score);
        if (!isScoreStepValid(score)) {
          throw new Error("بارم سوال باید مضربی از ۰/۲۵ و بزرگ‌تر از صفر باشد");
        }

        const lessonInfo = lessonInfoMap.get(q.darsPayeReshtehId);
        if (!lessonInfo) {
          throw new Error("درس سوال در این دوره وجود ندارد");
        }
        if (exam.mode === "SEPARATE" && q.darsPayeReshtehId !== darsPayeReshtehId) {
          throw new Error("سوال با درس آزمون هم‌خوانی ندارد");
        }
        if (
          exam.mode === "COLLECTIVE" &&
          (lessonInfo.payeId !== payeId ||
            lessonInfo.reshtehTahsiliId !== reshtehTahsiliId)
        ) {
          throw new Error("درس سوال با پایه و رشته آزمون هم‌خوانی ندارد");
        }

        let options: string[] | null = null;
        let correctOption: number | null = null;
        const imageData =
          typeof q.imageData === "string" && q.imageData.trim().length > 0
            ? q.imageData
            : null;
        const answerText =
          typeof q.answerText === "string" && q.answerText.trim().length > 0
            ? q.answerText.trim().slice(0, 20_000)
            : null;
        const answerHtml =
          typeof q.answerHtml === "string" && q.answerHtml.trim().length > 0
            ? q.answerHtml.trim().slice(0, 2_000_000)
            : null;
        const textHtml =
          typeof q.textHtml === "string" && q.textHtml.trim().length > 0
            ? q.textHtml.trim().slice(0, 2_000_000)
            : null;
        let optionsHtml: string[] | null = null;

        if (imageData && imageData.length > 1_500_000) {
          throw new Error("حجم تصویر سوال بیش از حد مجاز است");
        }
        if (imageData && !/^data:image\//i.test(imageData)) {
          throw new Error("تصویر سوال نامعتبر است");
        }

        if (type === "MULTIPLE_CHOICE") {
          const cleanOptions = (Array.isArray(q.options) ? q.options : [])
            .map((o) => String(o ?? "").trim())
            .filter((o) => o.length > 0);
          if (cleanOptions.length < 2) {
            throw new Error("سوال چندگزینه‌ای باید حداقل دو گزینه داشته باشد");
          }
          options = cleanOptions;
          const idx = Number(q.correctOption);
          if (!Number.isInteger(idx) || idx < 0 || idx >= cleanOptions.length) {
            throw new Error("گزینه صحیح سوال چندگزینه‌ای مشخص نشده است");
          }
          correctOption = idx;

          const rawHtml = Array.isArray(q.optionsHtml) ? q.optionsHtml : [];
          if (
            rawHtml.length === cleanOptions.length &&
            rawHtml.some((o) => typeof o === "string" && o.trim())
          ) {
            optionsHtml = rawHtml.map((o) =>
              typeof o === "string" ? o.trim().slice(0, 500_000) : "",
            );
          }
        }

        return {
          darsPayeReshtehId: q.darsPayeReshtehId,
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
          order: index,
        };
      });

      prepared.push({
        data: {
          gradePeriodId,
          mode: exam.mode,
          payeId,
          reshtehTahsiliId,
          klassId,
          darsPayeReshtehId,
          startAt,
          endAt,
          durationMinutes: duration,
          isActive: exam.isActive !== false,
          lastEditedByUsername: scope.username,
        },
        questions,
      });
    }

    // جلوگیری از تکرار گروه‌های آزمون
    const seen = new Set<string>();
    for (const item of prepared) {
      const key =
        item.data.mode === "COLLECTIVE"
          ? `C-${item.data.payeId}-${item.data.reshtehTahsiliId}`
          : `S-${item.data.klassId}-${item.data.darsPayeReshtehId}`;
      if (seen.has(key)) return error("برای یک گروه بیش از یک آزمون ارسال شده است");
      seen.add(key);
    }

    await prisma.$transaction(async (tx) => {
      await tx.onlineExam.deleteMany({ where: { gradePeriodId } });

      for (const item of prepared) {
        const created = await tx.onlineExam.create({ data: item.data });
        if (item.questions.length > 0) {
          await tx.onlineExamQuestion.createMany({
            data: item.questions.map((q) => ({
              ...q,
              onlineExamId: created.id,
              options: q.options ?? undefined,
              optionsHtml: q.optionsHtml ?? undefined,
            })),
          });
        }
      }
    });

    revalidatePath(ONLINE_EXAM_ROUTE);
    revalidatePath(`${ONLINE_EXAM_ROUTE}/${gradePeriodId}/online-exam`);
    revalidatePath("/student");
    revalidatePath("/student/exams");
    return success({ count: prepared.length });
  } catch (err: any) {
    console.error("saveOnlineExamDesign error:", err);
    if (err instanceof Error) {
      return error(err.message || "خطا در ذخیره طراحی آزمون");
    }
    return error("خطا در ذخیره طراحی آزمون");
  }
}

// ==========================================
// دانش‌آموز: لیست آزمون‌ها
// ==========================================

export async function getStudentOnlineExams(options?: {
  teacherOnly?: boolean;
}) {
  const enrollment = await getStudentEnrollment();
  if (!enrollment) return success({ items: [], now: new Date().toISOString() });

  try {
    const access = getExamAccessCondition(enrollment);
    const exams = await prisma.onlineExam.findMany({
      where: {
        isActive: true,
        ...(options?.teacherOnly
          ? { createdByTeacherId: { not: null } }
          : { createdByTeacherId: null }),
        gradePeriod: {
          academicYearId: enrollment.academicYearId,
          isActive: true,
          hasOnlineExam: true,
        },
        OR: [
          ...access.OR,
          // آزمون‌هایی که دانش‌آموز قبلاً در آن شرکت کرده است، حتی اگر
          // بعداً کلاس او تغییر کرده باشد، در لیست بمانند.
          { attempts: { some: { studentEnrollmentId: enrollment.id } } },
        ],
      },
      include: {
        gradePeriod: { select: { id: true, title: true } },
        paye: { select: { title: true } },
        reshtehTahsili: { select: { title: true } },
        klass: { select: { title: true } },
        darsPayeReshteh: {
          include: { reshtehTadris: { select: { title: true } } },
        },
        questions: { select: { id: true, score: true } },
        attempts: {
          where: { studentEnrollmentId: enrollment.id },
          select: {
            id: true,
            startedAt: true,
            deadline: true,
            submittedAt: true,
            totalScore: true,
          },
        },
      },
      orderBy: { startAt: "asc" },
    });

    const now = new Date();

    // اگر زمان آزمون یا مهلت دانش‌آموز تمام شده و آزمون را ثبت نکرده باشد،
    // به صورت خودکار ثبت نهایی می‌شود تا در پنل معلم قابل تصحیح باشد.
    for (const exam of exams) {
      const attempt = exam.attempts[0];
      if (!attempt || attempt.submittedAt) continue;
      const limit = attempt.deadline ?? exam.endAt;
      if (now > limit) {
        const totalScore = await recalcAttemptTotalScore(attempt.id);
        await prisma.onlineExamAttempt.update({
          where: { id: attempt.id },
          data: { submittedAt: limit, totalScore },
        });
        attempt.submittedAt = limit;
        attempt.totalScore = totalScore;
        await syncAttemptGradesToGradeTable(attempt.id);
      }
    }

    const items = exams.map((exam) => {
      const attempt = exam.attempts[0] ?? null;
      const totalScore = exam.questions.reduce((sum, q) => sum + q.score, 0);

      let status: "upcoming" | "active" | "ended" | "submitted" | "expired" =
        "upcoming";
      if (attempt?.submittedAt) status = "submitted";
      else if (now < exam.startAt) status = "upcoming";
      else if (now > exam.endAt) status = "ended";
      else if (attempt?.deadline && now > attempt.deadline) status = "expired";
      else status = "active";

      const reviewFrom = attempt?.submittedAt
        ? new Date(
            Math.max(attempt.submittedAt.getTime(), exam.endAt.getTime()) +
              REVIEW_DELAY_MS,
          )
        : null;

      return {
        id: exam.id,
        title: exam.createdByTeacherId
          ? `${exam.klass?.title ?? ""} - ${exam.darsPayeReshteh?.reshtehTadris.title ?? ""}`
          : exam.gradePeriod.title,
        mode: exam.mode,
        isTeacherExam: !!exam.createdByTeacherId,
        startAt: exam.startAt.toISOString(),
        endAt: exam.endAt.toISOString(),
        durationMinutes: exam.durationMinutes,
        questionsCount: exam.questions.length,
        totalScore,
        status,
        reviewAvailable: !!reviewFrom && now >= reviewFrom,
        reviewFrom: reviewFrom?.toISOString() ?? null,
        groupTitle:
          exam.mode === "COLLECTIVE"
            ? `${exam.paye?.title ?? ""} - ${exam.reshtehTahsili?.title ?? ""}`
            : `${exam.klass?.title ?? ""} - ${exam.darsPayeReshteh?.reshtehTadris.title ?? ""}`,
        attempt: attempt
          ? {
              id: attempt.id,
              startedAt: attempt.startedAt.toISOString(),
              deadline: attempt.deadline?.toISOString() ?? null,
              submittedAt: attempt.submittedAt?.toISOString() ?? null,
              totalScore: attempt.totalScore,
            }
          : null,
      };
    });

    return success({ items, now: now.toISOString() });
  } catch (err) {
    console.error("getStudentOnlineExams error:", err);
    return error("خطا در دریافت آزمون‌ها");
  }
}

async function getAccessibleExamForStudent(examId: string) {
  const enrollment = await getStudentEnrollment();
  if (!enrollment) {
    return { status: "error" as const, error: "ثبت‌نام دانش‌آموز یافت نشد" };
  }

  const exam = await prisma.onlineExam.findFirst({
    where: {
      id: examId,
      isActive: true,
      gradePeriod: {
        academicYearId: enrollment.academicYearId,
        isActive: true,
        hasOnlineExam: true,
      },
      ...getExamAccessCondition(enrollment),
    },
    include: {
      gradePeriod: { select: { title: true } },
      questions: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: {
          darsPayeReshteh: {
            include: { reshtehTadris: { select: { title: true } } },
          },
        },
      },
      attempts: {
        where: { studentEnrollmentId: enrollment.id },
      },
    },
  });

  if (!exam) {
    return {
      status: "error" as const,
      error: "آزمون یافت نشد یا برای شما مجاز نیست",
    };
  }
  return { status: "success" as const, enrollment, exam };
}

export async function startOrResumeStudentExam(examId: string) {
  const access = await getAccessibleExamForStudent(examId);
  if (access.status === "error") return error(access.error);

  const { enrollment, exam } = access;
  const now = new Date();

  if (now < exam.startAt) {
    return error("زمان شروع این آزمون فرا نرسیده است");
  }
  if (now > exam.endAt) {
    // اگر آزمون تمام شده، اجازه ورود نمی‌دهیم مگر پاسخ‌ها قبلاً ثبت شده باشد.
    return error("زمان این آزمون به پایان رسیده است");
  }

  let attempt = exam.attempts[0] ?? null;

  if (!attempt) {
    const deadlineMs = Math.min(
      now.getTime() + exam.durationMinutes * 60 * 1000,
      exam.endAt.getTime(),
    );
    attempt = await prisma.onlineExamAttempt.create({
      data: {
        onlineExamId: exam.id,
        studentEnrollmentId: enrollment.id,
        startedAt: now,
        deadline: new Date(deadlineMs),
      },
    });
  } else if (attempt.submittedAt) {
    const totalScore = await recalcAttemptTotalScore(attempt.id);
    // پاسخ‌های صحیح را برای نمایش نتیجه (فقط بارم، بدون کلید) برمی‌گردانیم.
    return success({
      exam: {
        id: exam.id,
        title: exam.gradePeriod.title,
        mode: exam.mode,
        startAt: exam.startAt.toISOString(),
        endAt: exam.endAt.toISOString(),
        durationMinutes: exam.durationMinutes,
      },
      attempt: {
        id: attempt.id,
        startedAt: attempt.startedAt.toISOString(),
        deadline: attempt.deadline?.toISOString() ?? null,
        submittedAt: attempt.submittedAt.toISOString(),
        currentQuestionIndex: attempt.currentQuestionIndex,
        totalScore,
      },
      questions: [],
      submitted: true,
    });
  } else if (attempt.deadline && now > attempt.deadline) {
    await prisma.onlineExamAttempt.update({
      where: { id: attempt.id },
      data: { submittedAt: attempt.deadline },
    });
    const totalScore = await recalcAttemptTotalScore(attempt.id);
    await syncAttemptGradesToGradeTable(attempt.id);
    return error(
      `زمان آزمون شما به پایان رسیده است. نمره فعلی: ${totalScore}`,
    );
  }

  const savedAnswers = await prisma.onlineExamAnswer.findMany({
    where: { attemptId: attempt.id },
    select: {
      questionId: true,
      selectedOption: true,
      textAnswer: true,
      imageData: true,
    },
  });
  const answerMap = new Map(savedAnswers.map((a) => [a.questionId, a]));

  return success({
    exam: {
      id: exam.id,
      title: exam.gradePeriod.title,
      mode: exam.mode,
      startAt: exam.startAt.toISOString(),
      endAt: exam.endAt.toISOString(),
      durationMinutes: exam.durationMinutes,
    },
    attempt: {
      id: attempt.id,
      startedAt: attempt.startedAt.toISOString(),
      deadline: attempt.deadline?.toISOString() ?? null,
      submittedAt: null,
      currentQuestionIndex: attempt.currentQuestionIndex,
      totalScore: attempt.totalScore,
    },
    questions: exam.questions.map((q) => {
      const saved = answerMap.get(q.id);
      return {
        id: q.id,
        type: q.type,
        text: q.text,
        textHtml: q.textHtml,
        options: Array.isArray(q.options) ? (q.options as string[]) : [],
        optionsHtml: Array.isArray(q.optionsHtml)
          ? (q.optionsHtml as string[])
          : [],
        imageData: q.imageData,
        score: q.score,
        lessonTitle: q.darsPayeReshteh.reshtehTadris.title,
        // ⬅️ correctOption عمداً ارسال نمی‌شود
        savedAnswer: saved
          ? {
              selectedOption: saved.selectedOption,
              textAnswer: saved.textAnswer,
              imageData: saved.imageData,
            }
          : null,
      };
    }),
    submitted: false,
  });
}

type SaveAnswerInput = {
  examId: string;
  questionId: string;
  selectedOption?: number | null;
  textAnswer?: string | null;
  imageData?: string | null;
  currentQuestionIndex?: number;
};

export async function saveStudentExamAnswer(input: SaveAnswerInput) {
  const access = await getAccessibleExamForStudent(input.examId);
  if (access.status === "error") return error(access.error);

  const { enrollment, exam } = access;
  const now = new Date();

  if (now > exam.endAt) return error("زمان آزمون به پایان رسیده است");

  const attempt = await prisma.onlineExamAttempt.findUnique({
    where: {
      onlineExamId_studentEnrollmentId: {
        onlineExamId: exam.id,
        studentEnrollmentId: enrollment.id,
      },
    },
  });

  if (!attempt) return error("ابتدا آزمون را شروع کنید");
  if (attempt.submittedAt) return error("این آزمون ثبت نهایی شده است");
  if (attempt.deadline && now > attempt.deadline) {
    return error("زمان پاسخ‌دهی شما به پایان رسیده است");
  }

  const question = exam.questions.find((q) => q.id === input.questionId);
  if (!question) return error("سوال یافت نشد");

  let selectedOption: number | null = null;
  let textAnswer: string | null = null;
  let imageData: string | null = null;
  let isCorrect: boolean | null = null;
  let score: number | null = null;
  let isGraded = false;

  if (question.type === "MULTIPLE_CHOICE") {
    const options = Array.isArray(question.options)
      ? (question.options as string[])
      : [];
    if (
      input.selectedOption === null ||
      input.selectedOption === undefined ||
      !Number.isInteger(input.selectedOption) ||
      input.selectedOption < 0 ||
      input.selectedOption >= options.length
    ) {
      // پاک کردن پاسخ
      await prisma.onlineExamAnswer.deleteMany({
        where: { attemptId: attempt.id, questionId: question.id },
      });
      const totalScore = await recalcAttemptTotalScore(attempt.id);
      return success({ totalScore, saved: true });
    }
    selectedOption = input.selectedOption;
    isCorrect = selectedOption === question.correctOption;
    score = isCorrect ? question.score : 0;
    isGraded = true;
  } else if (question.type === "PHOTO") {
    imageData = input.imageData ?? null;
    if (imageData && imageData.length > 1_200_000) {
      return error("حجم تصویر بیش از حد مجاز است");
    }
    // برای سوالات تشریحی/عکس/جای خالی، پاسخ ذخیره می‌شود اما تصحیح دستی است
    textAnswer = input.textAnswer ?? null;
  } else {
    textAnswer = input.textAnswer ?? null;
  }

  const isEmpty =
    (question.type === "MULTIPLE_CHOICE"
      ? selectedOption === null
      : question.type === "PHOTO"
        ? !imageData
        : !textAnswer || textAnswer.trim().length === 0);

  if (isEmpty && question.type !== "MULTIPLE_CHOICE") {
    await prisma.onlineExamAnswer.deleteMany({
      where: { attemptId: attempt.id, questionId: question.id },
    });
    const totalScore = await recalcAttemptTotalScore(attempt.id);
    return success({ totalScore, saved: true });
  }

  await prisma.onlineExamAnswer.upsert({
    where: {
      attemptId_questionId: {
        attemptId: attempt.id,
        questionId: question.id,
      },
    },
    update: {
      selectedOption,
      textAnswer,
      imageData,
      isCorrect,
      score,
      isGraded,
    },
    create: {
      attemptId: attempt.id,
      questionId: question.id,
      selectedOption,
      textAnswer,
      imageData,
      isCorrect,
      score,
      isGraded,
    },
  });

  if (
    typeof input.currentQuestionIndex === "number" &&
    Number.isInteger(input.currentQuestionIndex) &&
    input.currentQuestionIndex >= 0
  ) {
    await prisma.onlineExamAttempt.update({
      where: { id: attempt.id },
      data: { currentQuestionIndex: input.currentQuestionIndex },
    });
  }

  const totalScore = await recalcAttemptTotalScore(attempt.id);
  return success({ totalScore, saved: true });
}

export async function saveStudentExamProgress(
  examId: string,
  currentQuestionIndex: number,
) {
  const access = await getAccessibleExamForStudent(examId);
  if (access.status === "error") return error(access.error);
  const { enrollment, exam } = access;

  if (!Number.isInteger(currentQuestionIndex) || currentQuestionIndex < 0) {
    return error("شماره سوال نامعتبر است");
  }

  const attempt = await prisma.onlineExamAttempt.findUnique({
    where: {
      onlineExamId_studentEnrollmentId: {
        onlineExamId: exam.id,
        studentEnrollmentId: enrollment.id,
      },
    },
    select: { id: true, submittedAt: true },
  });

  if (!attempt || attempt.submittedAt) return error("آزمون فعال نیست");

  await prisma.onlineExamAttempt.update({
    where: { id: attempt.id },
    data: { currentQuestionIndex },
  });

  return success({ saved: true });
}

export async function submitStudentExam(examId: string) {
  const access = await getAccessibleExamForStudent(examId);
  if (access.status === "error") return error(access.error);
  const { enrollment, exam } = access;

  const attempt = await prisma.onlineExamAttempt.findUnique({
    where: {
      onlineExamId_studentEnrollmentId: {
        onlineExamId: exam.id,
        studentEnrollmentId: enrollment.id,
      },
    },
  });

  if (!attempt) return error("آزمون شروع نشده است");
  if (attempt.submittedAt) {
    const totalScore = await recalcAttemptTotalScore(attempt.id);
    return success({ totalScore, submittedAt: attempt.submittedAt.toISOString() });
  }

  const now = new Date();
  const submittedAt =
    attempt.deadline && now > attempt.deadline ? attempt.deadline : now;

  await prisma.onlineExamAttempt.update({
    where: { id: attempt.id },
    data: { submittedAt },
  });

  const totalScore = await recalcAttemptTotalScore(attempt.id);

  // ثبت خودکار نمره آزمون در جدول نمرات (برای دروسی که تصحیحشان کامل است)
  await syncAttemptGradesToGradeTable(attempt.id);

  revalidatePath("/student/exams");
  revalidatePath("/teacher", "layout");
  return success({ totalScore, submittedAt: submittedAt.toISOString() });
}

// ==========================================
// معلم: لیست آزمون‌ها و تصحیح
// ==========================================

type TeacherCourse = {
  klassId: string;
  darsPayeReshtehId: string;
  payeId: number;
  reshtehTahsiliId: number;
};

async function getTeacherContext(schoolId: number) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { status: "error" as const, error: "ابتدا وارد حساب کاربری شوید" };
  }

  const assignment = await prisma.teacherAssignment.findFirst({
    where: {
      teacher: { userId: currentUser.id },
      schoolId,
      isActive: true,
    },
  });
  if (!assignment) {
    return { status: "error" as const, error: "شما به این مدرسه دسترسی ندارید" };
  }

  const teacher = await prisma.teacher.findFirst({
    where: { userId: currentUser.id },
  });
  if (!teacher) {
    return { status: "error" as const, error: "پروفایل معلم یافت نشد" };
  }

  const schoolIds = await getShiftSchoolIds(schoolId);
  const classCourses = await prisma.classCourse.findMany({
    where: {
      teacherId: teacher.id,
      klass: {
        schoolId: { in: schoolIds },
        academicYearId: assignment.academicYearId,
      },
    },
    select: {
      klassId: true,
      darsPayeReshtehId: true,
      klass: { select: { payeId: true, reshtehTahsiliId: true } },
    },
  });

  const courses: TeacherCourse[] = classCourses.map((cc) => ({
    klassId: cc.klassId,
    darsPayeReshtehId: cc.darsPayeReshtehId,
    payeId: cc.klass.payeId,
    reshtehTahsiliId: cc.klass.reshtehTahsiliId,
  }));

  return {
    status: "success" as const,
    currentUser,
    assignment,
    teacher,
    courses,
    schoolIds,
  };
}

export async function getTeacherOnlineExams(schoolId: number) {
  const ctx = await getTeacherContext(schoolId);
  if (ctx.status === "error") return error(ctx.error);

  try {
    const exams = await prisma.onlineExam.findMany({
      where: {
        gradePeriod: {
          schoolId: { in: ctx.schoolIds },
          academicYearId: ctx.assignment.academicYearId,
          isActive: true,
          hasOnlineExam: true,
        },
      },
      include: {
        gradePeriod: { select: { id: true, title: true } },
        paye: { select: { title: true } },
        reshtehTahsili: { select: { title: true } },
        klass: { select: { title: true } },
        darsPayeReshteh: {
          include: { reshtehTadris: { select: { title: true } } },
        },
        questions: {
          select: {
            darsPayeReshtehId: true,
            type: true,
            darsPayeReshteh: {
              select: { reshtehTadris: { select: { title: true } } },
            },
          },
        },
        attempts: {
          select: { id: true, submittedAt: true, deadline: true },
        },
      },
      orderBy: { startAt: "desc" },
    });

    // بستن خودکار آزمون‌هایی که مهلتشان تمام شده تا نمره تستی در جدول نمرات ثبت شود.
    const now = new Date();
    for (const exam of exams) {
      for (const attempt of exam.attempts) {
        if (attempt.submittedAt) continue;
        const limit = attempt.deadline ?? exam.endAt;
        if (now <= limit) continue;
        const totalScore = await recalcAttemptTotalScore(attempt.id);
        await prisma.onlineExamAttempt.update({
          where: { id: attempt.id },
          data: { submittedAt: limit, totalScore },
        });
        attempt.submittedAt = limit;
        await syncAttemptGradesToGradeTable(attempt.id);
      }
    }

    const items = exams
      .map((exam) => {
        const teacherLessonIds = new Set(
          ctx.courses
            .filter((c) =>
              exam.mode === "SEPARATE"
                ? c.klassId === exam.klassId &&
                  c.darsPayeReshtehId === exam.darsPayeReshtehId
                : c.payeId === exam.payeId &&
                  c.reshtehTahsiliId === exam.reshtehTahsiliId,
            )
            .map((c) => c.darsPayeReshtehId),
        );

        const accessible =
          teacherLessonIds.size > 0 &&
          exam.questions.some((q) => teacherLessonIds.has(q.darsPayeReshtehId));

        // آزمون باید حداقل یک سوال غیرتستی در دروسِ خود معلم داشته باشد؛
        // آزمون‌های کاملاً تستی خودکار تصحیح می‌شوند و در «تصحیح اوراق» نمی‌آیند.
        const hasSubjective = exam.questions.some(
          (q) =>
            q.type !== "MULTIPLE_CHOICE" &&
            teacherLessonIds.has(q.darsPayeReshtehId),
        );

        if (!accessible || !hasSubjective) return null;

        return {
          id: exam.id,
          periodId: exam.gradePeriod.id,
          periodTitle: exam.gradePeriod.title,
          mode: exam.mode,
          title:
            exam.mode === "COLLECTIVE"
              ? `${exam.paye?.title ?? ""} - ${exam.reshtehTahsili?.title ?? ""}`
              : `${exam.klass?.title ?? ""} - ${exam.darsPayeReshteh?.reshtehTadris.title ?? ""}`,
          startAt: exam.startAt.toISOString(),
          endAt: exam.endAt.toISOString(),
          durationMinutes: exam.durationMinutes,
          questionsCount: exam.questions.length,
          lessonTitles: Array.from(
            new Set(
              exam.questions
                .filter((q) => teacherLessonIds.has(q.darsPayeReshtehId))
                .map((q) => q.darsPayeReshteh.reshtehTadris.title),
            ),
          ),
          attemptsCount: exam.attempts.length,
          submittedCount: exam.attempts.filter((a) => a.submittedAt).length,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return success({ items });
  } catch (err) {
    console.error("getTeacherOnlineExams error:", err);
    return error("خطا در دریافت آزمون‌ها");
  }
}

async function getExamWithTeacherAccess(schoolId: number, examId: string) {
  const ctx = await getTeacherContext(schoolId);
  if (ctx.status === "error") {
    return { status: "error" as const, error: ctx.error };
  }

  const exam = await prisma.onlineExam.findFirst({
    where: {
      id: examId,
      gradePeriod: {
        schoolId: { in: ctx.schoolIds },
        academicYearId: ctx.assignment.academicYearId,
      },
    },
    include: {
      gradePeriod: { select: { id: true, title: true } },
      paye: { select: { title: true } },
      reshtehTahsili: { select: { title: true } },
      klass: { select: { id: true, title: true } },
      darsPayeReshteh: {
        include: { reshtehTadris: { select: { title: true } } },
      },
      questions: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: {
          darsPayeReshteh: {
            include: { reshtehTadris: { select: { title: true } } },
          },
        },
      },
      attempts: {
        include: {
          studentEnrollment: {
            include: {
              student: {
                select: {
                  firstName: true,
                  lastName: true,
                  nationalCode: true,
                },
              },
              klass: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { startedAt: "asc" },
      },
    },
  });

  if (!exam) return { status: "error" as const, error: "آزمون یافت نشد" };

  let accessibleLessonIds: string[] = [];

  if (exam.mode === "SEPARATE") {
    const ok = ctx.courses.some(
      (c) =>
        c.klassId === exam.klassId &&
        c.darsPayeReshtehId === exam.darsPayeReshtehId,
    );
    if (!ok) {
      return {
        status: "error" as const,
        error: "شما مجاز به تصحیح این آزمون نیستید",
      };
    }
    accessibleLessonIds = exam.darsPayeReshtehId
      ? [exam.darsPayeReshtehId]
      : [];
  } else {
    accessibleLessonIds = Array.from(
      new Set(
        ctx.courses
          .filter(
            (c) =>
              c.payeId === exam.payeId &&
              c.reshtehTahsiliId === exam.reshtehTahsiliId &&
              exam.questions.some(
                (q) => q.darsPayeReshtehId === c.darsPayeReshtehId,
              ),
          )
          .map((c) => c.darsPayeReshtehId),
      ),
    );
    if (accessibleLessonIds.length === 0) {
      return {
        status: "error" as const,
        error: "شما مجاز به تصحیح این آزمون نیستید",
      };
    }
  }

  // اگر برای دروسِ این معلم سوال غیرتستی وجود نداشته باشد، نیازی به تصحیح دستی نیست.
  const hasAccessibleSubjective = exam.questions.some(
    (q) =>
      q.type !== "MULTIPLE_CHOICE" &&
      accessibleLessonIds.includes(q.darsPayeReshtehId),
  );
  if (!hasAccessibleSubjective) {
    return {
      status: "error" as const,
      error:
        "این آزمون برای دروس شما کاملاً تستی است و نمره آن به صورت خودکار در بخش ثبت نمره قرار می‌گیرد",
    };
  }

  return { status: "success" as const, ctx, exam, accessibleLessonIds };
}

export async function getOnlineExamGradingData(
  schoolId: number,
  examId: string,
) {
  const access = await getExamWithTeacherAccess(schoolId, examId);
  if (access.status === "error") return error(access.error);
  const { ctx, exam, accessibleLessonIds } = access;

  const allowedSet = new Set(accessibleLessonIds);

  const lessonsMap = new Map<string, string>();
  for (const q of exam.questions) {
    if (!allowedSet.has(q.darsPayeReshtehId)) continue;
    // فقط دروسی که حداقل یک سوال غیرتستی دارند در بخش تصحیح نمایش داده می‌شوند.
    if (q.type === "MULTIPLE_CHOICE") continue;
    if (!lessonsMap.has(q.darsPayeReshtehId)) {
      lessonsMap.set(
        q.darsPayeReshtehId,
        q.darsPayeReshteh.reshtehTadris.title,
      );
    }
  }

  // در آزمون مجموعه‌ای فقط پاسخ‌برگ دانش‌آموزانی نمایش داده می‌شود که
  // معلم در کلاس آن‌ها یکی از دروسِ قابل تصحیح همین آزمون را تدریس می‌کند.
  const visibleAttempts =
    exam.mode === "SEPARATE"
      ? exam.attempts
      : exam.attempts.filter((attempt) =>
          ctx.courses.some(
            (course) =>
              course.klassId === attempt.studentEnrollment.klass.id &&
              allowedSet.has(course.darsPayeReshtehId),
          ),
        );

  return success({
    exam: {
      id: exam.id,
      periodTitle: exam.gradePeriod.title,
      mode: exam.mode,
      title:
        exam.mode === "COLLECTIVE"
          ? `${exam.paye?.title ?? ""} - ${exam.reshtehTahsili?.title ?? ""}`
          : `${exam.klass?.title ?? ""} - ${exam.darsPayeReshteh?.reshtehTadris.title ?? ""}`,
      startAt: exam.startAt.toISOString(),
      endAt: exam.endAt.toISOString(),
      durationMinutes: exam.durationMinutes,
    },
    lessons: Array.from(lessonsMap.entries()).map(
      ([darsPayeReshtehId, title]) => ({ darsPayeReshtehId, title }),
    ),
    attempts: visibleAttempts.map((a) => ({
      id: a.id,
      studentName: `${a.studentEnrollment.student.firstName} ${a.studentEnrollment.student.lastName}`,
      nationalCode: a.studentEnrollment.student.nationalCode,
      klassTitle: a.studentEnrollment.klass.title,
      startedAt: a.startedAt.toISOString(),
      submittedAt: a.submittedAt?.toISOString() ?? null,
      totalScore: a.totalScore,
      lessonIds: Array.from(
        new Set(
          ctx.courses
            .filter(
              (course) =>
                course.klassId === a.studentEnrollment.klass.id &&
                allowedSet.has(course.darsPayeReshtehId),
            )
            .map((course) => course.darsPayeReshtehId),
        ),
      ),
    })),
  });
}

export async function getStudentExamAnswersForGrading(
  schoolId: number,
  examId: string,
  attemptId: string,
  darsPayeReshtehId: string,
) {
  const access = await getExamWithTeacherAccess(schoolId, examId);
  if (access.status === "error") return error(access.error);
  const { exam, accessibleLessonIds } = access;

  if (!accessibleLessonIds.includes(darsPayeReshtehId)) {
    return error("شما مجاز به تصحیح این درس نیستید");
  }

  const attempt = exam.attempts.find((a) => a.id === attemptId);
  if (!attempt) return error("پاسخ‌برگ دانش‌آموز یافت نشد");

  const teachesClassLesson = access.ctx.courses.some(
    (course) =>
      course.klassId === attempt.studentEnrollment.klass.id &&
      course.darsPayeReshtehId === darsPayeReshtehId,
  );
  if (!teachesClassLesson) {
    return error("شما در کلاس این دانش‌آموز این درس را تدریس نمی‌کنید");
  }

  const questions = exam.questions.filter(
    (q) => q.darsPayeReshtehId === darsPayeReshtehId,
  );

  const answers = await prisma.onlineExamAnswer.findMany({
    where: {
      attemptId,
      questionId: { in: questions.map((q) => q.id) },
    },
  });
  const answerMap = new Map(answers.map((a) => [a.questionId, a]));

  const lessonMaxScore = questions.reduce((sum, q) => sum + q.score, 0);
  const lessonRawScore = questions.reduce((sum, q) => {
    const a = answerMap.get(q.id);
    return sum + (a?.isGraded ? (a.score ?? 0) : 0);
  }, 0);

  return success({
    student: {
      name: `${attempt.studentEnrollment.student.firstName} ${attempt.studentEnrollment.student.lastName}`,
      nationalCode: attempt.studentEnrollment.student.nationalCode,
      klassTitle: attempt.studentEnrollment.klass.title,
    },
    attempt: {
      id: attempt.id,
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      totalScore: attempt.totalScore,
      lessonMaxScore,
      lessonRawScore,
      normalizedScore: normalizeScoreToTwenty(lessonRawScore, lessonMaxScore),
    },
    questions: questions.map((q) => {
      const a = answerMap.get(q.id);
      return {
        id: q.id,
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
        answer: a
          ? {
              id: a.id,
              selectedOption: a.selectedOption,
              textAnswer: a.textAnswer,
              imageData: a.imageData,
              isCorrect: a.isCorrect,
              score: a.score,
              isGraded: a.isGraded,
            }
          : null,
      };
    }),
  });
}

export async function gradeOnlineExamAnswer(input: {
  schoolId: number;
  examId: string;
  attemptId: string;
  questionId: string;
  isCorrect: boolean | null;
  score: number | null;
}) {
  const access = await getExamWithTeacherAccess(input.schoolId, input.examId);
  if (access.status === "error") return error(access.error);
  const { exam, accessibleLessonIds } = access;

  const question = exam.questions.find((q) => q.id === input.questionId);
  if (!question) return error("سوال یافت نشد");
  if (!accessibleLessonIds.includes(question.darsPayeReshtehId)) {
    return error("شما مجاز به تصحیح این سوال نیستید");
  }
  if (question.type === "MULTIPLE_CHOICE") {
    return error("سوالات چندگزینه‌ای به صورت خودکار تصحیح می‌شوند");
  }
  const attempt = exam.attempts.find((a) => a.id === input.attemptId);
  if (!attempt) {
    return error("پاسخ‌برگ دانش‌آموز یافت نشد");
  }
  const teachesClassLesson = access.ctx.courses.some(
    (course) =>
      course.klassId === attempt.studentEnrollment.klass.id &&
      course.darsPayeReshtehId === question.darsPayeReshtehId,
  );
  if (!teachesClassLesson) {
    return error("شما در کلاس این دانش‌آموز این درس را تدریس نمی‌کنید");
  }

  let score: number | null = null;
  if (input.score !== null && input.score !== undefined) {
    const s = Number(input.score);
    if (isNaN(s) || s < 0 || s > question.score) {
      return error(`نمره باید بین ۰ تا ${question.score} باشد`);
    }
    score = Math.round(s * 100) / 100;
  }

  await prisma.onlineExamAnswer.upsert({
    where: {
      attemptId_questionId: {
        attemptId: input.attemptId,
        questionId: question.id,
      },
    },
    update: {
      isCorrect: input.isCorrect,
      score,
      isGraded: score !== null,
    },
    create: {
      attemptId: input.attemptId,
      questionId: question.id,
      isCorrect: input.isCorrect,
      score,
      isGraded: score !== null,
    },
  });

  const totalScore = await recalcAttemptTotalScore(input.attemptId);
  await syncAttemptGradesToGradeTable(input.attemptId, {
    lessonId: question.darsPayeReshtehId,
  });
  revalidatePath("/teacher", "layout");

  // محاسبه نمره خام و نمره از ۲۰ همین درس برای به‌روزرسانی زنده پاسخ‌برگ.
  const lessonQuestions = exam.questions.filter(
    (q) => q.darsPayeReshtehId === question.darsPayeReshtehId,
  );
  const lessonMaxScore = lessonQuestions.reduce((sum, q) => sum + q.score, 0);
  const lessonAnswers = await prisma.onlineExamAnswer.findMany({
    where: {
      attemptId: input.attemptId,
      questionId: { in: lessonQuestions.map((q) => q.id) },
    },
    select: { isGraded: true, score: true },
  });
  const lessonRawScore = lessonAnswers.reduce(
    (sum, a) => (a.isGraded ? sum + (a.score ?? 0) : sum),
    0,
  );

  return success({
    totalScore,
    lessonMaxScore,
    lessonRawScore: Math.round(lessonRawScore * 100) / 100,
    normalizedScore: normalizeScoreToTwenty(lessonRawScore, lessonMaxScore),
  });
}

// ==========================================
// دانش‌آموز: مرور پاسخ‌ها و پاسخ تشریحی (۴۸ ساعت پس از آزمون)
// ==========================================

export async function getStudentExamReview(examId: string) {
  const enrollment = await getStudentEnrollment();
  if (!enrollment) return error("ثبت‌نام دانش‌آموز یافت نشد");

  try {
    const exam = await prisma.onlineExam.findFirst({
      where: {
        id: examId,
        gradePeriod: {
          schoolId: enrollment.schoolId,
          academicYearId: enrollment.academicYearId,
          hasOnlineExam: true,
        },
        attempts: { some: { studentEnrollmentId: enrollment.id } },
      },
      include: {
        gradePeriod: { select: { title: true } },
        paye: { select: { title: true } },
        reshtehTahsili: { select: { title: true } },
        klass: { select: { title: true } },
        darsPayeReshteh: {
          include: { reshtehTadris: { select: { title: true } } },
        },
        questions: {
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          include: {
            darsPayeReshteh: { select: { reshtehTadris: { select: { title: true } } } },
          },
        },
        attempts: {
          where: { studentEnrollmentId: enrollment.id },
          take: 1,
        },
      },
    });

    if (!exam) return error("آزمون یافت نشد");

    const attempt = exam.attempts[0] ?? null;
    if (!attempt || !attempt.submittedAt) {
      return error("شما این آزمون را به پایان نرسانده‌اید");
    }

    const reviewFrom = new Date(
      Math.max(attempt.submittedAt.getTime(), exam.endAt.getTime()) +
        REVIEW_DELAY_MS,
    );
    const now = new Date();
    if (now < reviewFrom) {
      return error(
        `نمایش سوالات و پاسخ تشریحی این آزمون از ${reviewFrom.toLocaleDateString(
          "fa-IR",
        )} فعال می‌شود (۴۸ ساعت پس از پایان آزمون).`,
      );
    }

    const answers = await prisma.onlineExamAnswer.findMany({
      where: { attemptId: attempt.id },
    });
    const answerMap = new Map(answers.map((a) => [a.questionId, a]));

    const totalScore = exam.questions.reduce((sum, q) => sum + q.score, 0);

    return success({
      exam: {
        id: exam.id,
        title: exam.gradePeriod.title,
        mode: exam.mode,
        groupTitle:
          exam.mode === "COLLECTIVE"
            ? `${exam.paye?.title ?? ""} - ${exam.reshtehTahsili?.title ?? ""}`
            : `${exam.klass?.title ?? ""} - ${exam.darsPayeReshteh?.reshtehTadris.title ?? ""}`,
        startAt: exam.startAt.toISOString(),
        endAt: exam.endAt.toISOString(),
        totalScore,
      },
      attempt: {
        id: attempt.id,
        submittedAt: attempt.submittedAt.toISOString(),
        totalScore: attempt.totalScore,
      },
      questions: exam.questions.map((q) => {
        const a = answerMap.get(q.id);
        return {
          id: q.id,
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
          lessonTitle: q.darsPayeReshteh.reshtehTadris.title,
          answer: a
            ? {
                selectedOption: a.selectedOption,
                textAnswer: a.textAnswer,
                imageData: a.imageData,
                isCorrect: a.isCorrect,
                score: a.score,
                isGraded: a.isGraded,
              }
            : null,
        };
      }),
    });
  } catch (err) {
    console.error("getStudentExamReview error:", err);
    return error("خطا در دریافت پاسخ‌های آزمون");
  }
}

// ==========================================
// چاپ آزمون و پاسخ‌برگ / اسکن پاسخ‌برگ‌ها
// ==========================================

async function loadExamForStaff(examId: string) {
  const context = await getCurrentContext();
  if (!context?.user) {
    return { status: "error" as const, error: "ابتدا وارد حساب کاربری شوید" };
  }

  const exam = await prisma.onlineExam.findUnique({
    where: { id: examId },
    include: {
      gradePeriod: {
        include: { school: { select: { id: true, title: true } } },
      },
      paye: { select: { id: true, title: true } },
      reshtehTahsili: { select: { id: true, title: true } },
      klass: { select: { id: true, title: true } },
      darsPayeReshteh: {
        include: { reshtehTadris: { select: { id: true, title: true } } },
      },
      questions: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: {
          darsPayeReshteh: {
            include: { reshtehTadris: { select: { id: true, title: true } } },
          },
        },
      },
    },
  });
  if (!exam) return { status: "error" as const, error: "آزمون یافت نشد" };

  const period = exam.gradePeriod;
  const isManagerRole = context.role === "MANAGER" || context.role === "DEPUTY";
  let teacher: { id: string } | null = null;
  let teacherCourses: { klassId: string; darsPayeReshtehId: string }[] = [];
  let isOwner = isManagerRole;

  if (isManagerRole) {
    if (!context.schoolId || !context.academicYearId) {
      return { status: "error" as const, error: "دسترسی مجاز نیست" };
    }
    if (period.academicYearId !== context.academicYearId) {
      return { status: "error" as const, error: "شما به این آزمون دسترسی ندارید" };
    }
    const contextShiftIds = await getShiftSchoolIds(context.schoolId);
    const periodShiftIds = await getShiftSchoolIds(period.schoolId);
    if (
      !contextShiftIds.includes(period.schoolId) &&
      !periodShiftIds.includes(context.schoolId)
    ) {
      return { status: "error" as const, error: "شما به این آزمون دسترسی ندارید" };
    }
  } else if (context.role === "TEACHER") {
    teacher = await prisma.teacher.findFirst({
      where: { userId: context.user.id },
      select: { id: true },
    });
    if (!teacher) {
      return { status: "error" as const, error: "پروفایل معلم یافت نشد" };
    }

    const periodSchoolIds = await getShiftSchoolIds(period.schoolId);
    const assignments = await prisma.teacherAssignment.findMany({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYearId: period.academicYearId,
        schoolId: { in: periodSchoolIds },
      },
      select: { schoolId: true },
    });
    if (assignments.length === 0) {
      return { status: "error" as const, error: "شما به این آزمون دسترسی ندارید" };
    }

    const courses = await prisma.classCourse.findMany({
      where: {
        teacherId: teacher.id,
        klass: { academicYearId: period.academicYearId },
      },
      select: { klassId: true, darsPayeReshtehId: true },
    });
    teacherCourses = courses;

    isOwner =
      exam.createdByTeacherId === teacher.id ||
      exam.designerTeacherId === teacher.id;
    const teachesExam =
      exam.mode === "SEPARATE"
        ? courses.some(
            (c) =>
              c.klassId === exam.klassId &&
              c.darsPayeReshtehId === exam.darsPayeReshtehId,
          )
        : courses.some((c) =>
            exam.questions.some(
              (q) => q.darsPayeReshtehId === c.darsPayeReshtehId,
            ),
          );
    if (!isOwner && !teachesExam) {
      return { status: "error" as const, error: "شما به این آزمون دسترسی ندارید" };
    }
  } else {
    return { status: "error" as const, error: "دسترسی مجاز نیست" };
  }

  let targetKlassIds: string[] = [];
  if (exam.mode === "SEPARATE") {
    targetKlassIds = exam.klassId ? [exam.klassId] : [];
  } else {
    const lessonPeriods = await prisma.gradePeriodLesson.findMany({
      where: {
        gradePeriodId: period.id,
        darsPayeReshteh: {
          payeId: exam.payeId ?? -1,
          reshtehTahsiliId: exam.reshtehTahsiliId ?? -1,
        },
      },
      select: { klassId: true },
    });
    targetKlassIds = Array.from(new Set(lessonPeriods.map((lp) => lp.klassId)));
  }

  // معلم فقط دانش‌آموزان کلاس‌هایی را می‌بیند که خودش در درس(های) این آزمون
  // تدریس می‌کند؛ حتی اگر طراح تفویضی یا طراح آزمون باشد.
  if (teacher) {
    const examLessonIds = new Set(
      exam.questions.map((q) => q.darsPayeReshtehId),
    );
    const allowedKlassIds = new Set(
      teacherCourses
        .filter((c) =>
          exam.mode === "SEPARATE"
            ? c.klassId === exam.klassId &&
              c.darsPayeReshtehId === exam.darsPayeReshtehId
            : examLessonIds.has(c.darsPayeReshtehId),
        )
        .map((c) => c.klassId),
    );
    targetKlassIds = targetKlassIds.filter((id) => allowedKlassIds.has(id));
  }

  const students = targetKlassIds.length
    ? await prisma.studentEnrollment.findMany({
        where: {
          klassId: { in: targetKlassIds },
          academicYearId: period.academicYearId,
        },
        include: {
          student: {
            select: {
              firstName: true,
              lastName: true,
              nationalCode: true,
            },
          },
          klass: { select: { id: true, title: true } },
        },
        orderBy: [
          { klass: { title: "asc" } },
          { student: { lastName: "asc" } },
          { student: { firstName: "asc" } },
        ],
      })
    : [];

  return {
    status: "success" as const,
    context,
    teacher,
    isOwner,
    exam,
    period,
    students,
  };
}

export async function getManagerExamPrintList() {
  try {
    const context = await getCurrentContext();
    if (!context?.user) return error("ابتدا وارد حساب کاربری شوید");
    if (context.role !== "MANAGER" && context.role !== "DEPUTY") {
      return error("دسترسی مجاز نیست");
    }
    if (!context.schoolId || !context.academicYearId) {
      return error("دسترسی مجاز نیست");
    }

    const contextShiftIds = await getShiftSchoolIds(context.schoolId);
    const shiftSchools = await prisma.school.findMany({
      where: { id: { in: contextShiftIds } },
      select: { oppositeSchoolId: true },
    });
    const candidateIds = Array.from(
      new Set([
        ...contextShiftIds,
        ...shiftSchools
          .map((s) => s.oppositeSchoolId)
          .filter((id): id is number => typeof id === "number"),
      ]),
    );
    const schoolIds: number[] = [];
    for (const candidateId of candidateIds) {
      if (contextShiftIds.includes(candidateId)) {
        schoolIds.push(candidateId);
        continue;
      }
      const candidateShiftIds = await getShiftSchoolIds(candidateId);
      if (candidateShiftIds.includes(context.schoolId)) {
        schoolIds.push(candidateId);
      }
    }

    const periods = await prisma.gradePeriod.findMany({
      where: {
        academicYearId: context.academicYearId,
        schoolId: { in: schoolIds },
      },
      include: {
        school: { select: { title: true } },
        onlineExams: {
          include: {
            paye: { select: { title: true } },
            reshtehTahsili: { select: { title: true } },
            klass: { select: { title: true } },
            darsPayeReshteh: {
              include: { reshtehTadris: { select: { title: true } } },
            },
            _count: { select: { questions: true, attempts: true } },
          },
        },
      },
    });

    const exams = periods
      .flatMap((period) =>
        period.onlineExams.map((exam) => ({
          id: exam.id,
          title:
            exam.mode === "COLLECTIVE"
              ? `${exam.paye?.title ?? ""}${
                  exam.reshtehTahsili?.title
                    ? ` - ${exam.reshtehTahsili.title}`
                    : ""
                }`
              : `${exam.klass?.title ?? ""}${
                  exam.darsPayeReshteh?.reshtehTadris.title
                    ? ` - ${exam.darsPayeReshteh.reshtehTadris.title}`
                    : ""
                }`,
          mode: exam.mode,
          schoolTitle: period.school.title,
          periodTitle: period.title,
          startAt: exam.startAt.toISOString(),
          endAt: exam.endAt.toISOString(),
          durationMinutes: exam.durationMinutes,
          isActive: exam.isActive,
          questionsCount: exam._count.questions,
          attemptsCount: exam._count.attempts,
        })),
      )
      .sort((a, b) => (a.startAt < b.startAt ? 1 : -1));

    return success({ exams });
  } catch (err) {
    console.error("getManagerExamPrintList error:", err);
    return error("خطا در دریافت لیست آزمون‌ها");
  }
}

export async function getExamPaperData(examId: string) {
  try {
    const access = await loadExamForStaff(examId);
    if (access.status === "error") return error(access.error);

    const { exam, period, students } = access;

    const mapQuestion = (
      q: (typeof exam.questions)[number],
    ) => ({
      id: q.id,
      darsPayeReshtehId: q.darsPayeReshtehId,
      lessonTitle: q.darsPayeReshteh.reshtehTadris.title,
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
      order: q.order,
    });

    const lessonMap = new Map<
      string,
      {
        id: string;
        title: string;
        questions: ReturnType<typeof mapQuestion>[];
      }
    >();
    for (const q of exam.questions) {
      let entry = lessonMap.get(q.darsPayeReshtehId);
      if (!entry) {
        entry = {
          id: q.darsPayeReshtehId,
          title: q.darsPayeReshteh.reshtehTadris.title,
          questions: [],
        };
        lessonMap.set(q.darsPayeReshtehId, entry);
      }
      entry.questions.push(mapQuestion(q));
    }

    return success({
      exam: {
        id: exam.id,
        mode: exam.mode,
        startAt: exam.startAt.toISOString(),
        endAt: exam.endAt.toISOString(),
        durationMinutes: exam.durationMinutes,
        isActive: exam.isActive,
        periodId: period.id,
        periodTitle: period.title,
        schoolId: period.school.id,
        schoolTitle: period.school.title,
        payeId: exam.payeId,
        payeTitle: exam.paye?.title ?? "",
        reshtehTahsiliId: exam.reshtehTahsiliId,
        reshtehTitle: exam.reshtehTahsili?.title ?? "",
        klassId: exam.klassId,
        klassTitle: exam.klass?.title ?? "",
        lessonId: exam.darsPayeReshtehId,
        lessonTitle: exam.darsPayeReshteh?.reshtehTadris.title ?? "",
        createdByTeacherId: exam.createdByTeacherId,
        designerTeacherId: exam.designerTeacherId,
      },
      lessons: Array.from(lessonMap.values()),
      questions: exam.questions.map(mapQuestion),
      students: students.map((s) => ({
        enrollmentId: s.id,
        studentName: `${s.student.firstName} ${s.student.lastName}`.trim(),
        nationalCode: s.student.nationalCode,
        klassId: s.klassId,
        klassTitle: s.klass.title,
      })),
    });
  } catch (err) {
    console.error("getExamPaperData error:", err);
    return error("خطا در دریافت اطلاعات چاپ آزمون");
  }
}

export async function submitScannedAnswerSheets(input: {
  examId: string;
  results: {
    enrollmentId: string;
    answers: { questionId: string; selectedOption: number | null }[];
  }[];
}) {
  try {
    if (!input || typeof input.examId !== "string" || !Array.isArray(input.results)) {
      return error("داده نامعتبر است");
    }

    const access = await loadExamForStaff(input.examId);
    if (access.status === "error") return error(access.error);

    const { exam, students } = access;
    const allowedStudents = new Map(students.map((s) => [s.id, s]));
    const mcqQuestions = [...exam.questions]
      .filter((q) => q.type === "MULTIPLE_CHOICE")
      .sort((a, b) => a.order - b.order);
    const questionIds = mcqQuestions.map((q) => q.id);
    const now = new Date();
    const submitted: {
      enrollmentId: string;
      studentName: string;
      totalScore: number;
      correctCount: number;
      wrongCount: number;
      blankCount: number;
      totalQuestions: number;
      details: {
        questionId: string;
        order: number;
        selectedOption: number | null;
        correctOption: number | null;
        isCorrect: boolean;
        score: number;
        maxScore: number;
      }[];
    }[] = [];

    for (const result of input.results) {
      if (!result || typeof result.enrollmentId !== "string") continue;
      const enrollment = allowedStudents.get(result.enrollmentId);
      if (!enrollment) continue;

      const answerMap = new Map<string, number | null>();
      for (const a of result.answers ?? []) {
        if (!a || typeof a.questionId !== "string") continue;
        const val =
          a.selectedOption === null || a.selectedOption === undefined
            ? null
            : Number(a.selectedOption);
        answerMap.set(
          a.questionId,
          val !== null && Number.isInteger(val) ? val : null,
        );
      }

      const attempt = await prisma.onlineExamAttempt.upsert({
        where: {
          onlineExamId_studentEnrollmentId: {
            onlineExamId: exam.id,
            studentEnrollmentId: enrollment.id,
          },
        },
        update: {
          startedAt: exam.startAt,
          deadline: exam.endAt,
          submittedAt: now,
          currentQuestionIndex: 0,
        },
        create: {
          onlineExamId: exam.id,
          studentEnrollmentId: enrollment.id,
          startedAt: exam.startAt,
          deadline: exam.endAt,
          submittedAt: now,
          currentQuestionIndex: 0,
        },
      });

      await prisma.onlineExamAnswer.deleteMany({
        where: {
          attemptId: attempt.id,
          questionId: { in: questionIds },
        },
      });

      let totalScore = 0;
      let correctCount = 0;
      let wrongCount = 0;
      let blankCount = 0;
      const details: {
        questionId: string;
        order: number;
        selectedOption: number | null;
        correctOption: number | null;
        isCorrect: boolean;
        score: number;
        maxScore: number;
      }[] = [];
      const rows: {
        attemptId: string;
        questionId: string;
        selectedOption: number;
        isCorrect: boolean;
        score: number;
        isGraded: boolean;
      }[] = [];

      for (const q of mcqQuestions) {
        const selected = answerMap.get(q.id) ?? null;
        const optionCount = Array.isArray(q.options)
          ? (q.options as string[]).length
          : 0;
        if (
          selected === null ||
          !Number.isInteger(selected) ||
          selected < 0 ||
          selected >= optionCount
        ) {
          blankCount += 1;
          details.push({
            questionId: q.id,
            order: q.order,
            selectedOption: null,
            correctOption: q.correctOption,
            isCorrect: false,
            score: 0,
            maxScore: q.score,
          });
          continue;
        }
        const isCorrect = selected === q.correctOption;
        const score = isCorrect ? q.score : 0;
        totalScore += score;
        if (isCorrect) correctCount += 1;
        else wrongCount += 1;
        details.push({
          questionId: q.id,
          order: q.order,
          selectedOption: selected,
          correctOption: q.correctOption,
          isCorrect,
          score,
          maxScore: q.score,
        });
        rows.push({
          attemptId: attempt.id,
          questionId: q.id,
          selectedOption: selected,
          isCorrect,
          score,
          isGraded: true,
        });
      }

      if (rows.length > 0) {
        await prisma.onlineExamAnswer.createMany({ data: rows });
      }

      await prisma.onlineExamAttempt.update({
        where: { id: attempt.id },
        data: {
          totalScore: Math.round(totalScore * 100) / 100,
          submittedAt: now,
        },
      });

      await syncAttemptGradesToGradeTable(attempt.id);

      submitted.push({
        enrollmentId: enrollment.id,
        studentName: `${enrollment.student.firstName} ${enrollment.student.lastName}`.trim(),
        totalScore: Math.round(totalScore * 100) / 100,
        correctCount,
        wrongCount,
        blankCount,
        totalQuestions: mcqQuestions.length,
        details,
      });
    }

    revalidatePath("/teacher", "layout");
    revalidatePath("/student", "layout");
    return success({ results: submitted });
  } catch (err) {
    console.error("submitScannedAnswerSheets error:", err);
    if (err instanceof Error) return error(err.message || "خطا در ثبت نتایج پاسخ‌برگ");
    return error("خطا در ثبت نتایج پاسخ‌برگ");
  }
}
