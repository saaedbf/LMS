"use client";

import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
} from "lucide-react";
import {
  bulkCreateQuestionBankItems,
  importQuestionBankFromHtml,
  type QuestionBankBulkRow,
} from "@/actions/questionBankActions";
import {
  difficultyFromLabel,
  questionTypeFromLabel,
  QUESTION_TYPE_LABELS,
} from "@/lib/questionBank/constants";
import type { QuestionBankMeta } from "./types";

type HtmlImportResult = {
  created: number;
  updated: number;
  total: number;
  warnings: string[];
  detected: {
    lessonTitle: string | null;
    chapter: string | null;
    subtitle: string | null;
  };
};

type ExcelRow = QuestionBankBulkRow & {
  _rowNumber: number;
  _error?: string;
};

const OPTION_KEYS_MAX = 8;

function normalizeKey(key: string) {
  return String(key).replace(/[\s\u200c_]+/g, "").trim().toLowerCase();
}

function toEnglishDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (ch) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String("٠١٢٣٤٥٦٧٨٩".indexOf(ch)));
}

function cellText(value: unknown) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

export default function QuestionBankImport({
  meta,
  onImported,
}: {
  meta: QuestionBankMeta;
  onImported: () => void;
}) {
  const [tab, setTab] = useState<"html" | "excel">("html");
  const [payeId, setPayeId] = useState<number>(meta.payes[0]?.id ?? 0);
  const [lessonId, setLessonId] = useState<string>("");
  const [chapter, setChapter] = useState("");
  const [subtitle, setSubtitle] = useState("");

  const [htmlFile, setHtmlFile] = useState<File | null>(null);
  const [importingHtml, setImportingHtml] = useState(false);
  const [htmlResult, setHtmlResult] = useState<HtmlImportResult | null>(null);

  const [excelFileName, setExcelFileName] = useState("");
  const [excelRows, setExcelRows] = useState<ExcelRow[]>([]);
  const [importingExcel, setImportingExcel] = useState(false);
  const [excelResult, setExcelResult] = useState<{
    created: number;
    warnings: string[];
    total: number;
  } | null>(null);

  const lessonsForPaye = useMemo(
    () => meta.lessons.filter((l) => l.payeId === payeId),
    [meta.lessons, payeId],
  );

  function changePaye(nextPayeId: number) {
    setPayeId(nextPayeId);
    const first = meta.lessons.find((l) => l.payeId === nextPayeId);
    setLessonId(first?.id ?? "");
  }

  async function handleHtmlImport() {
    if (!lessonId) {
      toast.error("ابتدا درس مقصد را انتخاب کنید.");
      return;
    }
    if (!htmlFile) {
      toast.error("فایل HTML را انتخاب کنید.");
      return;
    }
    if (htmlFile.size > 12 * 1024 * 1024) {
      toast.error("حجم فایل HTML باید کمتر از ۱۲ مگابایت باشد.");
      return;
    }

    setImportingHtml(true);
    setHtmlResult(null);
    try {
      const html = await htmlFile.text();
      const res = await importQuestionBankFromHtml({
        html,
        darsPayeReshtehId: lessonId,
        chapter: chapter.trim() || null,
        subtitle: subtitle.trim() || null,
      });
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      setHtmlResult(res.data as HtmlImportResult);
      toast.success(
        `${res.data.created} سوال جدید ثبت و ${res.data.updated} سوال به‌روزرسانی شد.`,
      );
      onImported();
    } catch (err: any) {
      toast.error(err?.message || "خطا در خواندن یا ثبت فایل HTML");
    } finally {
      setImportingHtml(false);
    }
  }

  function downloadTemplate() {
    const template = [
      {
        "فصل": "فصل اول : راهبردهای حل مسئله",
        "زیرعنوان": "راهبرد حل مسئله (رسم شکل)",
        "متن سوال": "متن نمونه سوال چندگزینه‌ای...",
        "گزینه 1": "گزینه اول",
        "گزینه 2": "گزینه دوم",
        "گزینه 3": "گزینه سوم",
        "گزینه 4": "گزینه چهارم",
        "گزینه صحیح": 2,
        "سختی": "متوسط",
        "نوع": "چند گزینه‌ای",
        "تصویر": "",
        "پاسخ تشریحی": "توضیح راه‌حل یا پاسخ تشریحی سوال...",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    ws["!cols"] = [
      { wch: 34 },
      { wch: 30 },
      { wch: 55 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 12 },
      { wch: 12 },
      { wch: 16 },
      { wch: 20 },
      { wch: 50 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "بانک سوال");
    XLSX.writeFile(wb, "قالب-ورود-سوالات-بانک.xlsx");
  }

  async function handleExcelFile(file: File | null) {
    if (!file) return;
    setExcelFileName(file.name);
    setExcelResult(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) {
        toast.error("فایل اکسل هیچ شیتی ندارد.");
        return;
      }
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        wb.Sheets[sheetName],
        { defval: "" },
      );

      const parsed: ExcelRow[] = json
        .map((raw, index) => parseRow(raw, index + 2))
        .filter((row) => row.text || row._error);

      setExcelRows(parsed);
      if (parsed.length === 0) {
        toast.error("هیچ ردیف معتبری در فایل پیدا نشد.");
      }
    } catch (err: any) {
      toast.error(err?.message || "خطا در خواندن فایل اکسل");
    }
  }

  function parseRow(raw: Record<string, unknown>, rowNumber: number): ExcelRow {
    const map = new Map<string, unknown>();
    for (const [key, value] of Object.entries(raw)) {
      map.set(normalizeKey(key), value);
    }
    const get = (...aliases: string[]) => {
      for (const alias of aliases) {
        const key = normalizeKey(alias);
        if (map.has(key)) return map.get(key);
      }
      return "";
    };

    const text = cellText(get("متن سوال", "سوال", "متن", "text", "question"));
    const chapterValue = cellText(get("فصل", "chapter"));
    const subtitleValue = cellText(get("زیرعنوان", "زیر عنوان", "subtitle"));
    const difficultyValue = cellText(get("سختی", "سطح", "difficulty"));
    const typeValue = cellText(get("نوع", "نوع سوال", "type"));
    const imageValue = cellText(get("تصویر", "image", "عکس"));
    const answerTextValue = cellText(
      get("پاسخ تشریحی", "پاسخ تشریحی سوال", "answertext", "explanation"),
    );

    const optionEntries: { n: number; text: string }[] = [];
    for (let i = 1; i <= OPTION_KEYS_MAX; i++) {
      const value = cellText(
        get(`گزینه ${i}`, `گزینه${i}`, `option ${i}`, `option${i}`),
      );
      if (value) optionEntries.push({ n: i, text: value });
    }
    optionEntries.sort((a, b) => a.n - b.n);
    const options = optionEntries.map((o) => o.text);

    const type = questionTypeFromLabel(typeValue);
    let correctOption: number | null = null;
    const correctRaw = cellText(
      get("گزینه صحیح", "گزینهصحیح", "پاسخ", "کلید", "correct", "answer"),
    );
    if (correctRaw) {
      const numeric = Number(toEnglishDigits(correctRaw));
      if (
        Number.isInteger(numeric) &&
        numeric >= 1 &&
        numeric <= options.length
      ) {
        correctOption = numeric - 1;
      } else {
        const idx = options.findIndex(
          (o) => normalizeKey(o) === normalizeKey(correctRaw),
        );
        if (idx >= 0) correctOption = idx;
      }
    }

    const imageData = /^data:image\//i.test(imageValue) ? imageValue : null;

    let error = "";
    if (!text) error = "متن سوال خالی است";
    else if (type === "MULTIPLE_CHOICE" && options.length < 2) {
      error = "برای سوال چندگزینه‌ای حداقل دو گزینه لازم است";
    } else if (type === "MULTIPLE_CHOICE" && correctOption === null) {
      error = "گزینه صحیح مشخص نیست";
    }

    return {
      _rowNumber: rowNumber,
      _error: error || undefined,
      text,
      chapter: chapterValue || null,
      subtitle: subtitleValue || null,
      type,
      options,
      correctOption,
      difficulty: difficultyFromLabel(difficultyValue),
      imageData,
      answerText: answerTextValue || null,
    };
  }

  async function handleExcelImport() {
    if (!lessonId) {
      toast.error("ابتدا درس مقصد را انتخاب کنید.");
      return;
    }
    const validRows = excelRows.filter((r) => !r._error && r.text);
    if (validRows.length === 0) {
      toast.error("ردیف معتبری برای ثبت وجود ندارد.");
      return;
    }

    setImportingExcel(true);
    setExcelResult(null);
    try {
      const res = await bulkCreateQuestionBankItems({
        darsPayeReshtehId: lessonId,
        source: "excel",
        rows: validRows.map((r) => ({
          text: r.text,
          chapter: r.chapter,
          subtitle: r.subtitle,
          type: r.type,
          options: r.options,
          correctOption: r.correctOption,
          difficulty: r.difficulty,
          imageData: r.imageData,
          answerText: r.answerText,
        })),
      });
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      setExcelResult(res.data as any);
      toast.success(`${res.data.created} سوال از فایل اکسل ثبت شد.`);
      onImported();
    } catch (err: any) {
      toast.error(err?.message || "خطا در ثبت گروهی سوالات");
    } finally {
      setImportingExcel(false);
    }
  }

  const okExcelRows = excelRows.filter((r) => !r._error).length;
  const badExcelRows = excelRows.length - okExcelRows;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              پایه
            </label>
            <select
              value={payeId}
              onChange={(e) => changePaye(Number(e.target.value))}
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
              درس مقصد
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
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("html")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === "html"
              ? "bg-fuchsia-600 text-white"
              : "border border-zinc-300 bg-white text-zinc-700"
          }`}
        >
          <FileText size={15} />
          فایل HTML مونتا
        </button>
        <button
          type="button"
          onClick={() => setTab("excel")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === "excel"
              ? "bg-emerald-600 text-white"
              : "border border-zinc-300 bg-white text-zinc-700"
          }`}
        >
          <FileSpreadsheet size={15} />
          اکسل / CSV
        </button>
      </div>

      {tab === "html" && (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs leading-6 text-blue-800">
            فایل ذخیره‌شده صفحه «ساخت آزمون با بانک سوال» در مونتا را انتخاب
            کنید. متن سوال، گزینه‌ها، گزینه صحیح، سطح دشواری، شکل سوال و پاسخ
            تشریحی (در صورت وجود) استخراج می‌شود. فقط سوالات موجود در همان صفحه
            ذخیره‌شده
            (مثلاً ۳۰ سوال) وارد می‌شوند؛ برای سوالات بیشتر، صفحه بعدی را هم
            ذخیره و دوباره وارد کنید. پیشنهاد می‌شود قبل از ثبت نهایی، لیست
            سوالات را بررسی کنید.
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                فصل (اختیاری - جایگزین مقدار فایل)
              </label>
              <input
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                placeholder="مثال: فصل اول : راهبردهای حل مسئله"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                زیرعنوان (اختیاری)
              </label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                placeholder="مثال: راهبرد حل مسئله (رسم شکل)"
              />
            </div>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 p-6 text-center hover:border-fuchsia-400 hover:bg-fuchsia-50/40">
            <Upload size={24} className="text-fuchsia-600" />
            <span className="text-sm font-medium text-zinc-700">
              {htmlFile ? htmlFile.name : "انتخاب فایل HTML"}
            </span>
            <span className="text-[11px] text-zinc-500">
              فرمت‌های .htm و .html — حداکثر ۱۲ مگابایت
            </span>
            <input
              type="file"
              accept=".html,.htm,text/html"
              className="hidden"
              onChange={(e) => setHtmlFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <button
            type="button"
            onClick={handleHtmlImport}
            disabled={importingHtml || !htmlFile || !lessonId}
            className="inline-flex items-center gap-2 rounded-lg bg-fuchsia-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-fuchsia-700 disabled:opacity-60"
          >
            {importingHtml ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Upload size={16} />
            )}
            {importingHtml ? "در حال استخراج و ثبت..." : "استخراج و ثبت سوالات"}
          </button>

          {htmlResult && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 size={15} />
                {htmlResult.created} سوال جدید و {htmlResult.updated} سوال
                به‌روزرسانی شد (از {htmlResult.total} سوال استخراج‌شده).
              </div>
              {htmlResult.detected.chapter && (
                <div>فصل تشخیص‌داده‌شده: {htmlResult.detected.chapter}</div>
              )}
              {htmlResult.detected.subtitle && (
                <div>
                  زیرعنوان تشخیص‌داده‌شده: {htmlResult.detected.subtitle}
                </div>
              )}
              {htmlResult.warnings.length > 0 && (
                <ul className="list-disc space-y-1 pr-4 text-amber-800">
                  {htmlResult.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "excel" && (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-6 text-emerald-800">
            ستون‌های مورد نیاز: فصل، زیرعنوان، متن سوال، گزینه ۱ تا ۶، گزینه
            صحیح، سختی، نوع (اختیاری)، تصویر (اختیاری، Data URL) و پاسخ
            تشریحی (اختیاری). فایل CSV هم پشتیبانی می‌شود.
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
            >
              <Download size={14} />
              دانلود قالب اکسل
            </button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
              <Upload size={14} />
              {excelFileName || "انتخاب فایل اکسل / CSV"}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => handleExcelFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {excelRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-emerald-100 px-2 py-1 font-medium text-emerald-700">
                  {okExcelRows} ردیف معتبر
                </span>
                {badExcelRows > 0 && (
                  <span className="rounded-lg bg-rose-100 px-2 py-1 font-medium text-rose-700">
                    {badExcelRows} ردیف دارای خطا
                  </span>
                )}
              </div>

              <div className="max-h-64 overflow-auto rounded-lg border border-zinc-200">
                <table className="w-full text-right text-[11px]">
                  <thead className="bg-zinc-50 text-zinc-600">
                    <tr>
                      <th className="p-2">ردیف</th>
                      <th className="p-2">متن سوال</th>
                      <th className="p-2">تعداد گزینه</th>
                      <th className="p-2">گزینه صحیح</th>
                      <th className="p-2">سختی</th>
                      <th className="p-2">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {excelRows.slice(0, 50).map((row) => (
                      <tr
                        key={row._rowNumber}
                        className="border-t border-zinc-100"
                      >
                        <td className="p-2 text-zinc-500">{row._rowNumber}</td>
                        <td className="max-w-[280px] truncate p-2">
                          {row.text || "—"}
                        </td>
                        <td className="p-2">{row.options.length}</td>
                        <td className="p-2">
                          {row.correctOption === null ||
                          row.correctOption === undefined
                            ? "—"
                            : row.options[row.correctOption] || "—"}
                        </td>
                        <td className="p-2">
                          {row.difficulty === "EASY"
                            ? "آسان"
                            : row.difficulty === "HARD"
                              ? "سخت"
                              : "متوسط"}
                        </td>
                        <td className="p-2">
                          {row._error ? (
                            <span className="inline-flex items-center gap-1 text-rose-600">
                              <AlertCircle size={12} />
                              {row._error}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-600">
                              <CheckCircle2 size={12} />
                              آماده ثبت
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleExcelImport}
            disabled={importingExcel || okExcelRows === 0 || !lessonId}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {importingExcel ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Upload size={16} />
            )}
            {importingExcel
              ? "در حال ثبت..."
              : `ثبت ${okExcelRows} سوال در بانک`}
          </button>

          {excelResult && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 size={15} />
                {excelResult.created} سوال از {excelResult.total} ردیف ثبت شد.
              </div>
              {excelResult.warnings.length > 0 && (
                <ul className="list-disc space-y-1 pr-4 text-amber-800">
                  {excelResult.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[11px] leading-6 text-zinc-600">
        نکته: در فایل اکسل، «نوع» را می‌توانید خالی بگذارید تا چندگزینه‌ای در
        نظر گرفته شود. برای سوالات تشریحی/جای خالی/عکس، گزینه‌ها اختیاری هستند.
        انواع پشتیبانی‌شده: {Object.values(QUESTION_TYPE_LABELS).join("، ")}.
      </div>
    </div>
  );
}
