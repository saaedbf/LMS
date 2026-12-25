"use server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth-server";
import { getScope } from "@/lib/auth-helpers";
import { getCurrentContext } from "@/actions/authActions";
import { isScopeError } from "@/lib/auth-helpers-utils";
import { PERMISSIONS } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import type { OnlineQuestionType, QuestionDifficulty } from "@prisma/client";
import { parseMontaHtml } from "@/lib/questionBank/montaParser";

type ActionSuccess<T> = { status: "success"; data: T };
type ActionError = { status: "error"; error: string };

function success<T>(data: T): ActionSuccess<T> {
  return { status: "success", data };
}

function error(message: string): ActionError {
  return { status: "error", error: message };
}

const QUESTION_BANK_ROUTE = "/dashboard/master/question-bank";

async function requireMaster() {
  const user = await getCurrentUser();
  const systemRole = (user as any)?.systemRole;
  if (!user || systemRole !== "MASTER") return null;
  return {
    user,
    username:
      (user as any)?.username || user.email || user.name || user.id || "master",
  };
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanNullable(value: unknown) {
  const v = cleanText(value);
  return v.length > 0 ? v : null;
}

function normalizeDifficulty(
  value: unknown,
  fallback: QuestionDifficulty = "MEDIUM",
): QuestionDifficulty {
  const v = String(value ?? "").toUpperCase();
  if (v === "EASY" || v === "MEDIUM" || v === "HARD") {
    return v as QuestionDifficulty;
  }
  if (v.includes("آسان") || v.includes("EASY")) return "EASY";
  if (v.includes("سخت") || v.includes("HARD") || v.includes("دشوار")) {
    return "HARD";
  }
  return fallback;
}

function normalizeType(
  value: unknown,
  fallback: OnlineQuestionType = "MULTIPLE_CHOICE",
): OnlineQuestionType {
  const v = String(value ?? "").toUpperCase();
  if (
    v === "MULTIPLE_CHOICE" ||
    v === "FILL_BLANK" ||
    v === "DESCRIPTIVE" ||
    v === "PHOTO"
  ) {
    return v as OnlineQuestionType;
  }
  return fallback;
}

type ValidatedQuestion = {
  darsPayeReshtehId: string;
  payeId: number;
  chapter: string | null;
  subtitle: string | null;
  type: OnlineQuestionType;
  text: string;
  textHtml: string | null;
  options: string[] | null;
  optionsHtml: string[] | null;
  correctOption: number | null;
  difficulty: QuestionDifficulty;
  imageData: string | null;
  answerText: string | null;
  answerHtml: string | null;
};

function validateQuestion(
  input: {
    darsPayeReshtehId?: unknown;
    payeId?: unknown;
    chapter?: unknown;
    subtitle?: unknown;
    type?: unknown;
    text?: unknown;
    textHtml?: unknown;
    options?: unknown;
    optionsHtml?: unknown;
    correctOption?: unknown;
    difficulty?: unknown;
    imageData?: unknown;
    answerText?: unknown;
    answerHtml?: unknown;
  },
  options?: { allowMissingCorrect?: boolean },
): ValidatedQuestion {
  const darsPayeReshtehId = cleanText(input.darsPayeReshtehId);
  if (!darsPayeReshtehId) throw new Error("درس سوال مشخص نشده است");

  const text = cleanText(input.text);
  if (!text) throw new Error("متن سوال نمی‌تواند خالی باشد");

  const type = normalizeType(input.type);
  const difficulty = normalizeDifficulty(input.difficulty);
  const imageData = cleanNullable(input.imageData);
  if (imageData && imageData.length > 1_500_000) {
    throw new Error("حجم تصویر سوال بیش از حد مجاز است");
  }
  if (imageData && !/^data:image\//i.test(imageData)) {
    throw new Error("تصویر سوال باید به صورت Data URL باشد");
  }

  const answerHtml = cleanNullable(input.answerHtml);
  if (answerHtml && answerHtml.length > 2_000_000) {
    throw new Error("حجم پاسخ تشریحی بیش از حد مجاز است");
  }

  const textHtml = cleanNullable(input.textHtml);
  if (textHtml && textHtml.length > 2_000_000) {
    throw new Error("حجم HTML صورت سوال بیش از حد مجاز است");
  }

  let optionsList: string[] | null = null;
  let optionsHtmlList: string[] | null = null;
  let correctOption: number | null = null;

  if (type === "MULTIPLE_CHOICE") {
    const raw = Array.isArray(input.options) ? input.options : [];
    const cleaned = raw
      .map((o) => cleanText(o))
      .filter((o) => o.length > 0);
    if (cleaned.length < 2) {
      throw new Error("سوال چندگزینه‌ای باید حداقل دو گزینه داشته باشد");
    }
    optionsList = cleaned;

    if (Array.isArray(input.optionsHtml)) {
      const htmlList = input.optionsHtml.map(
        (o) => cleanNullable(o) ?? "",
      );
      const total = htmlList.reduce((sum, item) => sum + item.length, 0);
      if (total > 2_000_000) {
        throw new Error("حجم HTML گزینه‌ها بیش از حد مجاز است");
      }
      if (htmlList.length === cleaned.length && htmlList.some(Boolean)) {
        optionsHtmlList = htmlList;
      }
    }

    const idx =
      input.correctOption === null || input.correctOption === undefined
        ? NaN
        : Number(input.correctOption);

    if (!Number.isInteger(idx) || idx < 0 || idx >= cleaned.length) {
      if (!options?.allowMissingCorrect) {
        throw new Error("گزینه صحیح سوال چندگزینه‌ای مشخص نشده است");
      }
      correctOption = null;
    } else {
      correctOption = idx;
    }
  }

  return {
    darsPayeReshtehId,
    payeId: Number(input.payeId) || 0,
    chapter: cleanNullable(input.chapter),
    subtitle: cleanNullable(input.subtitle),
    type,
    text,
    textHtml,
    options: optionsList,
    optionsHtml: optionsHtmlList,
    correctOption,
    difficulty,
    imageData,
    answerText: cleanNullable(input.answerText),
    answerHtml,
  };
}

async function resolveLesson(darsPayeReshtehId: string) {
  const lesson = await prisma.darsPayeReshteh.findUnique({
    where: { id: darsPayeReshtehId },
    select: {
      id: true,
      payeId: true,
      reshtehTahsiliId: true,
      reshtehTadris: { select: { title: true } },
      paye: { select: { title: true } },
      reshtehTahsili: { select: { title: true } },
    },
  });
  return lesson;
}

// ==========================================
// دریافت اطلاعات پایه و لیست سوالات
// ==========================================

export async function getQuestionBankMeta() {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");

  try {
    const [payes, lessons] = await Promise.all([
      prisma.paye.findMany({
        orderBy: { id: "asc" },
        select: { id: true, title: true },
      }),
      prisma.darsPayeReshteh.findMany({
        include: {
          reshtehTadris: { select: { id: true, title: true } },
          paye: { select: { id: true, title: true } },
          reshtehTahsili: { select: { id: true, title: true } },
        },
        orderBy: [{ payeId: "asc" }, { reshtehTadris: { title: "asc" } }],
      }),
    ]);

    return success({
      payes,
      lessons: lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.reshtehTadris.title,
        payeId: lesson.payeId,
        payeTitle: lesson.paye.title,
        reshtehTahsiliId: lesson.reshtehTahsiliId,
        reshtehTitle: lesson.reshtehTahsili.title,
      })),
    });
  } catch (err) {
    console.error("getQuestionBankMeta error:", err);
    return error("خطا در دریافت اطلاعات پایه بانک سوال");
  }
}

export type QuestionBankFilters = {
  darsPayeReshtehId?: string | null;
  payeId?: number | null;
  chapter?: string | null;
  difficulty?: string | null;
  type?: string | null;
  search?: string | null;
  page?: number;
  pageSize?: number;
};

export async function listQuestionBankItems(filters: QuestionBankFilters = {}) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");

  try {
    const page = Math.max(1, Number(filters.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize) || 20));

    const where: Prisma.QuestionBankItemWhereInput = { isActive: true };

    if (filters.darsPayeReshtehId) {
      where.darsPayeReshtehId = filters.darsPayeReshtehId;
    } else if (filters.payeId) {
      where.payeId = Number(filters.payeId);
    }
    if (filters.chapter) where.chapter = filters.chapter;
    if (filters.difficulty) {
      where.difficulty = normalizeDifficulty(filters.difficulty);
    }
    if (filters.type) where.type = normalizeType(filters.type);
    if (filters.search) {
      const q = filters.search.trim();
      if (q) {
        where.OR = [
          { text: { contains: q, mode: "insensitive" } },
          { subtitle: { contains: q, mode: "insensitive" } },
          { chapter: { contains: q, mode: "insensitive" } },
        ];
      }
    }

    const [items, total] = await Promise.all([
      prisma.questionBankItem.findMany({
        where,
        include: {
          paye: { select: { title: true } },
          darsPayeReshteh: {
            include: {
              reshtehTadris: { select: { title: true } },
              reshtehTahsili: { select: { title: true } },
            },
          },
        },
        orderBy: [{ createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.questionBankItem.count({ where }),
    ]);

    let chapters: string[] = [];
    if (filters.darsPayeReshtehId) {
      const distinct = await prisma.questionBankItem.findMany({
        where: {
          isActive: true,
          darsPayeReshtehId: filters.darsPayeReshtehId,
          chapter: { not: null },
        },
        distinct: ["chapter"],
        select: { chapter: true },
        orderBy: { chapter: "asc" },
      });
      chapters = distinct
        .map((row) => row.chapter)
        .filter((c): c is string => !!c && c.trim().length > 0);
    }

    return success({
      items: items.map((item) => ({
        id: item.id,
        text: item.text,
        textHtml: item.textHtml,
        options: Array.isArray(item.options) ? (item.options as string[]) : [],
        optionsHtml: Array.isArray(item.optionsHtml)
          ? (item.optionsHtml as string[])
          : [],
        correctOption: item.correctOption,
        difficulty: item.difficulty,
        type: item.type,
        chapter: item.chapter,
        subtitle: item.subtitle,
        sourceLessonTitle: item.sourceLessonTitle,
        imageData: item.imageData,
        answerText: item.answerText,
        answerHtml: item.answerHtml,
        source: item.source,
        createdAt: item.createdAt.toISOString(),
        lessonId: item.darsPayeReshtehId,
        lessonTitle: item.darsPayeReshteh.reshtehTadris.title,
        payeTitle: item.paye.title,
        reshtehTitle: item.darsPayeReshteh.reshtehTahsili.title,
      })),
      total,
      page,
      pageSize,
      chapters,
    });
  } catch (err) {
    console.error("listQuestionBankItems error:", err);
    return error("خطا در دریافت سوالات بانک");
  }
}

/**
 * دریافت سوالات بانک برای انتخاب در طراحی آزمون (مدیر/معلم طراح)
 */
export async function getQuestionBankForExamDesign(
  darsPayeReshtehId: string,
  filters: {
    chapter?: string | null;
    difficulty?: string | null;
    search?: string | null;
  } = {},
) {
  const context = await getCurrentContext();
  if (!context?.user) return error("ابتدا وارد حساب کاربری شوید");
  if (!context.academicYearId) return error("سال تحصیلی فعال یافت نشد");

  const role = context.role;
  if (role !== "MANAGER" && role !== "DEPUTY" && role !== "TEACHER") {
    return error("شما دسترسی لازم برای این عملیات را ندارید");
  }

  if (role === "TEACHER") {
    const teacher = await prisma.teacher.findFirst({
      where: { userId: context.user.id },
      select: { id: true },
    });
    if (!teacher) return error("پروفایل معلم یافت نشد");

    const assignment = await prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYearId: context.academicYearId,
        ...(context.schoolId ? { schoolId: context.schoolId } : {}),
      },
      select: { id: true },
    });
    if (!assignment) return error("شما به این مدرسه دسترسی ندارید");
  }

  if (!darsPayeReshtehId) return error("درس مشخص نشده است");

  try {
    const lesson = await resolveLesson(darsPayeReshtehId);
    if (!lesson) return error("درس انتخابی یافت نشد");

    const where: Prisma.QuestionBankItemWhereInput = {
      isActive: true,
      darsPayeReshtehId,
    };
    if (filters.chapter) where.chapter = filters.chapter;
    if (filters.difficulty) {
      where.difficulty = normalizeDifficulty(filters.difficulty);
    }
    if (filters.search && filters.search.trim()) {
      where.OR = [
        { text: { contains: filters.search.trim(), mode: "insensitive" } },
        {
          subtitle: { contains: filters.search.trim(), mode: "insensitive" },
        },
      ];
    }

    const [items, chapterRows] = await Promise.all([
      prisma.questionBankItem.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        take: 300,
      }),
      prisma.questionBankItem.findMany({
        where: {
          isActive: true,
          darsPayeReshtehId,
          chapter: { not: null },
        },
        distinct: ["chapter"],
        select: { chapter: true },
        orderBy: { chapter: "asc" },
      }),
    ]);

    return success({
      lesson: {
        id: lesson.id,
        title: lesson.reshtehTadris.title,
        payeTitle: lesson.paye.title,
        reshtehTitle: lesson.reshtehTahsili.title,
      },
      chapters: chapterRows
        .map((row) => row.chapter)
        .filter((c): c is string => !!c && c.trim().length > 0),
      items: items.map((item) => ({
        id: item.id,
        text: item.text,
        textHtml: item.textHtml,
        options: Array.isArray(item.options) ? (item.options as string[]) : [],
        optionsHtml: Array.isArray(item.optionsHtml)
          ? (item.optionsHtml as string[])
          : [],
        correctOption: item.correctOption,
        difficulty: item.difficulty,
        type: item.type,
        chapter: item.chapter,
        subtitle: item.subtitle,
        sourceLessonTitle: item.sourceLessonTitle,
        imageData: item.imageData,
        answerText: item.answerText,
        answerHtml: item.answerHtml,
      })),
    });
  } catch (err) {
    console.error("getQuestionBankForExamDesign error:", err);
    return error("خطا در دریافت سوالات بانک");
  }
}

// ==========================================
// ثبت، ویرایش و حذف دستی
// ==========================================

export type QuestionBankInput = {
  darsPayeReshtehId: string;
  chapter?: string | null;
  subtitle?: string | null;
  type?: OnlineQuestionType;
  text: string;
  textHtml?: string | null;
  options?: string[];
  optionsHtml?: string[];
  correctOption?: number | null;
  difficulty?: QuestionDifficulty;
  imageData?: string | null;
  answerText?: string | null;
  answerHtml?: string | null;
};

export async function createQuestionBankItem(input: QuestionBankInput) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");

  try {
    const validated = validateQuestion(input);
    const lesson = await resolveLesson(validated.darsPayeReshtehId);
    if (!lesson) return error("درس انتخابی یافت نشد");

    const created = await prisma.questionBankItem.create({
      data: {
        darsPayeReshtehId: validated.darsPayeReshtehId,
        payeId: lesson.payeId,
        chapter: validated.chapter,
        subtitle: validated.subtitle,
        type: validated.type,
        text: validated.text,
        textHtml: validated.textHtml ?? undefined,
        options: validated.options ?? undefined,
        optionsHtml: validated.optionsHtml ?? undefined,
        correctOption: validated.correctOption,
        difficulty: validated.difficulty,
        imageData: validated.imageData,
        answerText: validated.answerText,
        answerHtml: validated.answerHtml,
        source: "manual",
        createdByUsername: master.username,
      },
    });

    revalidatePath(QUESTION_BANK_ROUTE);
    return success({ id: created.id });
  } catch (err: any) {
    console.error("createQuestionBankItem error:", err);
    return error(err?.message || "خطا در ثبت سوال");
  }
}

export async function updateQuestionBankItem(
  id: string,
  input: QuestionBankInput,
) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");
  if (!id) return error("شناسه سوال مشخص نشده است");

  try {
    const existing = await prisma.questionBankItem.findUnique({
      where: { id },
      select: { id: true, answerText: true, text: true, options: true },
    });
    if (!existing) return error("سوال یافت نشد");

    const validated = validateQuestion(input, { allowMissingCorrect: true });
    const lesson = await resolveLesson(validated.darsPayeReshtehId);
    if (!lesson) return error("درس انتخابی یافت نشد");

    const answerTextChanged =
      (validated.answerText ?? null) !== (existing.answerText ?? null);
    const questionTextChanged = validated.text !== existing.text;
    const optionsChanged =
      JSON.stringify(validated.options ?? null) !==
      JSON.stringify((existing.options as string[] | null) ?? null);

    await prisma.questionBankItem.update({
      where: { id },
      data: {
        darsPayeReshteh: { connect: { id: validated.darsPayeReshtehId } },
        paye: { connect: { id: lesson.payeId } },
        chapter: validated.chapter,
        subtitle: validated.subtitle,
        type: validated.type,
        text: validated.text,
        ...(input.textHtml !== undefined
          ? { textHtml: validated.textHtml }
          : questionTextChanged
            ? { textHtml: null }
            : {}),
        options: validated.options ?? undefined,
        ...(Array.isArray(input.optionsHtml)
          ? { optionsHtml: validated.optionsHtml ?? undefined }
          : optionsChanged
            ? { optionsHtml: Prisma.DbNull }
            : {}),
        correctOption: validated.correctOption,
        difficulty: validated.difficulty,
        imageData: validated.imageData,
        answerText: validated.answerText,
        ...(input.answerHtml !== undefined
          ? { answerHtml: validated.answerHtml }
          : answerTextChanged
            ? { answerHtml: null }
            : {}),
      },
    });

    revalidatePath(QUESTION_BANK_ROUTE);
    return success({ id });
  } catch (err: any) {
    console.error("updateQuestionBankItem error:", err);
    return error(err?.message || "خطا در ویرایش سوال");
  }
}

export async function deleteQuestionBankItem(id: string) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");
  if (!id) return error("شناسه سوال مشخص نشده است");

  try {
    await prisma.questionBankItem.update({
      where: { id },
      data: { isActive: false },
    });
    revalidatePath(QUESTION_BANK_ROUTE);
    return success({ id });
  } catch (err) {
    console.error("deleteQuestionBankItem error:", err);
    return error("خطا در حذف سوال");
  }
}

export async function deleteQuestionBankItems(ids: string[]) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");

  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(ids) ? ids : [])
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return error("سوالی برای حذف انتخاب نشده است");
  }
  if (uniqueIds.length > 200) {
    return error("تعداد سوالات انتخابی بیش از حد مجاز است");
  }

  try {
    const result = await prisma.questionBankItem.updateMany({
      where: { id: { in: uniqueIds }, isActive: true },
      data: { isActive: false },
    });
    revalidatePath(QUESTION_BANK_ROUTE);
    return success({ count: result.count });
  } catch (err) {
    console.error("deleteQuestionBankItems error:", err);
    return error("خطا در حذف گروهی سوالات");
  }
}

// ==========================================
// ورود گروهی از فایل HTML مونتا
// ==========================================

export async function importQuestionBankFromHtml(input: {
  html: string;
  darsPayeReshtehId: string;
  chapter?: string | null;
  subtitle?: string | null;
}) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");

  const html = typeof input.html === "string" ? input.html : "";
  if (!html.trim()) return error("محتوای فایل خالی است");
  if (html.length > 100 * 1024 * 1024) {
    return error("حجم فایل HTML بیش از حد مجاز است (حداکثر ۱۰۰ مگابایت)");
  }

  try {
    const lesson = await resolveLesson(input.darsPayeReshtehId);
    if (!lesson) return error("درس انتخابی یافت نشد");

    const parsed = parseMontaHtml(html);
    if (parsed.questions.length === 0) {
      return error(
        parsed.warnings[0] ||
          "هیچ سوالی در فایل پیدا نشد. فایل باید خروجی ذخیره‌شده صفحه بانک سوال مونتا باشد.",
      );
    }

    const overrideChapter = cleanNullable(input.chapter);
    const overrideSubtitle = cleanNullable(input.subtitle);

    let created = 0;
    let updated = 0;

    for (const q of parsed.questions) {
      const sourceRef = `${input.darsPayeReshtehId}:${q.sourceRef}`;
      const isMultipleChoice = q.type === "MULTIPLE_CHOICE";
      const commonData = {
        chapter: overrideChapter ?? q.chapter ?? parsed.detectedChapter,
        subtitle:
          overrideSubtitle ?? q.subtitle ?? parsed.detectedSubtitle,
        sourceLessonTitle: q.lessonTitle ?? null,
        type: q.type as OnlineQuestionType,
        text: q.text,
        textHtml: q.textHtml,
        options: isMultipleChoice ? q.options : Prisma.DbNull,
        optionsHtml:
          isMultipleChoice && q.optionsHtml.length === q.options.length
            ? q.optionsHtml
            : Prisma.DbNull,
        correctOption: isMultipleChoice ? q.correctOption : null,
        difficulty: q.difficulty,
        imageData: q.imageData,
        answerText: q.answerText,
        answerHtml: q.answerHtml,
        source: "monta",
        sourceRef,
        createdByUsername: master.username,
      };

      const existing = await prisma.questionBankItem.findUnique({
        where: {
          source_sourceRef: { source: "monta", sourceRef },
        },
        select: { id: true },
      });

      if (existing) {
        await prisma.questionBankItem.update({
          where: { id: existing.id },
          data: {
            ...commonData,
            darsPayeReshteh: { connect: { id: input.darsPayeReshtehId } },
            paye: { connect: { id: lesson.payeId } },
            isActive: true,
          },
        });
        updated += 1;
      } else {
        await prisma.questionBankItem.create({
          data: {
            ...commonData,
            darsPayeReshtehId: input.darsPayeReshtehId,
            payeId: lesson.payeId,
          },
        });
        created += 1;
      }
    }

    revalidatePath(QUESTION_BANK_ROUTE);
    return success({
      created,
      updated,
      total: parsed.questions.length,
      warnings: parsed.warnings,
      detected: {
        lessonTitle: parsed.detectedLessonTitle,
        chapter: parsed.detectedChapter,
        subtitle: parsed.detectedSubtitle,
      },
    });
  } catch (err: any) {
    console.error("importQuestionBankFromHtml error:", err);
    return error(err?.message || "خطا در ورود گروهی سوالات");
  }
}

// ==========================================
// ورود گروهی از اکسل/CSV (ردیف‌های آماده‌شده در کلاینت)
// ==========================================

export type QuestionBankBulkRow = {
  text: string;
  chapter?: string | null;
  subtitle?: string | null;
  sourceLessonTitle?: string | null;
  type?: string | null;
  options: string[];
  correctOption?: number | null;
  difficulty?: string | null;
  imageData?: string | null;
  answerText?: string | null;
  sourceRef?: string | null;
};

export async function bulkCreateQuestionBankItems(input: {
  darsPayeReshtehId: string;
  rows: QuestionBankBulkRow[];
  source?: string;
}) {
  const master = await requireMaster();
  if (!master) return error("شما دسترسی لازم را ندارید");

  if (!Array.isArray(input.rows) || input.rows.length === 0) {
    return error("هیچ ردیفی برای ثبت وجود ندارد");
  }
  if (input.rows.length > 500) {
    return error("در هر بار حداکثر ۵۰۰ سوال قابل ثبت است");
  }

  try {
    const lesson = await resolveLesson(input.darsPayeReshtehId);
    if (!lesson) return error("درس انتخابی یافت نشد");

    let created = 0;
    const warnings: string[] = [];

    for (let i = 0; i < input.rows.length; i++) {
      const row = input.rows[i];
      try {
        const validated = validateQuestion(
          {
            darsPayeReshtehId: input.darsPayeReshtehId,
            chapter: row.chapter,
            subtitle: row.subtitle,
            type: row.type,
            text: row.text,
            options: row.options,
            correctOption: row.correctOption,
            difficulty: row.difficulty,
            imageData: row.imageData,
            answerText: row.answerText,
          },
          { allowMissingCorrect: true },
        );

        const source = input.source === "monta" ? "monta" : "excel";
        const sourceRef = cleanNullable(row.sourceRef);

        if (sourceRef) {
          await prisma.questionBankItem.upsert({
            where: {
              source_sourceRef: { source, sourceRef },
            },
            update: {
              darsPayeReshteh: { connect: { id: validated.darsPayeReshtehId } },
              paye: { connect: { id: lesson.payeId } },
              chapter: validated.chapter,
              subtitle: validated.subtitle,
              sourceLessonTitle: cleanNullable(row.sourceLessonTitle),
              type: validated.type,
              text: validated.text,
              options: validated.options ?? undefined,
              correctOption: validated.correctOption,
              difficulty: validated.difficulty,
              imageData: validated.imageData,
              answerText: validated.answerText,
              isActive: true,
            },
            create: {
              darsPayeReshtehId: validated.darsPayeReshtehId,
              payeId: lesson.payeId,
              chapter: validated.chapter,
              subtitle: validated.subtitle,
              sourceLessonTitle: cleanNullable(row.sourceLessonTitle),
              type: validated.type,
              text: validated.text,
              options: validated.options ?? undefined,
              correctOption: validated.correctOption,
              difficulty: validated.difficulty,
              imageData: validated.imageData,
              answerText: validated.answerText,
              source,
              sourceRef,
              createdByUsername: master.username,
            },
          });
        } else {
          await prisma.questionBankItem.create({
            data: {
              darsPayeReshtehId: validated.darsPayeReshtehId,
              payeId: lesson.payeId,
              chapter: validated.chapter,
              subtitle: validated.subtitle,
              sourceLessonTitle: cleanNullable(row.sourceLessonTitle),
              type: validated.type,
              text: validated.text,
              options: validated.options ?? undefined,
              correctOption: validated.correctOption,
              difficulty: validated.difficulty,
              imageData: validated.imageData,
              answerText: validated.answerText,
              source,
              createdByUsername: master.username,
            },
          });
        }
        created += 1;
      } catch (err: any) {
        warnings.push(`ردیف ${i + 2}: ${err?.message || "نامعتبر"}`);
      }
    }

    revalidatePath(QUESTION_BANK_ROUTE);
    return success({ created, warnings, total: input.rows.length });
  } catch (err: any) {
    console.error("bulkCreateQuestionBankItems error:", err);
    return error(err?.message || "خطا در ثبت گروهی سوالات");
  }
}
