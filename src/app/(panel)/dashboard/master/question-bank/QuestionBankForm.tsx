"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  createQuestionBankItem,
  updateQuestionBankItem,
} from "@/actions/questionBankActions";
import { compressImageToDataUrl } from "@/lib/utils/compressImage";
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type QuestionDifficultyValue,
  type QuestionTypeValue,
} from "@/lib/questionBank/constants";
import { mathTextToPlain } from "@/lib/questionBank/formatMathText";
import type { BankItem, QuestionBankMeta } from "./types";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("خطا در خواندن فایل تصویر"));
    reader.readAsDataURL(file);
  });
}

export default function QuestionBankForm({
  meta,
  item,
  onClose,
  onSaved,
}: {
  meta: QuestionBankMeta;
  item?: BankItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const initialLesson = useMemo(
    () => meta.lessons.find((l) => l.id === item?.lessonId) ?? null,
    [meta.lessons, item?.lessonId],
  );

  const [payeId, setPayeId] = useState<number>(
    initialLesson?.payeId ?? meta.payes[0]?.id ?? 0,
  );
  const [lessonId, setLessonId] = useState<string>(initialLesson?.id ?? "");
  const [chapter, setChapter] = useState(item?.chapter ?? "");
  const [subtitle, setSubtitle] = useState(item?.subtitle ?? "");
  const [difficulty, setDifficulty] = useState<QuestionDifficultyValue>(
    item?.difficulty ?? "MEDIUM",
  );
  const [type, setType] = useState<QuestionTypeValue>(
    (item?.type as QuestionTypeValue) ?? "MULTIPLE_CHOICE",
  );
  const [text, setText] = useState(() => mathTextToPlain(item?.text ?? ""));
  const [options, setOptions] = useState<string[]>(() =>
    item?.options && item.options.length > 0
      ? item.options.map((option) => mathTextToPlain(option))
      : ["", "", "", ""],
  );
  const [correctOption, setCorrectOption] = useState<number | null>(
    item?.correctOption ?? 0,
  );
  const [imageData, setImageData] = useState<string | null>(
    item?.imageData ?? null,
  );
  const [answerText, setAnswerText] = useState(item?.answerText ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const lessonsForPaye = useMemo(
    () => meta.lessons.filter((l) => l.payeId === payeId),
    [meta.lessons, payeId],
  );

  useEffect(() => {
    if (lessonsForPaye.length === 0) return;
    if (!lessonsForPaye.some((l) => l.id === lessonId)) {
      setLessonId(lessonsForPaye[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payeId]);

  async function handleImage(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("فایل انتخاب‌شده تصویر نیست.");
      return;
    }
    setUploading(true);
    try {
      let dataUrl: string;
      if (file.size <= 800 * 1024) {
        dataUrl = await readFileAsDataUrl(file);
      } else {
        dataUrl = await compressImageToDataUrl(file, 800 * 1024);
      }
      setImageData(dataUrl);
    } catch (err: any) {
      toast.error(err?.message || "خطا در بارگذاری تصویر");
    } finally {
      setUploading(false);
    }
  }

  function updateOption(index: number, value: string) {
    setOptions((prev) => prev.map((o, i) => (i === index ? value : o)));
  }

  function removeOption(index: number) {
    setOptions((prev) => prev.filter((_, i) => i !== index));
    setCorrectOption((prev) => {
      if (prev === null) return null;
      if (prev === index) return 0;
      if (prev > index) return prev - 1;
      return prev;
    });
  }

  async function handleSubmit() {
    if (!lessonId) {
      toast.error("درس سوال را انتخاب کنید.");
      return;
    }
    if (!text.trim()) {
      toast.error("متن سوال را وارد کنید.");
      return;
    }

    let cleanedOptions: string[] = [];
    let cleanedCorrect: number | null = null;

    if (type === "MULTIPLE_CHOICE") {
      const entries = options
        .map((opt, index) => ({ text: opt.trim(), index }))
        .filter((o) => o.text.length > 0);
      if (entries.length < 2) {
        toast.error("سوال چندگزینه‌ای باید حداقل دو گزینه داشته باشد.");
        return;
      }
      if (correctOption === null) {
        toast.error("گزینه صحیح را انتخاب کنید.");
        return;
      }
      const mapped = entries.findIndex((o) => o.index === correctOption);
      if (mapped < 0) {
        toast.error("گزینه صحیح باید یکی از گزینه‌های غیرخالی باشد.");
        return;
      }
      cleanedOptions = entries.map((o) => o.text);
      cleanedCorrect = mapped;
    }

    const payload = {
      darsPayeReshtehId: lessonId,
      chapter: chapter.trim() || null,
      subtitle: subtitle.trim() || null,
      type,
      text: text.trim(),
      options: cleanedOptions,
      correctOption: cleanedCorrect,
      difficulty,
      imageData,
      answerText: answerText.trim() || null,
    };

    setSaving(true);
    try {
      const res = item
        ? await updateQuestionBankItem(item.id, payload)
        : await createQuestionBankItem(payload);
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success(item ? "سوال ویرایش شد." : "سوال به بانک اضافه شد.");
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "خطا در ذخیره سوال");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3 sm:p-6">
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-100 p-4">
          <div>
            <h2 className="text-base font-bold text-zinc-800">
              {item ? "ویرایش سوال بانک" : "افزودن سوال به بانک"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              مشخصات درس، فصل و سطح دشواری را دقیق وارد کنید.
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

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                پایه
              </label>
              <select
                value={payeId}
                onChange={(e) => setPayeId(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
              >
                {meta.payes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                درس
              </label>
              <select
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
              >
                <option value="">انتخاب درس...</option>
                {lessonsForPaye.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({l.reshtehTitle})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                فصل
              </label>
              <input
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="مثال: فصل اول : راهبردهای حل مسئله"
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                زیر عنوان
              </label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="مثال: راهبرد حل مسئله (رسم شکل)"
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                سطح دشواری
              </label>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as QuestionDifficultyValue)
                }
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
              >
                {(
                  Object.keys(DIFFICULTY_LABELS) as QuestionDifficultyValue[]
                ).map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                نوع سوال
              </label>
              <select
                value={type}
                onChange={(e) =>
                  setType(e.target.value as QuestionTypeValue)
                }
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
              >
                {(
                  Object.keys(QUESTION_TYPE_LABELS) as QuestionTypeValue[]
                ).map((t) => (
                  <option key={t} value={t}>
                    {QUESTION_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              متن سوال
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="متن کامل سوال..."
              className="w-full rounded-lg border border-zinc-300 p-3 text-sm leading-7"
            />
          </div>

          {type === "MULTIPLE_CHOICE" && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
              <div className="mb-2 text-xs font-medium text-zinc-600">
                گزینه‌ها (گزینه صحیح را انتخاب کنید)
              </div>
              <div className="space-y-2">
                {options.map((opt, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="bank-correct-option"
                      checked={correctOption === index}
                      onChange={() => setCorrectOption(index)}
                      className="h-4 w-4"
                      title="گزینه صحیح"
                    />
                    <input
                      value={opt}
                      onChange={(e) => updateOption(index, e.target.value)}
                      placeholder={`گزینه ${index + 1}`}
                      className="flex-1 rounded-lg border border-zinc-300 bg-white p-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removeOption(index)}
                      className="rounded-lg border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-100"
                      title="حذف گزینه"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ""])}
                className="mt-2 inline-flex items-center gap-1 text-xs text-fuchsia-700 hover:underline"
              >
                <Plus size={13} />
                افزودن گزینه
              </button>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              پاسخ تشریحی / توضیح پاسخ (اختیاری)
            </label>
            <textarea
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              rows={3}
              placeholder="پاسخ تشریحی یا توضیح راه‌حل که پس از آزمون به دانش‌آموز نمایش داده می‌شود..."
              className="w-full rounded-lg border border-zinc-300 p-3 text-sm leading-7"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              تصویر / شکل سوال (اختیاری)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50">
                {uploading ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <ImagePlus size={15} />
                )}
                انتخاب تصویر
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImage(e.target.files?.[0] ?? null)}
                />
              </label>
              {imageData && (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageData}
                    alt="تصویر سوال"
                    className="h-20 w-auto max-w-[180px] rounded-lg border border-zinc-200 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setImageData(null)}
                    className="absolute -left-2 -top-2 rounded-full bg-rose-600 p-1 text-white"
                    title="حذف تصویر"
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-100 p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-fuchsia-600 px-5 py-2 text-sm font-medium text-white hover:bg-fuchsia-700 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Save size={15} />
            )}
            {saving ? "در حال ذخیره..." : "ذخیره سوال"}
          </button>
        </div>
      </div>
    </div>
  );
}
