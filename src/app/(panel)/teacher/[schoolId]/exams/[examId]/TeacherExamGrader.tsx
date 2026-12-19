"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Loader2,
  Users,
  FileQuestion,
  ImageIcon,
  Save,
  ClipboardCheck,
  Clock,
  Printer,
  ScanLine,
} from "lucide-react";
import {
  getOnlineExamGradingData,
  getStudentExamAnswersForGrading,
  gradeOnlineExamAnswer,
} from "@/actions/onlineExamActions";
import RichContent from "@/components/widgets/RichContent";
import RichAnswer from "@/components/widgets/RichAnswer";

type QType = "MULTIPLE_CHOICE" | "FILL_BLANK" | "DESCRIPTIVE" | "PHOTO";

const TYPE_LABELS: Record<QType, string> = {
  MULTIPLE_CHOICE: "چند گزینه‌ای",
  FILL_BLANK: "جای خالی",
  DESCRIPTIVE: "تشریحی",
  PHOTO: "آپلود عکس",
};

type GradingOverview = {
  exam: {
    id: string;
    periodTitle: string;
    mode: "COLLECTIVE" | "SEPARATE";
    title: string;
    startAt: string;
    endAt: string;
    durationMinutes: number;
  };
  lessons: { darsPayeReshtehId: string; title: string }[];
  attempts: {
    id: string;
    studentName: string;
    nationalCode: string;
    klassTitle: string;
    startedAt: string;
    submittedAt: string | null;
    totalScore: number | null;
    lessonIds: string[];
  }[];
};

type StudentAnswer = {
  id: string;
  selectedOption: number | null;
  textAnswer: string | null;
  imageData: string | null;
  isCorrect: boolean | null;
  score: number | null;
  isGraded: boolean;
};

type GradeQuestion = {
  id: string;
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
  answer: StudentAnswer | null;
};

type StudentSheet = {
  student: { name: string; nationalCode: string; klassTitle: string };
  attempt: {
    id: string;
    submittedAt: string | null;
    totalScore: number | null;
    lessonMaxScore: number;
    lessonRawScore: number;
    normalizedScore: number;
  };
  questions: GradeQuestion[];
};

function scoreOptions(max: number) {
  const count = Math.round(max * 4);
  return Array.from({ length: count + 1 }, (_, i) =>
    Math.round(i * 0.25 * 100) / 100,
  );
}

export default function TeacherExamGrader({
  schoolId,
  examId,
}: {
  schoolId: number;
  examId: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<GradingOverview | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string>("");
  const [selectedAttemptId, setSelectedAttemptId] = useState<string>("");
  const [sheet, setSheet] = useState<StudentSheet | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getOnlineExamGradingData(schoolId, examId);
    if (res.status === "error") {
      setError(res.error);
      setLoading(false);
      return;
    }
    const data = res.data as GradingOverview;
    setOverview(data);
    if (data.lessons.length > 0) {
      setSelectedLessonId((prev) => prev || data.lessons[0].darsPayeReshtehId);
    }
    setLoading(false);
  }, [schoolId, examId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadSheet = useCallback(
    async (attemptId: string, lessonId: string) => {
      if (!attemptId || !lessonId) return;
      setSheetLoading(true);
      const res = await getStudentExamAnswersForGrading(
        schoolId,
        examId,
        attemptId,
        lessonId,
      );
      if (res.status === "error") {
        toast.error(res.error);
        setSheet(null);
      } else {
        setSheet(res.data as StudentSheet);
        setCurrentIndex(0);
      }
      setSheetLoading(false);
    },
    [schoolId, examId],
  );

  const selectStudent = (attemptId: string) => {
    setSelectedAttemptId(attemptId);
    loadSheet(attemptId, selectedLessonId);
  };

  const changeLesson = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    setSheet(null);
    setSelectedAttemptId("");
  };

  const selectedAttempt = useMemo(
    () => overview?.attempts.find((a) => a.id === selectedAttemptId) ?? null,
    [overview, selectedAttemptId],
  );

  const visibleAttempts = useMemo(() => {
    if (!overview) return [];
    return overview.attempts.filter((attempt) =>
      attempt.lessonIds.includes(selectedLessonId),
    );
  }, [overview, selectedLessonId]);

  const grade = async (
    question: GradeQuestion,
    isCorrect: boolean | null,
    score: number | null,
  ) => {
    if (!sheet) return;
    setSavingQuestionId(question.id);
    try {
      const res = await gradeOnlineExamAnswer({
        schoolId,
        examId,
        attemptId: sheet.attempt.id,
        questionId: question.id,
        isCorrect,
        score,
      });
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }

      setSheet((prev) =>
        prev
          ? {
              ...prev,
              attempt: {
                ...prev.attempt,
                totalScore: res.data.totalScore,
                lessonMaxScore: res.data.lessonMaxScore,
                lessonRawScore: res.data.lessonRawScore,
                normalizedScore: res.data.normalizedScore,
              },
              questions: prev.questions.map((q) =>
                q.id === question.id
                  ? {
                      ...q,
                      answer: {
                        id: q.answer?.id ?? "",
                        selectedOption: q.answer?.selectedOption ?? null,
                        textAnswer: q.answer?.textAnswer ?? null,
                        imageData: q.answer?.imageData ?? null,
                        isCorrect,
                        score,
                        isGraded: score !== null,
                      },
                    }
                  : q,
              ),
            }
          : prev,
      );
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              attempts: prev.attempts.map((a) =>
                a.id === sheet.attempt.id
                  ? { ...a, totalScore: res.data.totalScore }
                  : a,
              ),
            }
          : prev,
      );
    } catch (err) {
      console.error(err);
      toast.error("خطا در ثبت نمره");
    } finally {
      setSavingQuestionId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-zinc-500">
        <Loader2 size={18} className="animate-spin" />
        در حال بارگذاری...
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="space-y-3">
        <Link
          href={`/teacher/${schoolId}/exams`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-orange-200 px-3 py-2 text-sm text-zinc-700"
        >
          <ArrowRight size={16} />
          بازگشت به لیست آزمون‌ها
        </Link>
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {error || "آزمون یافت نشد"}
        </div>
      </div>
    );
  }

  const question = sheet?.questions[currentIndex];
  const totalQuestions = sheet?.questions.length ?? 0;
  const isSaving = question ? savingQuestionId === question.id : false;

  return (
    <div className="space-y-4">
      <Link
        href={`/teacher/${schoolId}/exams`}
        className="inline-flex items-center gap-1.5 rounded-lg bg-orange-200 px-3 py-2 text-sm text-zinc-700"
      >
        <ArrowRight size={16} />
        بازگشت به لیست آزمون‌ها
      </Link>

      <div className="rounded-xl bg-gradient-to-l from-blue-600 to-blue-500 p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
              <ClipboardCheck size={24} />
            </div>
            <div>
              <div className="text-[11px] text-blue-100">
                {overview.exam.periodTitle}
              </div>
              <h1 className="text-lg font-bold">{overview.exam.title}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg bg-white/15 px-3 py-2 text-xs">
              <Clock size={14} />
              {overview.exam.durationMinutes} دقیقه
              <span className="mx-1 opacity-50">|</span>
              <Users size={14} />
              {visibleAttempts.length} شرکت‌کننده
            </div>
            <Link
              href={`/teacher/${schoolId}/exams/${examId}/print`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-2 text-xs font-medium text-white hover:bg-white/30"
            >
              <Printer size={14} />
              چاپ برگه / پاسخ‌برگ
            </Link>
            <Link
              href={`/teacher/${schoolId}/exams/${examId}/scan`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-2 text-xs font-medium text-white hover:bg-white/30"
            >
              <ScanLine size={14} />
              اسکن پاسخ‌برگ
            </Link>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-[11px] leading-6 text-blue-800">
        پس از تصحیح همه پاسخ‌های تشریحی هر درس، نمره آن درس بر اساس بارم به
        صورت خودکار از ۲۰ محاسبه و در بخش «ثبت نمره» ذخیره می‌شود.
      </div>

      {/* انتخاب درس (در آزمون مجموعه‌ای) */}
      {overview.lessons.length > 1 && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-zinc-200 bg-white p-3">
          <span className="px-1 py-1 text-xs font-medium text-zinc-500">
            انتخاب درس:
          </span>
          {overview.lessons.map((lesson) => (
            <button
              key={lesson.darsPayeReshtehId}
              type="button"
              onClick={() => changeLesson(lesson.darsPayeReshtehId)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedLessonId === lesson.darsPayeReshtehId
                  ? "bg-blue-600 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
              }`}
            >
              {lesson.title}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* لیست دانش‌آموزان */}
        <div className="rounded-xl border border-zinc-200 bg-white lg:col-span-1">
          <div className="border-b border-zinc-100 p-3 text-sm font-bold text-zinc-800">
            دانش‌آموزان
          </div>
          <div className="max-h-[70vh] overflow-y-auto p-2">
            {visibleAttempts.length === 0 && (
              <p className="p-4 text-center text-xs text-zinc-500">
                هنوز دانش‌آموزی در این درس شرکت نکرده است.
              </p>
            )}
            {visibleAttempts.map((attempt) => {
              const active = attempt.id === selectedAttemptId;
              const submitted = !!attempt.submittedAt;
              return (
                <button
                  key={attempt.id}
                  type="button"
                  onClick={() => selectStudent(attempt.id)}
                  className={`mb-1 flex w-full items-center justify-between gap-2 rounded-lg border p-2.5 text-right transition-colors ${
                    active
                      ? "border-blue-300 bg-blue-50"
                      : "border-transparent hover:bg-zinc-50"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-zinc-800">
                      {attempt.studentName}
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-500">
                      {attempt.klassTitle} • {attempt.nationalCode}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        submitted
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {submitted ? "ثبت شده" : "در حال آزمون"}
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      نمره: {attempt.totalScore ?? 0}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* پاسخ‌برگ */}
        <div className="rounded-xl border border-zinc-200 bg-white lg:col-span-2">
          {!selectedAttemptId ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-2 p-8 text-center text-sm text-zinc-500">
              <Users size={32} className="text-zinc-300" />
              یک دانش‌آموز را از لیست انتخاب کنید.
            </div>
          ) : sheetLoading ? (
            <div className="flex min-h-[300px] items-center justify-center gap-2 text-sm text-zinc-500">
              <Loader2 size={18} className="animate-spin" />
              در حال بارگذاری پاسخ‌برگ...
            </div>
          ) : !sheet || totalQuestions === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              برای این درس سوالی ثبت نشده است.
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 p-3">
                <div>
                  <div className="text-sm font-bold text-zinc-800">
                    {sheet.student.name}
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    {sheet.student.klassTitle} • {sheet.student.nationalCode}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-bold text-zinc-700">
                    نمره خام: {sheet.attempt.lessonRawScore} از{" "}
                    {sheet.attempt.lessonMaxScore}
                  </div>
                  <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                    نمره این درس (از ۲۰): {sheet.attempt.normalizedScore}
                  </div>
                </div>
              </div>

              {question && (
                <div className="space-y-4 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50 p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-fuchsia-100 text-fuchsia-700">
                        <FileQuestion size={14} />
                      </span>
                      <span className="text-xs font-bold text-zinc-700">
                        سوال {currentIndex + 1} از {totalQuestions}
                      </span>
                      <span className="rounded bg-zinc-200 px-2 py-0.5 text-[10px] text-zinc-600">
                        {TYPE_LABELS[question.type]}
                      </span>
                    </div>
                    <span className="rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-zinc-700">
                      بارم: {question.score}
                    </span>
                  </div>

                  <RichContent
                    html={question.textHtml}
                    text={question.text}
                    className="whitespace-pre-wrap text-sm leading-7 text-zinc-800"
                  />

                  {question.imageData && !question.textHtml && (
                    <div className="mt-2 flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={question.imageData}
                        alt="تصویر سوال"
                        draggable={false}
                        className="pointer-events-none max-h-64 w-auto max-w-full select-none rounded-lg border border-zinc-200 bg-white object-contain p-1"
                      />
                    </div>
                  )}

                  {/* پاسخ دانش‌آموز */}
                  <div className="rounded-lg border border-zinc-200 p-3">
                    <div className="mb-2 text-[11px] font-bold text-zinc-500">
                      پاسخ دانش‌آموز
                    </div>

                    {question.type === "MULTIPLE_CHOICE" ? (
                      <div className="space-y-2">
                        {question.options.map((opt, idx) => {
                          const isSelected =
                            question.answer?.selectedOption === idx;
                          const isCorrectOption =
                            question.correctOption === idx;
                          return (
                            <div
                              key={idx}
                              className={`flex items-center gap-2 rounded-lg border p-2 text-xs ${
                                isCorrectOption
                                  ? "border-emerald-300 bg-emerald-50"
                                  : isSelected
                                    ? "border-rose-300 bg-rose-50"
                                    : "border-zinc-200"
                              }`}
                            >
                              <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full border border-zinc-300 text-[10px]">
                                {idx + 1}
                              </span>
                              <RichContent
                                as="span"
                                html={question.optionsHtml?.[idx]}
                                text={opt}
                                className="flex-1"
                              />
                              {isCorrectOption && (
                                <span className="text-[10px] font-bold text-emerald-700">
                                  گزینه صحیح
                                </span>
                              )}
                              {isSelected && !isCorrectOption && (
                                <span className="text-[10px] font-bold text-rose-700">
                                  انتخاب دانش‌آموز
                                </span>
                              )}
                            </div>
                          );
                        })}

                        <div className="mt-2 flex items-center gap-2 text-xs">
                          {question.answer?.isCorrect === true ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2 py-1 font-bold text-emerald-700">
                              <CheckCircle2 size={13} />
                              صحیح (نمره {question.score})
                            </span>
                          ) : question.answer ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-1 font-bold text-rose-700">
                              <XCircle size={13} />
                              غلط (نمره ۰)
                            </span>
                          ) : (
                            <span className="text-zinc-500">
                              پاسخ داده نشده (نمره ۰)
                            </span>
                          )}
                        </div>
                      </div>
                    ) : question.type === "PHOTO" ? (
                      question.answer?.imageData ? (
                        <div className="space-y-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={question.answer.imageData}
                            alt="پاسخ دانش‌آموز"
                            className="max-h-80 w-full rounded-lg border border-zinc-200 bg-zinc-50 object-contain"
                          />
                          <a
                            href={question.answer.imageData}
                            download={`answer-${sheet.student.nationalCode}.jpg`}
                            className="text-[10px] text-blue-600 hover:underline"
                          >
                            دانلود تصویر پاسخ
                          </a>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-xs text-zinc-400">
                          <ImageIcon size={14} />
                          تصویری آپلود نشده است.
                        </div>
                      )
                    ) : (
                      <p className="whitespace-pre-wrap text-xs leading-6 text-zinc-700">
                        {question.answer?.textAnswer || (
                          <span className="text-zinc-400">
                            پاسخی ثبت نشده است.
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  {(question.answerText || question.answerHtml) && (
                    <details className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                      <summary className="cursor-pointer select-none font-bold text-emerald-700">
                        پاسخ تشریحی مرجع
                      </summary>
                      <RichAnswer
                        html={question.answerHtml}
                        text={question.answerText}
                        className="mt-1 text-xs"
                      />
                    </details>
                  )}

                  {/* کنترل تصحیح */}
                  {question.type !== "MULTIPLE_CHOICE" && (
                    <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3">
                      <div className="mb-2 flex items-center gap-1 text-[11px] font-bold text-blue-700">
                        <Save size={13} />
                        تصحیح سوال
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => grade(question, true, question.score)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-60 ${
                            question.answer?.isCorrect === true
                              ? "bg-emerald-600 text-white"
                              : "border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          <CheckCircle2 size={14} />
                          صحیح (بارم کامل)
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => grade(question, false, 0)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-60 ${
                            question.answer?.isCorrect === false &&
                            question.answer?.score === 0
                              ? "bg-rose-600 text-white"
                              : "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                          }`}
                        >
                          <XCircle size={14} />
                          غلط (نمره ۰)
                        </button>

                        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2 py-1">
                          <span className="text-[10px] text-zinc-500">
                            نمره دلخواه:
                          </span>
                          <select
                            value={
                              question.answer?.isGraded
                                ? String(question.answer.score ?? 0)
                                : ""
                            }
                            disabled={isSaving}
                            onChange={(e) => {
                              if (e.target.value === "") return;
                              grade(question, null, Number(e.target.value));
                            }}
                            className="rounded border-0 bg-transparent p-1 text-xs outline-none"
                          >
                            <option value="">انتخاب...</option>
                            {scoreOptions(question.score).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>

                        {isSaving && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-blue-600">
                            <Loader2 size={12} className="animate-spin" />
                            ذخیره...
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[10px] text-blue-600">
                        با انتخاب «صحیح» بارم کامل، با «غلط» نمره صفر و با
                        انتخاب نمره دلخواه، نمره بین ۰ تا {question.score} ثبت
                        می‌شود.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ناوبری سوال */}
              <div className="flex items-center justify-between border-t border-zinc-100 p-3">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.max(0, i - 1))
                  }
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                >
                  <ArrowRight size={14} />
                  قبلی
                </button>
                <div className="flex flex-wrap items-center justify-center gap-1">
                  {sheet.questions.map((q, idx) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-6 w-6 rounded text-[9px] font-bold ${
                        idx === currentIndex
                          ? "bg-blue-600 text-white"
                          : q.answer?.isGraded
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) =>
                      Math.min(totalQuestions - 1, i + 1),
                    )
                  }
                  disabled={currentIndex === totalQuestions - 1}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                >
                  بعدی
                  <ArrowLeft size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedAttempt && !selectedAttempt.submittedAt && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          این دانش‌آموز هنوز آزمون را ثبت نهایی نکرده است؛ ممکن است پاسخ‌ها
          تغییر کنند.
        </div>
      )}
    </div>
  );
}
