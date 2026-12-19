"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  ArrowRight,
  ArrowLeft,
  Clock,
  Upload,
  Camera,
  CheckCircle2,
  Loader2,
  FileQuestion,
  Send,
  ImageIcon,
} from "lucide-react";
import {
  startOrResumeStudentExam,
  saveStudentExamAnswer,
  saveStudentExamProgress,
  submitStudentExam,
} from "@/actions/onlineExamActions";
import { compressImageToDataUrl } from "@/lib/utils/compressImage";
import RichContent from "@/components/widgets/RichContent";

type QType = "MULTIPLE_CHOICE" | "FILL_BLANK" | "DESCRIPTIVE" | "PHOTO";

type AnswerState = {
  selectedOption?: number | null;
  textAnswer?: string | null;
  imageData?: string | null;
};

type ExamData = {
  exam: {
    id: string;
    title: string;
    mode: "COLLECTIVE" | "SEPARATE";
    startAt: string;
    endAt: string;
    durationMinutes: number;
  };
  attempt: {
    id: string;
    startedAt: string;
    deadline: string | null;
    submittedAt: string | null;
    currentQuestionIndex: number;
    totalScore: number | null;
  };
  questions: {
    id: string;
    type: QType;
    text: string;
    textHtml?: string | null;
    options: string[];
    optionsHtml?: string[] | null;
    imageData?: string | null;
    score: number;
    lessonTitle: string;
    savedAnswer: {
      selectedOption: number | null;
      textAnswer: string | null;
      imageData: string | null;
    } | null;
  }[];
  submitted: boolean;
};

const TYPE_LABELS: Record<QType, string> = {
  MULTIPLE_CHOICE: "چند گزینه‌ای",
  FILL_BLANK: "جای خالی",
  DESCRIPTIVE: "تشریحی",
  PHOTO: "آپلود عکس",
};

function formatRemaining(ms: number) {
  if (ms < 0) ms = 0;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export default function StudentExamRunner({ examId }: { examId: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ExamData | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [resultScore, setResultScore] = useState<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [savingIds, setSavingIds] = useState<string[]>([]);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);

  const answersRef = useRef<Record<string, AnswerState>>({});
  const indexRef = useRef(0);
  const textTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const autoSubmittedRef = useRef(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const examActive = Boolean(data) && !submitted;

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    indexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    let mounted = true;

    async function load() {
      setLoading(true);
      const res = await startOrResumeStudentExam(examId);
      if (!mounted) return;

      if (res.status === "error") {
        setError(res.error);
        setLoading(false);
        return;
      }

      const payload = res.data as ExamData;
      setData(payload);

      if (payload.submitted) {
        setSubmitted(true);
        setResultScore(payload.attempt.totalScore ?? null);
        setLoading(false);
        return;
      }

      const initialAnswers: Record<string, AnswerState> = {};
      for (const q of payload.questions) {
        if (q.savedAnswer) {
          initialAnswers[q.id] = {
            selectedOption: q.savedAnswer.selectedOption,
            textAnswer: q.savedAnswer.textAnswer,
            imageData: q.savedAnswer.imageData,
          };
        }
      }
      setAnswers(initialAnswers);
      answersRef.current = initialAnswers;
      const idx = Math.min(
        Math.max(0, payload.attempt.currentQuestionIndex || 0),
        Math.max(0, payload.questions.length - 1),
      );
      setCurrentIndex(idx);
      indexRef.current = idx;
      setLoading(false);
    }

    load();
    return () => {
      mounted = false;
    };
  }, [examId]);

  // شمارش معکوس
  useEffect(() => {
    if (!data || submitted) return;
    const deadline = data.attempt.deadline
      ? new Date(data.attempt.deadline).getTime()
      : null;
    if (!deadline) return;

    const tick = () => {
      setTimeLeft(deadline - Date.now());
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [data, submitted]);

  const doSubmit = useCallback(async () => {
    if (!data || submitted) return;
    const res = await submitStudentExam(examId);
    if (res.status === "error") {
      toast.error(res.error);
      return;
    }
    setSubmitted(true);
    setResultScore(res.data.totalScore);
    toast.success("آزمون شما با موفقیت ثبت نهایی شد.");
  }, [data, submitted, examId]);

  // محدودیت‌های امنیتی هنگام برگزاری آزمون: راست‌کلیک، کپی، درگ و کلیدهای خروجی/اسکرین‌شات
  useEffect(() => {
    if (!examActive) return;

    const prevent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleSelectStart = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea")) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      const isBlocked =
        key === "printscreen" ||
        key === "f12" ||
        (ctrlOrMeta && ["c", "x", "v", "p", "s", "u"].includes(key)) ||
        (ctrlOrMeta &&
          e.shiftKey &&
          ["i", "j", "c", "k", "s"].includes(key)) ||
        (e.metaKey && e.shiftKey && ["3", "4", "5"].includes(key));

      if (isBlocked) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    document.addEventListener("contextmenu", prevent, true);
    document.addEventListener("copy", prevent, true);
    document.addEventListener("cut", prevent, true);
    document.addEventListener("paste", prevent, true);
    document.addEventListener("dragstart", prevent, true);
    document.addEventListener("selectstart", handleSelectStart, true);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("contextmenu", prevent, true);
      document.removeEventListener("copy", prevent, true);
      document.removeEventListener("cut", prevent, true);
      document.removeEventListener("paste", prevent, true);
      document.removeEventListener("dragstart", prevent, true);
      document.removeEventListener("selectstart", handleSelectStart, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [examActive]);

  // ثبت خودکار پس از پایان زمان
  useEffect(() => {
    if (submitted || loading || timeLeft === null) return;
    if (timeLeft <= 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      toast.warning("زمان آزمون به پایان رسید و پاسخ‌های شما ثبت شد.");
      doSubmit();
    }
  }, [timeLeft, submitted, loading, doSubmit]);

  const persistAnswer = useCallback(
    async (questionId: string, override?: AnswerState) => {
      if (!data) return;
      const merged = { ...(answersRef.current[questionId] || {}), ...override };
      setSavingIds((prev) =>
        prev.includes(questionId) ? prev : [...prev, questionId],
      );
      try {
        const res = await saveStudentExamAnswer({
          examId,
          questionId,
          selectedOption: merged.selectedOption ?? null,
          textAnswer: merged.textAnswer ?? null,
          imageData: merged.imageData ?? null,
          currentQuestionIndex: indexRef.current,
        });
        if (res.status === "error") {
          toast.error(res.error);
        }
      } catch (err) {
        console.error(err);
        toast.error("خطا در ذخیره پاسخ");
      } finally {
        setSavingIds((prev) => prev.filter((id) => id !== questionId));
      }
    },
    [data, examId],
  );

  const setAnswer = (questionId: string, next: AnswerState) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { ...(prev[questionId] || {}), ...next },
    }));
  };

  const handleTextChange = (questionId: string, value: string) => {
    setAnswer(questionId, { textAnswer: value });
    const existing = textTimers.current[questionId];
    if (existing) clearTimeout(existing);
    textTimers.current[questionId] = setTimeout(() => {
      persistAnswer(questionId, { textAnswer: value });
    }, 800);
  };

  const handleChoice = (questionId: string, optionIndex: number) => {
    setAnswer(questionId, { selectedOption: optionIndex });
    persistAnswer(questionId, { selectedOption: optionIndex });
  };

  const handleFile = async (file: File | null) => {
    if (!file || !data) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const q = data.questions[currentIndex];
      if (!q) return;
      // پاسخ عکس به سوال جاری
      setAnswer(q.id, { imageData: dataUrl });
      await persistAnswer(q.id, { imageData: dataUrl });
      toast.success("تصویر با موفقیت فشرده و ذخیره شد.");
    } catch (err: any) {
      toast.error(err?.message || "خطا در پردازش تصویر");
    } finally {
      setUploading(false);
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const goTo = async (index: number) => {
    if (!data) return;
    const clamped = Math.max(0, Math.min(data.questions.length - 1, index));
    const current = data.questions[currentIndex];
    if (current) {
      const timer = textTimers.current[current.id];
      if (timer) {
        clearTimeout(timer);
        delete textTimers.current[current.id];
        await persistAnswer(current.id);
      }
    }
    setCurrentIndex(clamped);
    indexRef.current = clamped;
    await saveStudentExamProgress(examId, clamped);
  };

  const handleFinish = async () => {
    if (!data) return;
    if (!window.confirm("آیا از ثبت نهایی آزمون مطمئن هستید؟ پس از ثبت، امکان ویرایش پاسخ‌ها وجود ندارد.")) {
      return;
    }
    const current = data.questions[currentIndex];
    if (current) {
      const timer = textTimers.current[current.id];
      if (timer) {
        clearTimeout(timer);
        delete textTimers.current[current.id];
        await persistAnswer(current.id);
      }
    }
    await doSubmit();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-zinc-500">
        <Loader2 size={18} className="animate-spin" />
        در حال بارگذاری آزمون...
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <Link
          href="/student/exams"
          className="inline-flex items-center gap-1.5 rounded-lg bg-orange-200 px-3 py-2 text-sm text-zinc-700"
        >
          <ArrowRight size={16} />
          بازگشت به آزمون‌ها
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
          {error}
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (submitted) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-6">
        <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 size={32} />
          </div>
          <h1 className="text-lg font-bold text-zinc-800">
            آزمون ثبت نهایی شد
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{data.exam.title}</p>
          <div className="mt-5 rounded-xl bg-emerald-50 p-4">
            <div className="text-xs text-emerald-700">نمره فعلی شما</div>
            <div className="mt-1 text-3xl font-bold text-emerald-700">
              {resultScore !== null ? resultScore : "—"}
            </div>
            <div className="mt-1 text-[11px] text-emerald-600">
              سوالات تشریحی و عکس پس از تصحیح معلم به نمره اضافه می‌شود.
            </div>
          </div>
          <Link
            href="/student/exams"
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <ArrowRight size={16} />
            بازگشت به لیست آزمون‌ها
          </Link>
        </div>
      </div>
    );
  }

  const question = data.questions[currentIndex];
  const total = data.questions.length;
  const answer = answers[question?.id] || {};
  const isSaving = savingIds.includes(question?.id || "");
  const answeredCount = data.questions.filter((q) => {
    const a = answers[q.id];
    if (!a) return false;
    if (q.type === "MULTIPLE_CHOICE") return a.selectedOption !== undefined && a.selectedOption !== null;
    if (q.type === "PHOTO") return !!a.imageData;
    return !!a.textAnswer && a.textAnswer.trim().length > 0;
  }).length;

  return (
    <div className="exam-secure mx-auto max-w-3xl space-y-4 pb-8">
      {/* هدر آزمون */}
      <div className="sticky top-0 z-20 rounded-xl border border-zinc-200 bg-white/95 p-4 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold text-zinc-800">{data.exam.title}</h1>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {answeredCount} از {total} سوال پاسخ داده شده
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold ${
              timeLeft !== null && timeLeft < 60 * 1000
                ? "bg-rose-100 text-rose-700"
                : "bg-emerald-100 text-emerald-700"
            }`}
          >
            <Clock size={16} />
            {timeLeft !== null ? formatRemaining(timeLeft) : "--:--"}
          </div>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${total ? ((currentIndex + 1) / total) * 100 : 0}%` }}
          />
        </div>
      </div>

      {!question ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          سوالی برای نمایش وجود ندارد.
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fuchsia-100 text-fuchsia-700">
                <FileQuestion size={16} />
              </span>
              <div>
                <div className="text-sm font-bold text-zinc-800">
                  سوال {currentIndex + 1} از {total}
                </div>
                <div className="text-[10px] text-zinc-500">
                  {question.lessonTitle} • {TYPE_LABELS[question.type]}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700">
                بارم {question.score}
              </span>
              {isSaving && (
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600">
                  <Loader2 size={12} className="animate-spin" />
                  ذخیره...
                </span>
              )}
            </div>
          </div>

          <RichContent
            html={question.textHtml}
            text={question.text}
            className="whitespace-pre-wrap text-sm leading-7 text-zinc-800"
          />

          {question.imageData && !question.textHtml && (
            <div className="mt-3 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={question.imageData}
                alt="تصویر سوال"
                draggable={false}
                className="pointer-events-none max-h-80 w-auto max-w-full select-none rounded-lg border border-zinc-200 bg-white object-contain p-1"
              />
            </div>
          )}

          <div className="mt-4">
            {question.type === "MULTIPLE_CHOICE" && (
              <div className="space-y-2">
                {question.options.map((opt, optIndex) => {
                  const selected = answer.selectedOption === optIndex;
                  return (
                    <button
                      key={optIndex}
                      type="button"
                      onClick={() => handleChoice(question.id, optIndex)}
                      className={`flex w-full items-center gap-3 rounded-lg border-2 p-3 text-right text-sm transition-all ${
                        selected
                          ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border text-[11px] font-bold ${
                          selected
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-zinc-300 text-zinc-500"
                        }`}
                      >
                        {optIndex + 1}
                      </span>
                      <RichContent
                        as="span"
                        html={question.optionsHtml?.[optIndex]}
                        text={opt}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {question.type === "FILL_BLANK" && (
              <input
                value={answer.textAnswer ?? ""}
                onChange={(e) => handleTextChange(question.id, e.target.value)}
                placeholder="پاسخ خود را بنویسید..."
                className="w-full rounded-lg border border-zinc-300 p-3 text-sm"
              />
            )}

            {question.type === "DESCRIPTIVE" && (
              <textarea
                value={answer.textAnswer ?? ""}
                onChange={(e) => handleTextChange(question.id, e.target.value)}
                rows={7}
                placeholder="پاسخ تشریحی خود را بنویسید..."
                className="w-full rounded-lg border border-zinc-300 p-3 text-sm leading-7"
              />
            )}

            {question.type === "PHOTO" && (
              <div className="space-y-3">
                {answer.imageData ? (
                  <div className="overflow-hidden rounded-xl border border-zinc-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={answer.imageData}
                      alt="پاسخ آپلود شده"
                      className="max-h-96 w-full object-contain bg-zinc-50"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 p-6 text-center">
                    <ImageIcon size={28} className="mx-auto text-zinc-400" />
                    <p className="mt-2 text-xs text-zinc-500">
                      تصویر پاسخ خود را آپلود کنید یا با دوربین عکس بگیرید.
                    </p>
                  </div>
                )}

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    {uploading ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    آپلود عکس
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                  >
                    <Camera size={14} />
                    استفاده از دوربین
                  </button>
                </div>
                <p className="text-[10px] text-zinc-400">
                  تصویر به صورت خودکار فشرده و به کمتر از ۳۰۰ کیلوبایت تبدیل
                  می‌شود.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ناوبری */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => goTo(currentIndex - 1)}
          disabled={currentIndex === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
        >
          <ArrowRight size={15} />
          سوال قبلی
        </button>

        <div className="flex flex-wrap items-center gap-1">
          {data.questions.map((q, idx) => {
            const a = answers[q.id];
            const isAnswered =
              q.type === "MULTIPLE_CHOICE"
                ? a?.selectedOption !== undefined && a?.selectedOption !== null
                : q.type === "PHOTO"
                  ? !!a?.imageData
                  : !!a?.textAnswer && a.textAnswer.trim().length > 0;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goTo(idx)}
                className={`h-7 w-7 rounded-md text-[10px] font-bold transition-colors ${
                  idx === currentIndex
                    ? "bg-fuchsia-600 text-white"
                    : isAnswered
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-zinc-100 text-zinc-500"
                }`}
                title={`سوال ${idx + 1}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {currentIndex < total - 1 ? (
          <button
            type="button"
            onClick={() => goTo(currentIndex + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
          >
            سوال بعدی
            <ArrowLeft size={15} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Send size={15} />
            ثبت نهایی آزمون
          </button>
        )}
      </div>

      {currentIndex < total - 1 && (
        <div className="text-center">
          <button
            type="button"
            onClick={handleFinish}
            className="text-[11px] text-zinc-500 underline hover:text-zinc-700"
          >
            پایان آزمون و ثبت نهایی
          </button>
        </div>
      )}
    </div>
  );
}
