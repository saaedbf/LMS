"use client";

import { useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Plus,
  Trash2,
} from "lucide-react";
import { mathTextToPlain } from "@/lib/questionBank/formatMathText";
import type { PrintQuestion, PrintQuestionType } from "./types";

export type EditableQuestionType = PrintQuestionType;

export type EditableQuestion = {
  tempId: string;
  darsPayeReshtehId: string;
  type: EditableQuestionType;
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

export const QUESTION_TYPE_LABELS: Record<EditableQuestionType, string> = {
  MULTIPLE_CHOICE: "چند گزینه‌ای",
  FILL_BLANK: "جای خالی",
  DESCRIPTIVE: "تشریحی",
  PHOTO: "آپلود عکس",
};

export const SCORE_OPTIONS = Array.from(
  { length: 80 },
  (_, i) => Math.round((i + 1) * 0.25 * 100) / 100,
);

export function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function newEditableQuestion(
  darsPayeReshtehId: string,
): EditableQuestion {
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

export function mapServerQuestionToEditable(
  darsPayeReshtehId: string,
  q: {
    id?: string;
    type: EditableQuestionType;
    text: string;
    textHtml?: string | null;
    options?: string[] | null;
    optionsHtml?: string[] | null;
    correctOption: number | null;
    imageData?: string | null;
    answerText?: string | null;
    answerHtml?: string | null;
    score: number;
  },
  fallbackId?: string,
): EditableQuestion {
  const rawOptions =
    Array.isArray(q.options) && q.options.length > 0
      ? q.options
      : ["", "", "", ""];
  return {
    tempId: q.id || fallbackId || makeId(),
    darsPayeReshtehId,
    type: q.type,
    text: mathTextToPlain(q.text),
    textHtml: q.textHtml ?? null,
    options: rawOptions.map((opt) => mathTextToPlain(opt)),
    optionsHtml:
      Array.isArray(q.optionsHtml) && q.optionsHtml.length > 0
        ? (q.optionsHtml as string[])
        : null,
    correctOption: q.correctOption,
    imageData: q.imageData ?? null,
    answerText: q.answerText ?? null,
    answerHtml: q.answerHtml ?? null,
    score: q.score,
  };
}

export type ExamQuestionPayload = {
  darsPayeReshtehId: string;
  type: EditableQuestionType;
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

export function validateAndBuildQuestionsPayload(
  questions: EditableQuestion[],
): ExamQuestionPayload[] {
  if (questions.length === 0) {
    throw new Error("حداقل یک سوال اضافه کنید.");
  }

  return questions.map((q, index) => {
    const label = `سوال ${index + 1}`;
    const text = q.text.trim();
    if (!text) {
      throw new Error(`${label}: متن سوال نمی‌تواند خالی باشد.`);
    }
    const score = Number(q.score);
    if (!Number.isFinite(score) || score <= 0) {
      throw new Error(`${label}: بارم سوال نامعتبر است.`);
    }

    let options: string[] = [];
    let optionsHtml: string[] | null = null;
    let correctOption: number | null = null;

    if (q.type === "MULTIPLE_CHOICE") {
      const entries = q.options
        .map((opt, idx) => ({ text: opt.trim(), idx }))
        .filter((o) => o.text.length > 0);
      if (entries.length < 2) {
        throw new Error(
          `${label}: سوال چندگزینه‌ای باید حداقل دو گزینه داشته باشد.`,
        );
      }
      if (q.correctOption === null || q.correctOption === undefined) {
        throw new Error(`${label}: گزینه صحیح سوال را انتخاب کنید.`);
      }
      const idx = entries.findIndex((o) => o.idx === q.correctOption);
      if (idx < 0) {
        throw new Error(`${label}: گزینه صحیح سوال مشخص نشده است.`);
      }
      options = entries.map((o) => o.text);
      if (
        Array.isArray(q.optionsHtml) &&
        q.optionsHtml.length === q.options.length &&
        entries.length === q.options.length
      ) {
        optionsHtml = entries.map((o) => q.optionsHtml![o.idx] ?? "");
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
}

export function editableToPrintQuestions(
  questions: EditableQuestion[],
): PrintQuestion[] {
  return questions.map((q) => ({
    id: q.tempId,
    darsPayeReshtehId: q.darsPayeReshtehId,
    type: q.type,
    text: q.text,
    textHtml: q.textHtml,
    options: q.options.filter((o) => o.trim().length > 0),
    optionsHtml: q.optionsHtml,
    imageData: q.imageData,
    answerText: q.answerText,
    answerHtml: q.answerHtml,
    score: q.score,
  }));
}

export function totalScoreOfQuestions(questions: { score: number }[]) {
  return Math.round(
    questions.reduce((sum, q) => sum + (Number(q.score) || 0), 0) * 100,
  ) / 100;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("خواندن فایل تصویر ناموفق بود"));
    reader.readAsDataURL(file);
  });
}

function QuestionEditorCard({
  question,
  index,
  disabled,
  onChange,
  onRemove,
}: {
  question: EditableQuestion;
  index: number;
  disabled?: boolean;
  onChange: (updater: (q: EditableQuestion) => EditableQuestion) => void;
  onRemove: () => void;
}) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("لطفاً فایل تصویر انتخاب کنید.");
      return;
    }
    if (file.size > 900 * 1024) {
      toast.error("حجم تصویر باید کمتر از ۹۰۰ کیلوبایت باشد.");
      return;
    }
    try {
      setUploadingImage(true);
      const dataUrl = await readFileAsDataUrl(file);
      onChange((item) => ({ ...item, imageData: dataUrl }));
    } catch (err: any) {
      toast.error(err?.message || "خطا در بارگذاری تصویر");
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-zinc-700">سوال {index + 1}</span>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={question.type}
            disabled={disabled}
            onChange={(e) =>
              onChange((item) => ({
                ...item,
                type: e.target.value as EditableQuestionType,
              }))
            }
            className="rounded-lg border border-zinc-300 bg-white p-1.5 text-xs"
          >
            {(
              Object.keys(QUESTION_TYPE_LABELS) as EditableQuestionType[]
            ).map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <select
            value={question.score}
            disabled={disabled}
            onChange={(e) =>
              onChange((item) => ({
                ...item,
                score: Number(e.target.value),
              }))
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
            disabled={disabled}
            onClick={onRemove}
            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            title="حذف سوال"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <textarea
        value={question.text}
        disabled={disabled}
        onChange={(e) =>
          onChange((item) => ({
            ...item,
            text: e.target.value,
            textHtml: null,
          }))
        }
        rows={2}
        placeholder="متن سوال..."
        className="w-full rounded-lg border border-zinc-300 bg-white p-2 text-sm"
      />

      {question.imageData ? (
        <div className="mt-2 flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.imageData}
            alt="تصویر سوال"
            className="h-24 w-auto max-w-[220px] rounded-lg border border-zinc-200 bg-white object-contain p-1"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onChange((item) => ({ ...item, imageData: null }))
            }
            className="rounded-lg border border-rose-200 px-2 py-1 text-[10px] text-rose-600 hover:bg-rose-50 disabled:opacity-50"
          >
            حذف تصویر
          </button>
        </div>
      ) : (
        <div className="mt-2">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              e.target.value = "";
              handleImagePick(file);
            }}
          />
          <button
            type="button"
            disabled={disabled || uploadingImage}
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
          >
            <ImagePlus size={13} />
            {uploadingImage ? "در حال بارگذاری..." : "افزودن تصویر به سوال"}
          </button>
        </div>
      )}

      {question.type === "MULTIPLE_CHOICE" && (
        <div className="mt-2 space-y-2">
          <div className="text-[11px] font-medium text-zinc-500">
            گزینه‌ها (گزینه صحیح را انتخاب کنید)
          </div>
          {question.correctOption === null && (
            <div className="flex items-center gap-1 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
              <AlertCircle size={13} />
              گزینه صحیح این سوال مشخص نیست؛ یکی از گزینه‌ها را انتخاب کنید.
            </div>
          )}
          {question.options.map((opt, optIndex) => (
            <div key={optIndex} className="flex items-center gap-2">
              <input
                type="radio"
                name={`correct-${question.tempId}`}
                checked={question.correctOption === optIndex}
                disabled={disabled}
                onChange={() =>
                  onChange((item) => ({
                    ...item,
                    correctOption: optIndex,
                  }))
                }
                className="h-4 w-4"
                title="گزینه صحیح"
              />
              <input
                value={opt}
                disabled={disabled}
                onChange={(e) => {
                  const nextOptions = [...question.options];
                  nextOptions[optIndex] = e.target.value;
                  onChange((item) => ({
                    ...item,
                    options: nextOptions,
                    optionsHtml: null,
                  }));
                }}
                placeholder={`گزینه ${optIndex + 1}`}
                className="flex-1 rounded-lg border border-zinc-300 bg-white p-2 text-xs"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  const nextOptions = question.options.filter(
                    (_, i) => i !== optIndex,
                  );
                  let nextCorrect = question.correctOption;
                  if (nextCorrect === optIndex) nextCorrect = 0;
                  else if (nextCorrect !== null && nextCorrect > optIndex) {
                    nextCorrect -= 1;
                  }
                  onChange((item) => ({
                    ...item,
                    options: nextOptions,
                    optionsHtml: null,
                    correctOption: nextCorrect,
                  }));
                }}
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50"
                title="حذف گزینه"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onChange((item) => ({
                ...item,
                options: [...item.options, ""],
                optionsHtml: null,
              }))
            }
            className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline disabled:opacity-50"
          >
            <Plus size={12} />
            افزودن گزینه
          </button>
        </div>
      )}

      {question.type === "PHOTO" && (
        <div className="mt-2 flex items-center gap-1 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">
          <AlertCircle size={13} />
          دانش‌آموز باید در پاسخ به این سوال تصویر آپلود کند (حداکثر ۳۰۰
          کیلوبایت).
        </div>
      )}

      {(question.type === "FILL_BLANK" || question.type === "DESCRIPTIVE") && (
        <div className="mt-2 flex items-center gap-1 rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-800">
          <CheckCircle2 size={13} />
          دانش‌آموز پاسخ را به صورت متنی تایپ می‌کند و تصحیح آن بر عهده معلم
          است.
        </div>
      )}
    </div>
  );
}

export default function QuestionsEditor({
  questions,
  onChange,
  lessonId,
  disabled = false,
}: {
  questions: EditableQuestion[];
  onChange: (next: EditableQuestion[]) => void;
  lessonId: string;
  disabled?: boolean;
}) {
  const updateQuestion = (
    tempId: string,
    updater: (q: EditableQuestion) => EditableQuestion,
  ) => {
    onChange(
      questions.map((q) => (q.tempId === tempId ? updater(q) : q)),
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-zinc-500">
          {questions.length} سوال • مجموع بارم:{" "}
          {totalScoreOfQuestions(questions)}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onChange([...questions, newEditableQuestion(lessonId)])
          }
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Plus size={14} />
          افزودن سوال
        </button>
      </div>

      {questions.length === 0 && (
        <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
          هنوز سوالی ثبت نشده است. با دکمه «افزودن سوال» شروع کنید.
        </div>
      )}

      {questions.map((q, index) => (
        <QuestionEditorCard
          key={q.tempId}
          question={q}
          index={index}
          disabled={disabled}
          onChange={(updater) => updateQuestion(q.tempId, updater)}
          onRemove={() =>
            onChange(questions.filter((item) => item.tempId !== q.tempId))
          }
        />
      ))}
    </div>
  );
}
