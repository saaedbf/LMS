"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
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
} from "lucide-react";

import BackButton from "@/components/widgets/Elements/BackButton";
import {
  getOnlineExamDesignData,
  saveOnlineExamDesign,
} from "@/actions/onlineExamActions";
import QuestionBankPicker, {
  type BankPickedQuestion,
} from "./QuestionBankPicker";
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
  lessons: { id: string; title: string; klassTitles: string[] }[];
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
  startAt: Date | null;
  endAt: Date | null;
  durationMinutes: string;
  isActive: boolean;
  questions: LocalQuestion[];
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function dateToTime(value: Date | null) {
  if (!value) return "";
  return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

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

function DateTimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-zinc-600">
        {label}
      </label>
      <div className="flex items-center gap-1">
        <DatePicker
          value={value}
          onChange={(selected: any) => {
            if (!selected) {
              onChange(null);
              return;
            }
            const next: Date = selected?.toDate
              ? selected.toDate()
              : new Date(selected);
            if (value) {
              next.setHours(value.getHours(), value.getMinutes(), 0, 0);
            } else {
              next.setHours(0, 0, 0, 0);
            }
            onChange(next);
          }}
          calendar={persian}
          locale={persian_fa}
          calendarPosition="bottom-right"
          format="YYYY/MM/DD"
          inputClass="w-full rounded-lg border border-zinc-300 p-2 text-xs text-right"
          containerClassName="w-full"
          placeholder="تاریخ"
          editable={false}
        />
        <input
          type="time"
          value={dateToTime(value)}
          onChange={(e) => {
            const [h, m] = e.target.value.split(":").map(Number);
            if (isNaN(h)) {
              if (!value) return;
              const next = new Date(value);
              next.setHours(0, 0, 0, 0);
              onChange(next);
              return;
            }
            const next = value ? new Date(value) : new Date();
            next.setHours(h, m || 0, 0, 0);
            onChange(next);
          }}
          className="w-24 rounded-lg border border-zinc-300 p-2 text-xs"
          dir="ltr"
        />
      </div>
    </div>
  );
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
      period: { title: string; mode: "COLLECTIVE" | "SEPARATE" };
      groups: ServerGroup[];
    };
    setPeriodTitle(data.period.title);
    setMode(data.period.mode);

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

  const addQuestion = (key: string, lessonId: string) => {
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

        const questions = g.questions.map((q) => {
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
            const correctText = q.options[q.correctOption]?.trim();
            const idx = entries.findIndex((o) => o.text === correctText);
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

  return (
    <div className="space-y-4 pb-24">
      <div className="rounded-xl bg-gradient-to-l from-fuchsia-600 to-purple-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <FileQuestion size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">طراحی آزمون آنلاین</h1>
            <p className="mt-1 text-sm text-fuchsia-100">{periodTitle}</p>
          </div>
        </div>
      </div>

      <BackButton
        href="/dashboard/manager/grade-periods"
        label="بازگشت به دوره‌های ثبت نمره"
      />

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
                {group.lessons.map((lesson) => {
                  const lessonQuestions = group.questions.filter(
                    (q) => q.darsPayeReshtehId === lesson.id,
                  );
                  return (
                    <div
                      key={lesson.id}
                      className="rounded-lg border border-zinc-200"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 p-3">
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-zinc-800">
                            {lesson.title}
                          </span>
                          {lesson.klassTitles.length > 0 && (
                            <span className="mt-0.5 text-[10px] text-zinc-500">
                              کلاس‌ها: {lesson.klassTitles.join("، ")}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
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

                      <div className="space-y-3 p-3">
                        {lessonQuestions.length === 0 && (
                          <p className="py-3 text-center text-xs text-zinc-400">
                            هنوز سوالی برای این درس ثبت نشده است.
                          </p>
                        )}

                        {lessonQuestions.map((q, index) => (
                          <div
                            key={q.tempId}
                            className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3"
                          >
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-zinc-700">
                                سوال {index + 1}
                              </span>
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
                        ))}
                      </div>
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
    </div>
  );
}
