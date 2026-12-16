"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  CheckCircle2,
  Filter,
  ImageIcon,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { getQuestionBankForExamDesign } from "@/actions/questionBankActions";
import RichContent from "@/components/widgets/RichContent";
import {
  DIFFICULTY_BADGE_CLASSES,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type QuestionDifficultyValue,
} from "@/lib/questionBank/constants";

export type BankPickedQuestion = {
  id: string;
  text: string;
  textHtml?: string | null;
  options: string[];
  optionsHtml?: string[];
  correctOption: number | null;
  imageData: string | null;
  type: "MULTIPLE_CHOICE" | "FILL_BLANK" | "DESCRIPTIVE" | "PHOTO";
  difficulty: QuestionDifficultyValue;
  chapter: string | null;
  subtitle: string | null;
  sourceLessonTitle?: string | null;
  answerText: string | null;
  answerHtml?: string | null;
};

const SCORE_OPTIONS = Array.from(
  { length: 80 },
  (_, i) => Math.round((i + 1) * 0.25 * 100) / 100,
);

export default function QuestionBankPicker({
  lessonId,
  lessonTitle,
  onClose,
  onAdd,
}: {
  lessonId: string;
  lessonTitle: string;
  onClose: () => void;
  onAdd: (questions: BankPickedQuestion[], score: number) => void;
}) {
  const [chapter, setChapter] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [search, setSearch] = useState("");
  const [chapters, setChapters] = useState<string[]>([]);
  const [items, setItems] = useState<BankPickedQuestion[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [score, setScore] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getQuestionBankForExamDesign(lessonId, {
        chapter: chapter || null,
        difficulty: difficulty || null,
        search: search || null,
      });
      if (res.status === "error") {
        toast.error(res.error);
        setItems([]);
        return;
      }
      setItems(res.data.items as BankPickedQuestion[]);
      setChapters(res.data.chapters);
    } catch (err: any) {
      toast.error(err?.message || "خطا در دریافت سوالات بانک");
    } finally {
      setLoading(false);
    }
  }, [lessonId, chapter, difficulty, search]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  useEffect(() => {
    setSelected(new Set());
  }, [chapter, difficulty]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelected(new Set(items.map((i) => i.id)));
  }

  const selectedQuestions = useMemo(
    () => items.filter((item) => selected.has(item.id)),
    [items, selected],
  );

  const allVisibleSelected =
    items.length > 0 && items.every((item) => selected.has(item.id));

  function handleAdd() {
    if (selectedQuestions.length === 0) {
      toast.error("حداقل یک سوال انتخاب کنید.");
      return;
    }
    onAdd(selectedQuestions, score);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3 sm:p-6">
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 p-4">
          <div>
            <h2 className="text-base font-bold text-zinc-800">
              انتخاب سوال از بانک سوال
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              درس: <strong className="text-fuchsia-700">{lessonTitle}</strong> —
              فقط سوالات همین درس نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 border-b border-zinc-100 bg-zinc-50/60 p-3 sm:grid-cols-4">
          <select
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white p-2 text-xs"
          >
            <option value="">همه فصل‌ها</option>
            {chapters.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white p-2 text-xs"
          >
            <option value="">همه سطوح</option>
            {(
              Object.keys(DIFFICULTY_LABELS) as QuestionDifficultyValue[]
            ).map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2">
            <Search size={13} className="text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") load();
              }}
              placeholder="جستجو..."
              className="w-full border-0 bg-transparent p-1.5 text-xs outline-none"
            />
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-fuchsia-600 px-3 py-2 text-xs font-medium text-white hover:bg-fuchsia-700"
          >
            <Filter size={13} />
            اعمال فیلتر
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2 text-[11px] text-zinc-600">
          <span>
            {items.length.toLocaleString("fa-IR")} سوال •{" "}
            {selected.size.toLocaleString("fa-IR")} انتخاب‌شده
          </span>
          <button
            type="button"
            onClick={allVisibleSelected ? () => setSelected(new Set()) : selectAllVisible}
            className="text-fuchsia-700 hover:underline"
          >
            {allVisibleSelected ? "لغو انتخاب همه" : "انتخاب همه"}
          </button>
        </div>

        <div className="max-h-[52vh] space-y-2 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-zinc-500">
              <Loader2 size={18} className="animate-spin" />
              در حال بارگذاری...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-xs text-zinc-500">
              برای این درس سوالی در بانک پیدا نشد. ابتدا از پنل مدیریت کل، بانک
              سوال را تکمیل کنید.
            </div>
          ) : (
            items.map((item) => {
              const checked = selected.has(item.id);
              return (
                <label
                  key={item.id}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${
                    checked
                      ? "border-fuchsia-400 bg-fuchsia-50/60"
                      : "border-zinc-200 bg-white hover:border-zinc-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(item.id)}
                    className="mt-1 h-4 w-4 flex-none"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[9px]">
                      {item.sourceLessonTitle && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                          {item.sourceLessonTitle}
                        </span>
                      )}
                      {item.chapter && (
                        <span className="rounded-full bg-purple-50 px-2 py-0.5 text-purple-700">
                          {item.chapter}
                        </span>
                      )}
                      {item.subtitle && (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">
                          {item.subtitle}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${DIFFICULTY_BADGE_CLASSES[item.difficulty]}`}
                      >
                        {DIFFICULTY_LABELS[item.difficulty]}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">
                        {QUESTION_TYPE_LABELS[item.type]}
                      </span>
                      {item.correctOption === null && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-700">
                          گزینه صحیح ندارد
                        </span>
                      )}
                    </div>

                    <RichContent
                      html={item.textHtml}
                      text={item.text}
                      className="whitespace-pre-wrap text-xs leading-6 text-zinc-800"
                    />

                    {item.imageData && !item.textHtml && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageData}
                          alt="تصویر سوال"
                          draggable={false}
                          className="pointer-events-none h-16 w-auto max-w-[140px] select-none object-contain"
                        />
                        <span className="inline-flex items-center gap-1 px-1 text-[9px] text-zinc-500">
                          <ImageIcon size={10} />
                          شکل
                        </span>
                      </div>
                    )}

                    {item.options.length > 0 && (
                      <div className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
                        {item.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[10px] ${
                              item.correctOption === idx
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : "border-zinc-200 text-zinc-600"
                            }`}
                          >
                            <span className="font-bold">{idx + 1}.</span>
                            <RichContent
                              as="span"
                              html={item.optionsHtml?.[idx]}
                              text={opt}
                              className="flex-1"
                            />
                            {item.correctOption === idx && (
                              <CheckCircle2 size={11} />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </label>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 p-4">
          <label className="flex items-center gap-2 text-xs text-zinc-600">
            بارم سوالات انتخاب‌شده:
            <select
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
              className="rounded-lg border border-zinc-300 bg-white p-1.5 text-xs"
            >
              {SCORE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span className="text-[10px] text-zinc-400">
              پس از افزودن هم قابل تغییر است
            </span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-xs text-zinc-700 hover:bg-zinc-50"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleAdd}
              disabled={selectedQuestions.length === 0}
              className="inline-flex items-center gap-1 rounded-lg bg-fuchsia-600 px-5 py-2 text-xs font-medium text-white hover:bg-fuchsia-700 disabled:opacity-50"
            >
              <Plus size={14} />
              افزودن {selectedQuestions.length.toLocaleString("fa-IR")} سوال
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
