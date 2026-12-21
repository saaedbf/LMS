"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileImage,
  Loader2,
  ScanLine,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import {
  loadImageFileToImageData,
  scanAnswerSheetImage,
} from "@/lib/examScanner/omr";
import { getAnswerSheetPageCount } from "@/lib/examScanner/layout";
import { submitScannedAnswerSheets } from "@/actions/onlineExamActions";

export type ScanQuestionItem = {
  id: string;
  type: "MULTIPLE_CHOICE" | "FILL_BLANK" | "DESCRIPTIVE" | "PHOTO";
  text: string;
  score: number;
  order: number;
  lessonTitle: string;
  options?: string[];
  optionsCount?: number;
  correctOption?: number | null;
};

export type ScanStudentItem = {
  enrollmentId: string;
  studentName: string;
  nationalCode: string;
  klassTitle: string;
};

type FileLog = {
  name: string;
  ok: boolean;
  message: string;
};

type ScannedQuestionDetail = {
  questionId: string;
  order: number;
  selectedOption: number | null;
  correctOption: number | null;
  isCorrect: boolean;
  score: number;
  maxScore: number;
};

type SubmittedResult = {
  enrollmentId: string;
  studentName: string;
  totalScore: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  totalQuestions: number;
  details: ScannedQuestionDetail[];
};

function toFaDigits(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export default function AnswerSheetScanner({
  examId,
  examTitle,
  questions,
  students,
}: {
  examId: string;
  examTitle: string;
  questions: ScanQuestionItem[];
  students: ScanStudentItem[];
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState("");
  const [logs, setLogs] = useState<FileLog[]>([]);
  const [results, setResults] = useState<SubmittedResult[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [detailResult, setDetailResult] = useState<SubmittedResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const orderedQuestions = useMemo(
    () => [...questions].sort((a, b) => a.order - b.order),
    [questions],
  );
  const questionInfoById = useMemo(
    () =>
      new Map(
        orderedQuestions.map((q, index) => [
          q.id,
          {
            number: index + 1,
            text: q.text,
            options: q.options ?? [],
          },
        ]),
      ),
    [orderedQuestions],
  );
  const pageCount = getAnswerSheetPageCount(orderedQuestions.length);
  const studentsById = useMemo(
    () => new Map(students.map((s) => [s.enrollmentId, s])),
    [students],
  );
  const mcqCount = orderedQuestions.filter(
    (q) => q.type === "MULTIPLE_CHOICE",
  ).length;

  const onSelectFiles = (list: FileList | null) => {
    if (!list) return;
    const next = Array.from(list).filter(
      (f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(f.name),
    );
    if (next.length === 0) {
      toast.error("لطفاً تصویر پاسخ‌برگ‌ها (PNG/JPG) انتخاب کنید.");
      return;
    }
    setFiles((prev) => [...prev, ...next]);
    setLogs([]);
    setResults([]);
    setSummary(null);
    setDetailResult(null);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleProcess = async () => {
    if (files.length === 0) {
      toast.error("ابتدا تصویر پاسخ‌برگ‌ها را انتخاب کنید.");
      return;
    }
    if (orderedQuestions.length === 0) {
      toast.error("این آزمون سوالی ندارد.");
      return;
    }

    setProcessing(true);
    setResults([]);
    setSummary(null);
    setLogs([]);
    setDetailResult(null);

    const aggregated = new Map<
      string,
      {
        answers: Map<number, number | null>;
        pages: Set<number>;
      }
    >();
    const fileLogs: FileLog[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress(
          `پردازش تصویر ${i + 1} از ${files.length}: ${file.name}`,
        );
        // اجازه به مرورگر برای به‌روزرسانی وضعیت
        await new Promise((r) => setTimeout(r, 10));
        try {
          const imageData = await loadImageFileToImageData(file, 2200);
          const scanned = scanAnswerSheetImage(
            imageData,
            orderedQuestions.length,
            (msg) => setProgress(`${file.name}: ${msg}`),
            {
              examId,
              enrollmentIds: students.map((student) => student.enrollmentId),
            },
          );

          if (scanned.examId !== examId) {
            throw new Error("این پاسخ‌برگ متعلق به آزمون دیگری است.");
          }
          const student = studentsById.get(scanned.enrollmentId);
          if (!student) {
            throw new Error(
              "دانش‌آموز این پاسخ‌برگ در کلاس‌های این آزمون یافت نشد.",
            );
          }

          let entry = aggregated.get(scanned.enrollmentId);
          if (!entry) {
            entry = { answers: new Map(), pages: new Set() };
            aggregated.set(scanned.enrollmentId, entry);
          }
          entry.pages.add(scanned.page);
          for (const ans of scanned.answers) {
            // اگر صفحه‌ای دوباره اسکن شده، آخرین مقدار ثبت می‌شود.
            entry.answers.set(ans.globalIndex, ans.selectedOption);
          }

          fileLogs.push({
            name: file.name,
            ok: true,
            message: `${student.studentName} — صفحه ${scanned.page} از ${scanned.pageCount}`,
          });
        } catch (err: any) {
          fileLogs.push({
            name: file.name,
            ok: false,
            message: err?.message || "خطا در پردازش تصویر",
          });
        }
        setLogs([...fileLogs]);
      }

      if (aggregated.size === 0) {
        setSummary("هیچ پاسخ‌برگ معتبری شناسایی نشد.");
        toast.error("هیچ پاسخ‌برگ معتبری شناسایی نشد.");
        return;
      }

      const payloadResults: {
        enrollmentId: string;
        answers: { questionId: string; selectedOption: number | null }[];
      }[] = [];

      for (const [enrollmentId, entry] of aggregated.entries()) {
        if (entry.pages.size < pageCount) {
          fileLogs.push({
            name: studentsById.get(enrollmentId)?.studentName || enrollmentId,
            ok: false,
            message: `فقط ${entry.pages.size} صفحه از ${pageCount} صفحه اسکن شده است؛ سوالات صفحات دیگر خالی لحاظ می‌شوند.`,
          });
        }
        const answers = orderedQuestions.map((q, index) => ({
          questionId: q.id,
          selectedOption: entry.answers.get(index) ?? null,
        }));
        payloadResults.push({ enrollmentId, answers });
      }
      setLogs([...fileLogs]);

      setProgress("ارسال نتایج به سرور...");
      const res = await submitScannedAnswerSheets({
        examId,
        results: payloadResults,
      });
      if (res.status === "error") {
        toast.error(res.error);
        setSummary(res.error);
        return;
      }

      setResults(res.data.results as SubmittedResult[]);
      setSummary(
        `${res.data.results.length} دانش‌آموز تصحیح و نتیجه در سرور ثبت شد.`,
      );
      toast.success("نتایج پاسخ‌برگ‌ها با موفقیت ثبت شد.");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "خطا در پردازش پاسخ‌برگ‌ها");
    } finally {
      setProcessing(false);
      setProgress("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs leading-6 text-indigo-900">
        <p className="font-semibold">راهنمای اسکن پاسخ‌برگ</p>
        <ul className="mt-1 list-inside list-disc space-y-0.5">
          <li>
            آزمون: <strong>{examTitle}</strong> —{" "}
            {orderedQuestions.length} سوال ({mcqCount} تستی) — هر دانش‌آموز{" "}
            {pageCount} صفحه پاسخ‌برگ
          </li>
          <li>
            تصاویر پاسخ‌برگ‌های چاپ‌شده را (ترجیحاً اسکن‌شده و صاف، با تمام
            نشانه‌های چهار گوشه و کد QR بالا) بارگذاری کنید. برگه‌های قدیمی
            دارای بارکد خطی نیز پشتیبانی می‌شوند.
          </li>
          <li>
            پردازش تصاویر و تشخیص حباب‌ها به صورت سمت کلاینت انجام می‌شود و
            نتایج نهایی برای ثبت نمره به سرور ارسال می‌گردد.
          </li>
          <li>
            تصحیح خودکار بر اساس کلید آزمون فقط برای سوالات چندگزینه‌ای انجام
            می‌شود.
          </li>
        </ul>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-800">
              بارگذاری تصاویر پاسخ‌برگ‌ها
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              می‌توانید چند تصویر (چند دانش‌آموز یا چند صفحه) را یکجا انتخاب
              کنید.
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              onSelectFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            <Upload size={15} />
            انتخاب تصاویر
          </button>
        </div>

        {files.length > 0 && (
          <div className="mt-3 space-y-2">
            {files.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileImage size={15} className="flex-none text-indigo-600" />
                  <span className="truncate text-zinc-700">{file.name}</span>
                  <span className="flex-none text-[10px] text-zinc-400">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </div>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => removeFile(index)}
                  className="rounded p-1 text-zinc-400 hover:bg-white hover:text-rose-600 disabled:opacity-50"
                  title="حذف"
                >
                  <XCircle size={15} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={processing || files.length === 0}
            onClick={handleProcess}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {processing ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <ScanLine size={16} />
            )}
            {processing
              ? "در حال پردازش..."
              : `پردازش و ثبت نتایج (${files.length} تصویر)`}
          </button>
          {processing && progress && (
            <span className="text-xs text-indigo-700">{progress}</span>
          )}
        </div>
      </div>

      {logs.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-zinc-800">
            گزارش پردازش تصاویر
          </h3>
          <div className="space-y-1.5">
            {logs.map((log, i) => (
              <div
                key={i}
                className={`flex items-start gap-2 rounded-lg p-2 text-xs ${
                  log.ok
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {log.ok ? (
                  <CheckCircle2 size={14} className="mt-0.5 flex-none" />
                ) : (
                  <AlertTriangle size={14} className="mt-0.5 flex-none" />
                )}
                <div>
                  <span className="font-semibold">{log.name}</span>
                  <span className="mx-1">—</span>
                  <span>{log.message}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {summary && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {summary}
        </div>
      )}

      {results.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-zinc-800">
            نتایج ثبت‌شده در سرور
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-right text-zinc-500">
                  <th className="py-2 pl-3">دانش‌آموز</th>
                  <th className="py-2 pl-3">نمره خام</th>
                  <th className="py-2 pl-3">صحیح</th>
                  <th className="py-2 pl-3">غلط</th>
                  <th className="py-2 pl-3">بی‌پاسخ</th>
                  <th className="py-2 pl-3">کل سوالات تستی</th>
                  <th className="py-2 pl-3">جزئیات</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr
                    key={r.enrollmentId}
                    className="border-b border-zinc-100 last:border-0"
                  >
                    <td className="py-2 pl-3 font-medium text-zinc-800">
                      {r.studentName}
                    </td>
                    <td className="py-2 pl-3 font-bold text-indigo-700">
                      {r.totalScore}
                    </td>
                    <td className="py-2 pl-3 text-emerald-700">
                      {r.correctCount}
                    </td>
                    <td className="py-2 pl-3 text-rose-700">{r.wrongCount}</td>
                    <td className="py-2 pl-3 text-zinc-500">{r.blankCount}</td>
                    <td className="py-2 pl-3 text-zinc-500">
                      {r.totalQuestions}
                    </td>
                    <td className="py-2 pl-3">
                      <button
                        type="button"
                        onClick={() => setDetailResult(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        <Eye size={13} />
                        مشاهده پاسخ‌ها
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {detailResult && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-zinc-900/60 p-3"
          onClick={() => setDetailResult(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 p-4">
              <div>
                <h3 className="text-sm font-bold text-zinc-800">
                  جزئیات پاسخ‌برگ {detailResult.studentName}
                </h3>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700">
                    صحیح: {toFaDigits(detailResult.correctCount)}
                  </span>
                  <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-700">
                    غلط: {toFaDigits(detailResult.wrongCount)}
                  </span>
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-600">
                    بی‌پاسخ: {toFaDigits(detailResult.blankCount)}
                  </span>
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-indigo-700">
                    نمره خام: {toFaDigits(detailResult.totalScore)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailResult(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                title="بستن"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-auto p-4">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-right text-zinc-500">
                    <th className="py-2 pl-3">شماره</th>
                    <th className="py-2 pl-3">سوال</th>
                    <th className="py-2 pl-3">پاسخ علامت‌خورده</th>
                    <th className="py-2 pl-3">پاسخ صحیح</th>
                    <th className="py-2 pl-3">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailResult.details ?? []).map((d) => {
                    const meta = questionInfoById.get(d.questionId);
                    const isBlank = d.selectedOption === null;
                    const statusLabel = isBlank
                      ? "بی‌پاسخ"
                      : d.isCorrect
                        ? "صحیح"
                        : "غلط";
                    const statusClass = isBlank
                      ? "bg-zinc-100 text-zinc-600"
                      : d.isCorrect
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700";
                    const formatAnswer = (option: number | null | undefined) => {
                      if (option === null || option === undefined) return "—";
                      const text = meta?.options?.[option];
                      const label = `گزینه ${toFaDigits(option + 1)}`;
                      return text ? `${label} — ${text}` : label;
                    };
                    return (
                      <tr
                        key={d.questionId}
                        className="border-b border-zinc-100 align-top last:border-0"
                      >
                        <td className="py-2 pl-3 text-zinc-500">
                          {toFaDigits(meta?.number ?? 0)}
                        </td>
                        <td className="py-2 pl-3">
                          <div className="max-w-[320px] whitespace-pre-wrap text-[11px] leading-5 text-zinc-700">
                            {meta?.text || "—"}
                          </div>
                        </td>
                        <td className="py-2 pl-3 text-zinc-700">
                          {formatAnswer(d.selectedOption)}
                        </td>
                        <td className="py-2 pl-3 text-zinc-700">
                          {formatAnswer(d.correctOption)}
                        </td>
                        <td className="py-2 pl-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${statusClass}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
