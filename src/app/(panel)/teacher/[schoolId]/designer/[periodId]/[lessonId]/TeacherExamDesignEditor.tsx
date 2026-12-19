"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  ArrowRight,
  BookOpen,
  Clock,
  FileQuestion,
  Loader2,
  Printer,
  Save,
} from "lucide-react";
import {
  getTeacherExamDesignData,
  saveTeacherExamDesign,
} from "@/actions/examDesignActions";
import DateTimeField from "@/components/exam/DateTimeField";
import ExamSheetPrint from "@/components/exam/ExamSheetPrint";
import QuestionsEditor, {
  editableToPrintQuestions,
  makeId,
  mapServerQuestionToEditable,
  validateAndBuildQuestionsPayload,
  type EditableQuestion,
} from "@/components/exam/QuestionsEditor";
import QuestionBankPicker, {
  type BankPickedQuestion,
} from "@/components/exam/QuestionBankPicker";
import { mathTextToPlain } from "@/lib/questionBank/formatMathText";

type DesignData = {
  period: {
    id: string;
    title: string;
    mode: "COLLECTIVE" | "SEPARATE";
    schoolId: number;
    schoolTitle: string;
  };
  lesson: {
    id: string;
    title: string;
    payeId: number;
    payeTitle: string;
    reshtehTahsiliId: number;
    reshtehTitle: string;
    klassTitles: string[];
  };
  exam: {
    id: string;
    startAt: string;
    endAt: string;
    durationMinutes: number;
    isActive: boolean;
    questions: {
      id: string;
      darsPayeReshtehId: string;
      type: EditableQuestion["type"];
      text: string;
      textHtml: string | null;
      options: string[];
      optionsHtml: string[];
      correctOption: number | null;
      imageData: string | null;
      answerText: string | null;
      answerHtml: string | null;
      score: number;
    }[];
  } | null;
};

export default function TeacherExamDesignEditor({
  schoolId,
  periodId,
  lessonId,
}: {
  schoolId: number;
  periodId: string;
  lessonId: string;
}) {
  const [data, setData] = useState<DesignData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startAt, setStartAt] = useState<Date | null>(null);
  const [endAt, setEndAt] = useState<Date | null>(null);
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [isActive, setIsActive] = useState(true);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    const res = await getTeacherExamDesignData(periodId, lessonId);
    if (res.status === "error") {
      setError(res.error);
      setData(null);
      setLoading(false);
      return;
    }
    const d = res.data as unknown as DesignData;
    setData(d);
    setStartAt(d.exam ? new Date(d.exam.startAt) : null);
    setEndAt(d.exam ? new Date(d.exam.endAt) : null);
    setDurationMinutes(String(d.exam?.durationMinutes ?? 30));
    setIsActive(d.exam?.isActive ?? true);
    setQuestions(
      (d.exam?.questions ?? []).map((q, idx) =>
        mapServerQuestionToEditable(lessonId, q, `q-${idx}`),
      ),
    );
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodId, lessonId]);

  const handleSave = async () => {
    if (!data) return;
    if (!startAt || !endAt) {
      toast.error("تاریخ و ساعت شروع و پایان آزمون را مشخص کنید.");
      return;
    }
    if (startAt >= endAt) {
      toast.error("تاریخ شروع باید قبل از تاریخ پایان باشد.");
      return;
    }
    const duration = Number(durationMinutes);
    if (!Number.isInteger(duration) || duration <= 0) {
      toast.error("مدت آزمون باید عددی صحیح و بزرگ‌تر از صفر باشد.");
      return;
    }
    let payloadQuestions;
    try {
      payloadQuestions = validateAndBuildQuestionsPayload(questions);
    } catch (err: any) {
      toast.error(err?.message || "خطا در اعتبارسنجی سوالات");
      return;
    }

    setSaving(true);
    try {
      const res = await saveTeacherExamDesign(periodId, lessonId, {
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        durationMinutes: duration,
        isActive,
        questions: payloadQuestions,
        schoolId,
      });
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success("طراحی سوالات با موفقیت ذخیره شد.");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "خطا در ذخیره طراحی");
    } finally {
      setSaving(false);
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

  if (error || !data) {
    return (
      <div className="space-y-3">
        <Link
          href={`/teacher/${schoolId}/designer`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowRight size={16} />
          بازگشت به آزمون‌های تفویضی
        </Link>
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {error || "اطلاعات طراحی یافت نشد."}
        </div>
      </div>
    );
  }

  const gradeTitle = `${data.lesson.payeTitle}${data.lesson.reshtehTitle ? ` - ${data.lesson.reshtehTitle}` : ""}`;

  return (
    <div className="space-y-4">
      <Link
        href={`/teacher/${schoolId}/designer`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <ArrowRight size={16} />
        بازگشت به آزمون‌های تفویضی
      </Link>

      <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-violet-500 p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
              <FileQuestion size={24} />
            </div>
            <div>
              <h1 className="text-lg font-bold">
                طراحی سوال: {data.lesson.title}
              </h1>
              <p className="mt-1 text-sm text-indigo-100">
                {data.period.title} • {data.period.schoolTitle}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/30"
            >
              <Printer size={15} />
              چاپ برگه آزمون A4
            </button>
            {data.exam?.id && (
              <Link
                href={`/teacher/${schoolId}/exams/${data.exam.id}/print`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/30"
              >
                <Printer size={15} />
                پنل چاپ / پاسخ‌برگ
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 text-xs text-zinc-600 sm:grid-cols-3">
          <div>
            <span className="text-zinc-400">پایه و رشته: </span>
            <span className="font-medium text-zinc-800">{gradeTitle}</span>
          </div>
          <div>
            <span className="text-zinc-400">حالت آزمون: </span>
            <span className="font-medium text-zinc-800">
              {data.period.mode === "COLLECTIVE" ? "مجموعه‌ای" : "جدا"}
            </span>
          </div>
          <div>
            <span className="text-zinc-400">کلاس‌ها: </span>
            <span className="font-medium text-zinc-800">
              {data.lesson.klassTitles.join("، ") || "-"}
            </span>
          </div>
        </div>
        <p className="mt-3 rounded-lg bg-indigo-50 p-3 text-[11px] leading-6 text-indigo-800">
          شما فقط طراحی سوالات این درس را بر عهده دارید. تصحیح و ثبت نمرات
          کلاس‌ها بر عهده معلم همان کلاس است.
        </p>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-zinc-800">زمان‌بندی آزمون</h2>
          <label className="flex items-center gap-2 text-xs text-zinc-600">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
            />
            آزمون فعال باشد
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <DateTimeField
            label="تاریخ و ساعت شروع"
            value={startAt}
            onChange={setStartAt}
            required
          />
          <DateTimeField
            label="تاریخ و ساعت پایان"
            value={endAt}
            onChange={setEndAt}
            required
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
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full border-0 bg-transparent text-xs outline-none"
                dir="ltr"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-zinc-800">
            سوالات درس {data.lesson.title}
          </h2>
          <button
            type="button"
            onClick={() => setBankPickerOpen(true)}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300 bg-white px-3 py-1.5 text-xs font-medium text-fuchsia-700 hover:bg-fuchsia-50 disabled:opacity-50"
          >
            <BookOpen size={14} />
            افزودن از بانک سوال
          </button>
        </div>
        <QuestionsEditor
          lessonId={lessonId}
          questions={questions}
          onChange={setQuestions}
          disabled={saving}
        />
      </div>

      <div className="sticky bottom-3 z-10 flex justify-end rounded-xl border border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Save size={16} />
          )}
          {saving ? "در حال ذخیره..." : "ذخیره طراحی"}
        </button>
      </div>

      {printOpen && (
        <ExamSheetPrint
          onClose={() => setPrintOpen(false)}
          schoolTitle={data.period.schoolTitle}
          lessonTitle={data.lesson.title}
          gradeTitle={gradeTitle}
          startAt={startAt}
          endAt={endAt}
          durationMinutes={Number(durationMinutes) || null}
          periodTitle={data.period.title}
          questions={editableToPrintQuestions(questions)}
        />
      )}

      {bankPickerOpen && (
        <QuestionBankPicker
          lessonId={lessonId}
          lessonTitle={data.lesson.title}
          onClose={() => setBankPickerOpen(false)}
          onAdd={(picked: BankPickedQuestion[], score: number) => {
            setQuestions((prev) => [
              ...prev,
              ...picked.map((q) => ({
                tempId: makeId(),
                darsPayeReshtehId: lessonId,
                type: q.type,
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
            ]);
            toast.success(`${picked.length} سوال از بانک اضافه شد.`);
          }}
        />
      )}
    </div>
  );
}
