"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  Plus,
  Trash2,
  Save,
  Clock,
  FileQuestion,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Users,
  Printer,
  GripVertical,
  UserCheck,
  ScanLine,
  Loader2,
  ChevronDown,
} from "lucide-react";

import BackButton from "@/components/widgets/Elements/BackButton";
import {
  getOnlineExamDesignData,
  saveOnlineExamDesign,
  getExamPaperData,
} from "@/actions/onlineExamActions";
import DateTimeField from "@/components/exam/DateTimeField";
import QuestionBankPicker, {
  type BankPickedQuestion,
} from "@/components/exam/QuestionBankPicker";
import ExamSheetPrint from "@/components/exam/ExamSheetPrint";
import ExamBookletPrint from "@/components/exam/ExamBookletPrint";
import AnswerSheetsPrint from "@/components/exam/AnswerSheetsPrint";
import type { PrintQuestion } from "@/components/exam/types";
import { mathTextToPlain } from "@/lib/questionBank/formatMathText";

type QType = "MULTIPLE_CHOICE" | "FILL_BLANK" | "DESCRIPTIVE" | "PHOTO";

const QUESTION_TYPE_LABELS: Record<QType, string> = {
  MULTIPLE_CHOICE: "چند گزینه‌ای",
  FILL_BLANK: "جای خالی",
  DESCRIPTIVE: "تشریحی",
  PHOTO: "آپلود عکس",
};

const SCORE_OPTIONS = Array.from(
  { length: 80 },
  (_, i) => Math.round((i + 1) * 0.25 * 100) / 100,
);

type ServerExam = {
  id: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  isActive: boolean;
  questions: {
    id: string;
    darsPayeReshtehId: string;
    type: QType;
    text: string;
    textHtml?: string | null;
    options: string[];
    optionsHtml?: string[] | null;
    correctOption: number | null;
    imageData?: string | null;
    answerText?: string | null;
    answerHtml?: string | null;
    score: number;
    order: number;
  }[];
};

type ServerGroup = {
  key: string;
  mode: "COLLECTIVE" | "SEPARATE";
  payeId: number;
  payeTitle: string;
  reshtehTahsiliId: number;
  reshtehTitle: string;
  klassId?: string;
  klassTitle?: string | null;
  darsPayeReshtehId?: string;
  lessonTitle?: string;
  exam: ServerExam | null;
  lessons: {
    id: string;
    title: string;
    klassTitles: string[];
    klassIds?: string[];
    assignedTeacherName?: string | null;
  }[];
};

type LocalQuestion = {
  tempId: string;
  darsPayeReshtehId: string;
  type: QType;
  text: string;
  textHtml: string | null;
  options: string[];
  optionsHtml: string[] | null;
  correctOption: number | null;
  imageData: string | null;
  answerText: string | null;
  answerHtml: string | null;
  score: number;
};

type LocalGroup = Omit<ServerGroup, "exam"> & {
  examId: string | null;
  startAt: Date | null;
  endAt: Date | null;
  durationMinutes: string;
  isActive: boolean;
  questions: LocalQuestion[];
};

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function newQuestion(darsPayeReshtehId: string): LocalQuestion {
  return {
    tempId: makeId(),
    darsPayeReshtehId,
    type: "MULTIPLE_CHOICE",
    text: "",
    textHtml: null,
    options: ["", "", "", ""],
    optionsHtml: null,
    correctOption: 0,
    imageData: null,
    answerText: null,
    answerHtml: null,
    score: 1,
  };
}

export default function OnlineExamDesigner({
  gradePeriodId,
}: {
  gradePeriodId: string;
}) {
  const [groups, setGroups] = useState<LocalGroup[]>([]);
  const [periodTitle, setPeriodTitle] = useState("");
  const [mode, setMode] = useState<"COLLECTIVE" | "SEPARATE">("SEPARATE");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bankPickerLesson, setBankPickerLesson] = useState<{
    groupKey: string;
    lessonId: string;
    lessonTitle: string;
  } | null>(null);
  const [schoolTitle, setSchoolTitle] = useState("");
  const [printSheet, setPrintSheet] = useState<{
    groupKey: string;
    lessonId: string | null;
  } | null>(null);
  const [bookletGroupKey, setBookletGroupKey] = useState<string | null>(null);
  const [printAnswers, setPrintAnswers] = useState<{
    examId: string;
    examTitle: string;
    schoolTitle: string;
    startAt: Date | string | null;
    endAt: Date | string | null;
    questionCount: number;
    students: {
      enrollmentId: string;
      studentName: string;
      nationalCode: string;
      klassTitle: string;
    }[];
  } | null>(null);
  const [loadingAnswersKey, setLoadingAnswersKey] = useState<string | null>(
    null,
  );
  const [dragLesson, setDragLesson] = useState<{
    groupKey: string;
    lessonId: string;
  } | null>(null);
  const [dragOverLesson, setDragOverLesson] = useState<{
    groupKey: string;
    lessonId: string;
  } | null>(null);
  const [collapsedLessons, setCollapsedLessons] = useState<
    Record<string, boolean>
  >({});
  const [dragQuestion, setDragQuestion] = useState<{
    groupKey: string;
    lessonId: string;
    tempId: string;
  } | null>(null);
  const [dragOverQuestion, setDragOverQuestion] = useState<string | null>(
    null,
  );

  async function load() {
    setLoading(true);
    setLoadError(null);
    const res = await getOnlineExamDesignData(gradePeriodId);
    if (res.status === "error") {
      setLoadError(res.error);
      setGroups([]);
      setLoading(false);
      return;
    }

    const data = res.data as {
      period: {
        title: string;
        mode: "COLLECTIVE" | "SEPARATE";
        schoolTitle?: string;
      };
      groups: ServerGroup[];
    };
    setPeriodTitle(data.period.title);
    setMode(data.period.mode);
    setSchoolTitle(data.period.schoolTitle ?? "");

    setGroups(
      data.groups.map((g) => ({
        key: g.key,
        mode: g.mode,
        payeId: g.payeId,
        payeTitle: g.payeTitle,
        reshtehTahsiliId: g.reshtehTahsiliId,
        reshtehTitle: g.reshtehTitle,
        klassId: g.klassId,
        klassTitle: g.klassTitle,
        darsPayeReshtehId: g.darsPayeReshtehId,
        lessonTitle: g.lessonTitle,
        lessons: g.lessons,
        examId: g.exam?.id ?? null,
        startAt: g.exam ? new Date(g.exam.startAt) : null,
        endAt: g.exam ? new Date(g.exam.endAt) : null,
        durationMinutes: String(g.exam?.durationMinutes ?? 30),
        isActive: g.exam?.isActive ?? true,
        questions: (g.exam?.questions ?? []).map((q) => ({
          tempId: q.id,
          darsPayeReshtehId: q.darsPayeReshtehId,
          type: q.type,
          text: mathTextToPlain(q.text),
          textHtml: q.textHtml ?? null,
          options:
            Array.isArray(q.options) && q.options.length > 0
              ? q.options.map((option) => mathTextToPlain(option))
              : ["", "", "", ""],
          optionsHtml:
            Array.isArray(q.optionsHtml) && q.optionsHtml.length > 0
              ? (q.optionsHtml as string[])
              : null,
          correctOption: q.correctOption,
          imageData: q.imageData ?? null,
          answerText: q.answerText ?? null,
          answerHtml: q.answerHtml ?? null,
          score: q.score,
        })),
      })),
    );
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradePeriodId]);

  const updateGroup = (key: string, updater: (g: LocalGroup) => LocalGroup) => {
    setGroups((prev) => prev.map((g) => (g.key === key ? updater(g) : g)));
  };

  const lessonKey = (groupKey: string, lessonId: string) =>
    `${groupKey}::${lessonId}`;

  const toggleLesson = (groupKey: string, lessonId: string) => {
    const key = lessonKey(groupKey, lessonId);
    setCollapsedLessons((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

  const openLesson = (groupKey: string, lessonId: string) => {
    const key = lessonKey(groupKey, lessonId);
    setCollapsedLessons((prev) =>
      prev[key] === false ? prev : { ...prev, [key]: false },
    );
  };

  const reorderQuestions = (
    groupKey: string,
    lessonId: string,
    sourceId: string,
    targetId: string,
  ) => {
    if (sourceId === targetId) return;
    updateGroup(groupKey, (g) => {
      const from = g.questions.findIndex((q) => q.tempId === sourceId);
      const to = g.questions.findIndex((q) => q.tempId === targetId);
      if (from < 0 || to < 0) return g;
      const source = g.questions[from];
      const target = g.questions[to];
      if (
        source.darsPayeReshtehId !== lessonId ||
        target.darsPayeReshtehId !== lessonId
      ) {
        return g;
      }
      const nextQuestions = [...g.questions];
      nextQuestions.splice(from, 1);
      const targetIndex = nextQuestions.findIndex(
        (q) => q.tempId === targetId,
      );
      if (targetIndex < 0) return g;
      nextQuestions.splice(targetIndex + (from < to ? 1 : 0), 0, source);
      return { ...g, questions: nextQuestions };
    });
  };

  const reorderLessons = (
    groupKey: string,
    sourceLessonId: string,
    targetLessonId: string,
  ) => {
    if (sourceLessonId === targetLessonId) return;
    setGroups((prev) =>
      prev.map((g) => {
        if (g.key !== groupKey) return g;
        const from = g.lessons.findIndex((l) => l.id === sourceLessonId);
        const to = g.lessons.findIndex((l) => l.id === targetLessonId);
        if (from < 0 || to < 0) return g;
        const nextLessons = [...g.lessons];
        const [moved] = nextLessons.splice(from, 1);
        nextLessons.splice(to, 0, moved);
        const orderedQuestions = nextLessons.flatMap((l) =>
          g.questions.filter((q) => q.darsPayeReshtehId === l.id),
        );
        const leftovers = g.questions.filter(
          (q) => !nextLessons.some((l) => l.id === q.darsPayeReshtehId),
        );
        return {
          ...g,
          lessons: nextLessons,
          questions: [...orderedQuestions, ...leftovers],
        };
      }),
    );
  };

  const openAnswerSheets = async (g: LocalGroup) => {
    const examId = g.examId;
    if (!examId) {
      toast.error("برای چاپ پاسخ‌برگ ابتدا طراحی آزمون را ذخیره کنید.");
      return;
    }
    setLoadingAnswersKey(g.key);
    try {
      const res = await getExamPaperData(examId);
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      const data = res.data as {
        exam: {
          schoolTitle: string;
          startAt: string;
          endAt: string;
        };
        questions: unknown[];
        students: {
          enrollmentId: string;
          studentName: string;
          nationalCode: string;
          klassTitle: string;
        }[];
      };
      setPrintAnswers({
        examId,
        examTitle:
          g.mode === "COLLECTIVE"
            ? `${g.payeTitle}${g.reshtehTitle ? ` - ${g.reshtehTitle}` : ""}`
            : `${g.klassTitle ?? ""}${g.lessonTitle ? ` - ${g.lessonTitle}` : ""}`,
        schoolTitle: data.exam.schoolTitle || schoolTitle,
        startAt: g.startAt ?? data.exam.startAt,
        endAt: g.endAt ?? data.exam.endAt,
        questionCount: data.questions.length,
        students: data.students,
      });
    } catch (err: any) {
      toast.error(err?.message || "خطا در دریافت اطلاعات پاسخ‌برگ");
    } finally {
      setLoadingAnswersKey(null);
    }
  };

  const addQuestion = (key: string, lessonId: string) => {
    openLesson(key, lessonId);
    updateGroup(key, (g) => ({
      ...g,
      questions: [...g.questions, newQuestion(lessonId)],
    }));
  };

  const addQuestionsFromBank = (
    groupKey: string,
    lessonId: string,
    picked: BankPickedQuestion[],
    score: number,
  ) => {
    updateGroup(groupKey, (g) => ({
      ...g,
      questions: [
        ...g.questions,
        ...picked.map((q) => ({
          tempId: makeId(),
          darsPayeReshtehId: lessonId,
          type: q.type as QType,
          text: mathTextToPlain(q.text),
          textHtml: q.textHtml ?? null,
          options:
            Array.isArray(q.options) && q.options.length > 0
              ? q.options.map((option) => mathTextToPlain(option))
              : ["", "", "", ""],
          optionsHtml:
            Array.isArray(q.optionsHtml) && q.optionsHtml.length > 0
              ? q.optionsHtml
              : null,
          correctOption: q.correctOption,
          imageData: q.imageData,
          answerText: q.answerText,
          answerHtml: q.answerHtml ?? null,
          score,
        })),
      ],
    }));
    toast.success(`${picked.length} سوال از بانک اضافه شد.`);
    openLesson(groupKey, lessonId);
  };

  const updateQuestion = (
    key: string,
    tempId: string,
    updater: (q: LocalQuestion) => LocalQuestion,
  ) => {
    updateGroup(key, (g) => ({
      ...g,
      questions: g.questions.map((q) =>
        q.tempId === tempId ? updater(q) : q,
      ),
    }));
  };

  const removeQuestion = (key: string, tempId: string) => {
    updateGroup(key, (g) => ({
      ...g,
      questions: g.questions.filter((q) => q.tempId !== tempId),
    }));
  };

  const groupTotalScore = useMemo(() => {
    const map: Record<string, number> = {};
    for (const g of groups) {
      map[g.key] = g.questions.reduce(
        (sum, q) => sum + (Number(q.score) || 0),
        0,
      );
    }
    return map;
  }, [groups]);

  async function handleSave() {
    const payload: any[] = [];

    try {
      for (const g of groups) {
        const hasAnyDate = !!g.startAt || !!g.endAt;
        if (!hasAnyDate) {
          if (g.questions.length > 0) {
            toast.error(
              `برای «${g.mode === "COLLECTIVE" ? `${g.payeTitle} - ${g.reshtehTitle}` : `${g.klassTitle} - ${g.lessonTitle}`}» ابتدا تاریخ شروع و پایان را مشخص کنید.`,
            );
            return;
          }
          continue;
        }
        if (!g.startAt || !g.endAt) {
          toast.error("تاریخ شروع و پایان آزمون باید هر دو مشخص شوند.");
          return;
        }
        if (g.startAt >= g.endAt) {
          toast.error("تاریخ شروع آزمون باید قبل از تاریخ پایان باشد.");
          return;
        }
        const duration = Number(g.durationMinutes);
        if (!Number.isInteger(duration) || duration <= 0) {
          toast.error("مدت آزمون باید عددی صحیح و بزرگ‌تر از صفر باشد.");
          return;
        }
        if (g.questions.length === 0) {
          toast.error(
            `برای «${g.mode === "COLLECTIVE" ? `${g.payeTitle} - ${g.reshtehTitle}` : `${g.klassTitle} - ${g.lessonTitle}`}» حداقل یک سوال اضافه کنید.`,
          );
          return;
        }

        // در حالت مجموعه‌ای، ترتیب سوالات بر اساس ترتیب دروس (پس از جابه‌جایی
        // دستی) تعیین می‌شود تا ترتیب دروس نیز در سرور ذخیره شود.
        const sourceQuestions =
          g.mode === "COLLECTIVE"
            ? [
                ...g.lessons.flatMap((lesson) =>
                  g.questions.filter(
                    (q) => q.darsPayeReshtehId === lesson.id,
                  ),
                ),
                ...g.questions.filter(
                  (q) =>
                    !g.lessons.some(
                      (lesson) => lesson.id === q.darsPayeReshtehId,
                    ),
                ),
              ]
            : g.questions;
        const questions = sourceQuestions.map((q) => {
          const text = q.text.trim();
          if (!text) {
            throw new Error("متن سوال نمی‌تواند خالی باشد.");
          }
          const score = Number(q.score);
          if (!Number.isFinite(score) || score <= 0) {
            throw new Error("بارم سوال نامعتبر است.");
          }
          let options: string[] = [];
          let optionsHtml: string[] | null = null;
          let correctOption: number | null = null;
          if (q.type === "MULTIPLE_CHOICE") {
            const entries = q.options
              .map((opt, index) => ({ text: opt.trim(), index }))
              .filter((o) => o.text.length > 0);
            if (entries.length < 2) {
              throw new Error("سوال چندگزینه‌ای باید حداقل دو گزینه داشته باشد.");
            }
            if (q.correctOption === null) {
              throw new Error("گزینه صحیح سوال چندگزینه‌ای را انتخاب کنید.");
            }
            const idx = entries.findIndex(
              (o) => o.index === q.correctOption,
            );
            if (idx < 0) {
              throw new Error("گزینه صحیح سوال چندگزینه‌ای مشخص نشده است.");
            }
            options = entries.map((o) => o.text);
            if (
              Array.isArray(q.optionsHtml) &&
              q.optionsHtml.length === q.options.length &&
              entries.length === q.options.length
            ) {
              optionsHtml = entries.map((o) => q.optionsHtml![o.index] ?? "");
            }
            correctOption = idx;
          }
          return {
            darsPayeReshtehId: q.darsPayeReshtehId,
            type: q.type,
            text,
            textHtml: q.textHtml,
            options,
            optionsHtml,
            correctOption,
            imageData: q.imageData,
            answerText: q.answerText,
            answerHtml: q.answerHtml,
            score,
          };
        });

        payload.push({
          mode: g.mode,
          payeId: g.mode === "COLLECTIVE" ? g.payeId : null,
          reshtehTahsiliId:
            g.mode === "COLLECTIVE" ? g.reshtehTahsiliId : null,
          klassId: g.mode === "SEPARATE" ? g.klassId : null,
          darsPayeReshtehId:
            g.mode === "SEPARATE" ? g.darsPayeReshtehId : null,
          startAt: g.startAt.toISOString(),
          endAt: g.endAt.toISOString(),
          durationMinutes: duration,
          isActive: g.isActive,
          questions,
        });
      }
    } catch (err: any) {
      toast.error(err?.message || "خطا در پردازش سوالات");
      return;
    }

    if (payload.length === 0) {
      toast.error("هیچ آزمونی برای ذخیره وجود ندارد.");
      return;
    }

    setSaving(true);
    try {
      const res = await saveOnlineExamDesign(gradePeriodId, payload);
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success("طراحی آزمون آنلاین با موفقیت ذخیره شد.");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "خطا در ذخیره طراحی آزمون");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-10 text-sm text-zinc-500">
        در حال بارگذاری...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <BackButton
          href="/dashboard/manager/grade-periods"
          label="بازگشت به دوره‌های ثبت نمره"
        />
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {loadError}
        </div>
      </div>
    );
  }

  const sheetGroup = printSheet
    ? (groups.find((g) => g.key === printSheet.groupKey) ?? null)
    : null;
  const sheetLesson =
    sheetGroup && printSheet?.lessonId
      ? (sheetGroup.lessons.find((l) => l.id === printSheet.lessonId) ?? null)
      : null;
  const sheetQuestions: PrintQuestion[] = sheetGroup
    ? (sheetLesson
        ? sheetGroup.questions.filter(
            (q) => q.darsPayeReshtehId === sheetLesson.id,
          )
        : sheetGroup.questions
      ).map((q) => ({
        id: q.tempId,
        darsPayeReshtehId: q.darsPayeReshtehId,
        type: q.type,
        text: q.text,
        textHtml: q.textHtml,
        options: q.options,
        optionsHtml: q.optionsHtml,
        imageData: q.imageData,
        answerText: q.answerText,
        answerHtml: q.answerHtml,
        score: q.score,
      }))
    : [];
  const bookletGroup = bookletGroupKey
    ? (groups.find((g) => g.key === bookletGroupKey) ?? null)
    : null;

  return (
    <div className="space-y-4 pb-24">
      <div className="rounded-xl bg-gradient-to-l from-fuchsia-600 to-purple-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <FileQuestion size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">طراحی آزمون آنلاین</h1>
            <p className="mt-1 text-sm text-fuchsia-100">
              {schoolTitle ? `${schoolTitle} • ${periodTitle}` : periodTitle}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackButton
          href="/dashboard/manager/grade-periods"
          label="بازگشت به دوره‌های ثبت نمره"
        />
        <Link
          href={`/dashboard/manager/grade-periods/${gradePeriodId}/delegation`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
        >
          <UserCheck size={15} />
          تفویض طراحی به معلمان
        </Link>
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs leading-6 text-blue-800">
        {mode === "COLLECTIVE" ? (
          <>
            حالت این دوره <strong>مجموعه‌ای</strong> است؛ برای هر پایه و رشته یک
            آزمون مشترک با یک بازه زمانی و مدت پاسخ‌دهی تعریف می‌شود. سوالات هر
            درس را در بخش همان درس ثبت کنید.
          </>
        ) : (
          <>
            حالت این دوره <strong>جدا</strong> است؛ برای هر کلاس و درس، بازه
            زمانی، مدت پاسخ‌دهی و سوالات مستقل تعریف می‌شود.
          </>
        )}
        <div className="mt-1">
          بارم هر سوال از ۰/۲۵ شروع می‌شود و به صورت پله‌ای ۰/۲۵ افزایش می‌یابد.
        </div>
      </div>

      {groups.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          درسی برای طراحی آزمون در این دوره وجود ندارد.
        </div>
      )}

      <div className="space-y-4">
        {groups.map((group) => {
          const title =
            group.mode === "COLLECTIVE"
              ? `${group.payeTitle} - ${group.reshtehTitle}`
              : `${group.klassTitle} - ${group.lessonTitle}`;

          return (
            <div
              key={group.key}
              className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50 p-4">
                <div className="flex items-center gap-2">
                  {group.mode === "COLLECTIVE" ? (
                    <Users size={18} className="text-fuchsia-600" />
                  ) : (
                    <BookOpen size={18} className="text-emerald-600" />
                  )}
                  <div>
                    <h2 className="text-sm font-bold text-zinc-800">{title}</h2>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {group.questions.length} سوال • مجموع بارم:{" "}
                      {groupTotalScore[group.key] ?? 0}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {group.mode === "COLLECTIVE" && (
                    <button
                      type="button"
                      onClick={() => setBookletGroupKey(group.key)}
                      disabled={group.questions.length === 0}
                      className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-fuchsia-700 hover:bg-fuchsia-50 disabled:opacity-50"
                    >
                      <Printer size={13} />
                      چاپ دفترچه آزمون
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAnswerSheets(group)}
                    disabled={
                      !group.examId || loadingAnswersKey === group.key
                    }
                    title={
                      !group.examId
                        ? "برای چاپ پاسخ‌برگ ابتدا طراحی را ذخیره کنید"
                        : ""
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {loadingAnswersKey === group.key ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Printer size={13} />
                    )}
                    چاپ پاسخ‌برگ
                  </button>
                  {group.examId && (
                    <>
                      <Link
                        href={`/dashboard/manager/exams/${group.examId}/print`}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
                      >
                        <Printer size={13} />
                        چاپ برگه و پاسخ‌برگ
                      </Link>
                      <Link
                        href={`/dashboard/manager/exams/${group.examId}/scan`}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-sky-700 hover:bg-sky-50"
                      >
                        <ScanLine size={13} />
                        اسکن پاسخ‌برگ‌ها
                      </Link>
                    </>
                  )}
                  <label className="flex items-center gap-2 text-xs text-zinc-600">
                    <input
                      type="checkbox"
                      checked={group.isActive}
                      onChange={(e) =>
                        updateGroup(group.key, (g) => ({
                          ...g,
                          isActive: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-zinc-300 text-emerald-600"
                    />
                    آزمون فعال باشد
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-b border-zinc-100 p-4 sm:grid-cols-3">
                <DateTimeField
                  label="تاریخ و ساعت شروع"
                  value={group.startAt}
                  onChange={(v) =>
                    updateGroup(group.key, (g) => ({ ...g, startAt: v }))
                  }
                />
                <DateTimeField
                  label="تاریخ و ساعت پایان"
                  value={group.endAt}
                  onChange={(v) =>
                    updateGroup(group.key, (g) => ({ ...g, endAt: v }))
                  }
                />
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600">
                    مدت آزمون (دقیقه)
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-zinc-300 p-2">
                    <Clock size={14} className="text-zinc-400" />
                    <input
                      type="number"
                      min={1}
                      value={group.durationMinutes}
                      onChange={(e) =>
                        updateGroup(group.key, (g) => ({
                          ...g,
                          durationMinutes: e.target.value,
                        }))
                      }
                      className="w-full border-0 bg-transparent text-xs outline-none"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 p-4">
                {group.mode === "COLLECTIVE" && group.lessons.length > 1 && (
                  <p className="rounded-lg bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500">
                    برای تغییر ترتیب دروس در آزمون و دفترچه چاپی، دستگیره کنار
                    نام هر درس را بکشید و در جای دلخواه رها کنید.
                  </p>
                )}
                {group.lessons.map((lesson) => {
                  const lessonQuestions = group.questions.filter(
                    (q) => q.darsPayeReshtehId === lesson.id,
                  );
                  const isDragTarget =
                    dragOverLesson?.groupKey === group.key &&
                    dragOverLesson?.lessonId === lesson.id;
                  const isDragging =
                    dragLesson?.groupKey === group.key &&
                    dragLesson?.lessonId === lesson.id;
                  const lessonCollapseKey = lessonKey(group.key, lesson.id);
                  const isCollapsed =
                    collapsedLessons[lessonCollapseKey] !== false;
                  return (
                    <div
                      key={lesson.id}
                      onDragOver={(e) => {
                        if (group.mode !== "COLLECTIVE") return;
                        if (
                          !dragLesson ||
                          dragLesson.groupKey !== group.key
                        )
                          return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (
                          dragOverLesson?.groupKey !== group.key ||
                          dragOverLesson?.lessonId !== lesson.id
                        ) {
                          setDragOverLesson({
                            groupKey: group.key,
                            lessonId: lesson.id,
                          });
                        }
                      }}
                      onDrop={(e) => {
                        if (group.mode !== "COLLECTIVE") return;
                        e.preventDefault();
                        if (
                          dragLesson &&
                          dragLesson.groupKey === group.key &&
                          dragLesson.lessonId !== lesson.id
                        ) {
                          reorderLessons(
                            group.key,
                            dragLesson.lessonId,
                            lesson.id,
                          );
                        }
                        setDragLesson(null);
                        setDragOverLesson(null);
                      }}
                      className={`rounded-lg border bg-white ${
                        isDragTarget
                          ? "border-fuchsia-400 ring-2 ring-fuchsia-200"
                          : "border-zinc-200"
                      } ${isDragging ? "opacity-60" : ""}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 p-3">
                        <div className="flex items-start gap-2">
                          {group.mode === "COLLECTIVE" && (
                            <span
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData(
                                  "text/plain",
                                  `${group.key}::${lesson.id}`,
                                );
                                setDragLesson({
                                  groupKey: group.key,
                                  lessonId: lesson.id,
                                });
                              }}
                              onDragEnd={() => {
                                setDragLesson(null);
                                setDragOverLesson(null);
                              }}
                              title="برای تغییر ترتیب درس بکشید"
                              className="mt-0.5 inline-flex cursor-grab items-center rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 active:cursor-grabbing"
                            >
                              <GripVertical size={16} />
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleLesson(group.key, lesson.id)}
                            aria-expanded={!isCollapsed}
                            title={
                              isCollapsed
                                ? "نمایش سوالات این درس"
                                : "بستن سوالات این درس"
                            }
                            className="mt-0.5 inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100"
                          >
                            <ChevronDown
                              size={14}
                              className={`transition-transform ${
                                isCollapsed ? "" : "rotate-180"
                              }`}
                            />
                            {lessonQuestions.length.toLocaleString("fa-IR")} سوال
                          </button>
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-zinc-800">
                              {lesson.title}
                            </span>
                            {lesson.assignedTeacherName && (
                              <span className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                                <UserCheck size={11} />
                                طراح: {lesson.assignedTeacherName}
                              </span>
                            )}
                            {lesson.klassTitles.length > 0 && (
                              <span className="mt-0.5 text-[10px] text-zinc-500">
                                کلاس‌ها: {lesson.klassTitles.join("، ")}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setPrintSheet({
                                groupKey: group.key,
                                lessonId: lesson.id,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                          >
                            <Printer size={14} />
                            چاپ برگه این درس
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBankPickerLesson({
                                groupKey: group.key,
                                lessonId: lesson.id,
                                lessonTitle: lesson.title,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300 bg-white px-3 py-1.5 text-xs font-medium text-fuchsia-700 hover:bg-fuchsia-50"
                          >
                            <BookOpen size={14} />
                            افزودن از بانک سوال
                          </button>
                          <button
                            type="button"
                            onClick={() => addQuestion(group.key, lesson.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-fuchsia-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-fuchsia-700"
                          >
                            <Plus size={14} />
                            افزودن سوال
                          </button>
                        </div>
                      </div>

                      {!isCollapsed && (
                      <div className="space-y-3 p-3">
                        {lessonQuestions.length > 1 && (
                          <p className="rounded-lg bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500">
                            برای تغییر ترتیب سوالات این درس، دستگیره کنار شماره
                            سوال را بکشید و در جای دلخواه رها کنید.
                          </p>
                        )}
                        {lessonQuestions.length === 0 && (
                          <p className="py-3 text-center text-xs text-zinc-400">
                            هنوز سوالی برای این درس ثبت نشده است.
                          </p>
                        )}

                        {lessonQuestions.map((q, index) => {
                          const isQuestionDragging =
                            dragQuestion?.groupKey === group.key &&
                            dragQuestion?.lessonId === lesson.id &&
                            dragQuestion?.tempId === q.tempId;
                          const isQuestionDropTarget =
                            dragOverQuestion !== null &&
                            dragOverQuestion ===
                              `${group.key}::${lesson.id}::${q.tempId}` &&
                            !isQuestionDragging;
                          return (
                          <div
                            key={q.tempId}
                            onDragOver={(e) => {
                              if (
                                !dragQuestion ||
                                dragQuestion.groupKey !== group.key ||
                                dragQuestion.lessonId !== lesson.id
                              ) {
                                return;
                              }
                              if (dragQuestion.tempId === q.tempId) return;
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = "move";
                              const targetKey = `${group.key}::${lesson.id}::${q.tempId}`;
                              if (dragOverQuestion !== targetKey) {
                                setDragOverQuestion(targetKey);
                              }
                            }}
                            onDrop={(e) => {
                              if (
                                dragQuestion &&
                                dragQuestion.groupKey === group.key &&
                                dragQuestion.lessonId === lesson.id &&
                                dragQuestion.tempId !== q.tempId
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                reorderQuestions(
                                  group.key,
                                  lesson.id,
                                  dragQuestion.tempId,
                                  q.tempId,
                                );
                              }
                              setDragQuestion(null);
                              setDragOverQuestion(null);
                            }}
                            className={`rounded-lg border bg-zinc-50/50 p-3 transition-colors ${
                              isQuestionDropTarget
                                ? "border-fuchsia-400 ring-2 ring-fuchsia-200"
                                : "border-zinc-200"
                            } ${isQuestionDragging ? "opacity-60" : ""}`}
                          >
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData(
                                      "text/plain",
                                      `${group.key}::${lesson.id}::${q.tempId}`,
                                    );
                                    setDragQuestion({
                                      groupKey: group.key,
                                      lessonId: lesson.id,
                                      tempId: q.tempId,
                                    });
                                    setDragOverQuestion(null);
                                  }}
                                  onDragEnd={() => {
                                    setDragQuestion(null);
                                    setDragOverQuestion(null);
                                  }}
                                  title="برای تغییر ترتیب سوال بکشید"
                                  className="inline-flex cursor-grab items-center rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 active:cursor-grabbing"
                                >
                                  <GripVertical size={15} />
                                </span>
                                <span className="text-xs font-bold text-zinc-700">
                                  سوال {index + 1}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={q.type}
                                  onChange={(e) =>
                                    updateQuestion(
                                      group.key,
                                      q.tempId,
                                      (item) => ({
                                        ...item,
                                        type: e.target.value as QType,
                                      }),
                                    )
                                  }
                                  className="rounded-lg border border-zinc-300 bg-white p-1.5 text-xs"
                                >
                                  {(
                                    Object.keys(
                                      QUESTION_TYPE_LABELS,
                                    ) as QType[]
                                  ).map((t) => (
                                    <option key={t} value={t}>
                                      {QUESTION_TYPE_LABELS[t]}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={q.score}
                                  onChange={(e) =>
                                    updateQuestion(
                                      group.key,
                                      q.tempId,
                                      (item) => ({
                                        ...item,
                                        score: Number(e.target.value),
                                      }),
                                    )
                                  }
                                  className="rounded-lg border border-zinc-300 bg-white p-1.5 text-xs"
                                  title="بارم"
                                >
                                  {SCORE_OPTIONS.map((s) => (
                                    <option key={s} value={s}>
                                      بارم {s}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeQuestion(group.key, q.tempId)
                                  }
                                  className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                  title="حذف سوال"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            <textarea
                              value={q.text}
                              onChange={(e) =>
                                updateQuestion(group.key, q.tempId, (item) => ({
                                  ...item,
                                  text: e.target.value,
                                  textHtml: null,
                                }))
                              }
                              rows={2}
                              placeholder="متن سوال..."
                              className="w-full rounded-lg border border-zinc-300 bg-white p-2 text-sm"
                            />

                            {q.imageData && (
                              <div className="mt-2 flex items-center gap-2">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={q.imageData}
                                  alt="تصویر سوال"
                                  className="h-24 w-auto max-w-[220px] rounded-lg border border-zinc-200 bg-white object-contain p-1"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(
                                      group.key,
                                      q.tempId,
                                      (item) => ({
                                        ...item,
                                        imageData: null,
                                      }),
                                    )
                                  }
                                  className="rounded-lg border border-rose-200 px-2 py-1 text-[10px] text-rose-600 hover:bg-rose-50"
                                >
                                  حذف تصویر
                                </button>
                              </div>
                            )}

                            {q.type === "MULTIPLE_CHOICE" && (
                              <div className="mt-2 space-y-2">
                                <div className="text-[11px] font-medium text-zinc-500">
                                  گزینه‌ها (گزینه صحیح را انتخاب کنید)
                                </div>
                                {q.correctOption === null && (
                                  <div className="flex items-center gap-1 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
                                    <AlertCircle size={13} />
                                    گزینه صحیح این سوال مشخص نیست؛ یکی از
                                    گزینه‌ها را انتخاب کنید.
                                  </div>
                                )}
                                {q.options.map((opt, optIndex) => (
                                  <div
                                    key={optIndex}
                                    className="flex items-center gap-2"
                                  >
                                    <input
                                      type="radio"
                                      name={`correct-${q.tempId}`}
                                      checked={q.correctOption === optIndex}
                                      onChange={() =>
                                        updateQuestion(
                                          group.key,
                                          q.tempId,
                                          (item) => ({
                                            ...item,
                                            correctOption: optIndex,
                                          }),
                                        )
                                      }
                                      className="h-4 w-4"
                                      title="گزینه صحیح"
                                    />
                                    <input
                                      value={opt}
                                      onChange={(e) => {
                                        const nextOptions = [...q.options];
                                        nextOptions[optIndex] = e.target.value;
                                        updateQuestion(
                                          group.key,
                                          q.tempId,
                                          (item) => ({
                                            ...item,
                                            options: nextOptions,
                                            optionsHtml: null,
                                          }),
                                        );
                                      }}
                                      placeholder={`گزینه ${optIndex + 1}`}
                                      className="flex-1 rounded-lg border border-zinc-300 bg-white p-2 text-xs"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextOptions = q.options.filter(
                                          (_, i) => i !== optIndex,
                                        );
                                        let nextCorrect = q.correctOption;
                                        if (nextCorrect === optIndex)
                                          nextCorrect = 0;
                                        else if (
                                          nextCorrect !== null &&
                                          nextCorrect > optIndex
                                        )
                                          nextCorrect -= 1;
                                        updateQuestion(
                                          group.key,
                                          q.tempId,
                                          (item) => ({
                                            ...item,
                                            options: nextOptions,
                                            optionsHtml: null,
                                            correctOption: nextCorrect,
                                          }),
                                        );
                                      }}
                                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100"
                                      title="حذف گزینه"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(
                                      group.key,
                                      q.tempId,
                                      (item) => ({
                                        ...item,
                                        options: [...item.options, ""],
                                        optionsHtml: null,
                                      }),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] text-fuchsia-700 hover:underline"
                                >
                                  <Plus size={12} />
                                  افزودن گزینه
                                </button>
                              </div>
                            )}

                            {q.type === "PHOTO" && (
                              <div className="mt-2 flex items-center gap-1 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
                                <AlertCircle size={13} />
                                دانش‌آموز باید در پاسخ به این سوال تصویر آپلود
                                کند (حداکثر ۳۰۰ کیلوبایت).
                              </div>
                            )}

                            {(q.type === "FILL_BLANK" ||
                              q.type === "DESCRIPTIVE") && (
                              <div className="mt-2 flex items-center gap-1 rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-800">
                                <CheckCircle2 size={13} />
                                دانش‌آموز پاسخ را به صورت متنی تایپ می‌کند و
                                تصحیح آن بر عهده معلم است.
                              </div>
                            )}
                          </div>
                          );
                        })}
                      </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {groups.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <span className="text-xs text-zinc-500">
              {mode === "COLLECTIVE"
                ? "برای هر پایه و رشته یک آزمون مجموعه‌ای ذخیره می‌شود."
                : "برای هر کلاس و درس یک آزمون جدا ذخیره می‌شود."}
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-fuchsia-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-fuchsia-700 disabled:opacity-60"
            >
              <Save size={16} />
              {saving ? "در حال ذخیره..." : "ذخیره طراحی آزمون"}
            </button>
          </div>
        </div>
      )}

      {bankPickerLesson && (
        <QuestionBankPicker
          lessonId={bankPickerLesson.lessonId}
          lessonTitle={bankPickerLesson.lessonTitle}
          onClose={() => setBankPickerLesson(null)}
          onAdd={(picked, score) =>
            addQuestionsFromBank(
              bankPickerLesson.groupKey,
              bankPickerLesson.lessonId,
              picked,
              score,
            )
          }
        />
      )}

      {sheetGroup && (
        <ExamSheetPrint
          onClose={() => setPrintSheet(null)}
          schoolTitle={schoolTitle || "مدرسه"}
          lessonTitle={
            sheetLesson?.title ||
            sheetGroup.lessonTitle ||
            `${sheetGroup.payeTitle} - ${sheetGroup.reshtehTitle}`
          }
          gradeTitle={`${sheetGroup.payeTitle}${sheetGroup.reshtehTitle ? ` - ${sheetGroup.reshtehTitle}` : ""}${sheetGroup.mode === "SEPARATE" && sheetGroup.klassTitle ? ` - ${sheetGroup.klassTitle}` : ""}`}
          startAt={sheetGroup.startAt}
          endAt={sheetGroup.endAt}
          durationMinutes={Number(sheetGroup.durationMinutes) || null}
          periodTitle={periodTitle}
          questions={sheetQuestions}
        />
      )}

      {bookletGroup && (
        <ExamBookletPrint
          onClose={() => setBookletGroupKey(null)}
          schoolTitle={schoolTitle || "مدرسه"}
          periodTitle={periodTitle}
          payeTitle={bookletGroup.payeTitle}
          reshtehTitle={bookletGroup.reshtehTitle}
          startAt={bookletGroup.startAt}
          endAt={bookletGroup.endAt}
          durationMinutes={Number(bookletGroup.durationMinutes) || null}
          lessons={bookletGroup.lessons.map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            questions: bookletGroup.questions
              .filter((q) => q.darsPayeReshtehId === lesson.id)
              .map((q) => ({
                id: q.tempId,
                darsPayeReshtehId: q.darsPayeReshtehId,
                type: q.type,
                text: q.text,
                textHtml: q.textHtml,
                options: q.options,
                optionsHtml: q.optionsHtml,
                imageData: q.imageData,
                answerText: q.answerText,
                answerHtml: q.answerHtml,
                score: q.score,
              })),
          }))}
        />
      )}

      {printAnswers && (
        <AnswerSheetsPrint
          onClose={() => setPrintAnswers(null)}
          examId={printAnswers.examId}
          examTitle={printAnswers.examTitle}
          schoolTitle={printAnswers.schoolTitle}
          startAt={printAnswers.startAt}
          endAt={printAnswers.endAt}
          questionCount={printAnswers.questionCount}
          students={printAnswers.students}
        />
      )}
    </div>
  );
}
