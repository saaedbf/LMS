"use client";

import ExamPrintOverlay from "./ExamPrintOverlay";
import RichContent from "@/components/widgets/RichContent";
import type { PrintQuestion } from "./types";
import { convertGregorianToJalali } from "@/lib/dateUtils";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "-";
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return "-";
  return convertGregorianToJalali(d);
}

function formatTime(value: string | Date | null | undefined) {
  if (!value) return "-";
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return "-";
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ExamPrintHeader({
  schoolTitle,
  lessonTitle,
  gradeTitle,
  startAt,
  endAt,
  durationMinutes,
  periodTitle,
  accent = "#4338ca",
}: {
  schoolTitle: string;
  lessonTitle?: string;
  gradeTitle?: string;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  durationMinutes?: number | null;
  periodTitle?: string;
  accent?: string;
}) {
  return (
    <div style={{ marginBottom: "5mm" }}>
      <div style={{ height: "2.2mm", background: accent, borderRadius: "1mm" }} />
      <div
        style={{
          border: `1px solid ${accent}40`,
          borderTop: "0",
          borderRadius: "0 0 3mm 3mm",
          background: `${accent}0d`,
          padding: "4mm 5mm 3.5mm",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "3mm" }}>
          <div style={{ fontSize: "15pt", fontWeight: 800, color: "#1e1b4b" }}>
            {schoolTitle || "مدرسه"}
          </div>
          {periodTitle && (
            <div
              style={{
                fontSize: "9pt",
                color: accent,
                marginTop: "1mm",
                fontWeight: 600,
              }}
            >
              {periodTitle}
            </div>
          )}
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "2mm",
            fontSize: "10pt",
            fontWeight: 700,
            color: "#1e1b4b",
          }}
        >
          <span>درس: {lessonTitle || "-"}</span>
          {gradeTitle && <span>پایه/رشته: {gradeTitle}</span>}
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "2mm",
            fontSize: "9pt",
            marginTop: "2mm",
            color: "#3730a3",
          }}
        >
          <span>تاریخ آزمون: {formatDate(startAt)}</span>
          <span>ساعت شروع: {formatTime(startAt)}</span>
          {endAt && <span>ساعت پایان: {formatTime(endAt)}</span>}
          {durationMinutes ? (
            <span>مدت: {durationMinutes} دقیقه</span>
          ) : null}
        </div>
      </div>
      <div
        style={{
          marginTop: "3mm",
          fontSize: "8.5pt",
          color: "#444",
          borderTop: "1px dashed #999",
          paddingTop: "2mm",
        }}
      >
        نام و نام خانوادگی: ............................................. &nbsp;
        کلاس: .................... &nbsp; شماره صندلی: ....................
      </div>
    </div>
  );
}

export function PrintQuestionItem({
  question,
  number,
  showScore = true,
  accent = "#4338ca",
}: {
  question: PrintQuestion;
  number: number;
  showScore?: boolean;
  accent?: string;
}) {
  const options = Array.isArray(question.options) ? question.options : [];
  return (
    <div
      style={{
        marginBottom: "4mm",
        breakInside: "avoid",
        pageBreakInside: "avoid",
        fontSize: "10pt",
        lineHeight: 1.9,
      }}
    >
      <div style={{ display: "flex", gap: "2mm", alignItems: "flex-start" }}>
        <span style={{ fontWeight: 700, minWidth: "7mm", color: accent }}>
          سوال {number}:
        </span>
        <div style={{ flex: 1 }}>
          <RichContent
            html={question.textHtml}
            text={question.text}
            className="text-[10pt] leading-8"
          />
          {question.imageData && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={question.imageData}
              alt=""
              style={{
                maxHeight: "55mm",
                maxWidth: "100%",
                margin: "2mm auto",
                display: "block",
                pointerEvents: "none",
              }}
            />
          )}
          {showScore && (
            <span
              style={{
                fontSize: "7.5pt",
                color: "#555",
                marginInlineStart: "1mm",
              }}
            >
              ({question.score} نمره)
            </span>
          )}
        </div>
      </div>

      {question.type === "MULTIPLE_CHOICE" && options.length > 0 && (
        <div
          style={{
            marginTop: "1.5mm",
            marginInlineStart: "8mm",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "1mm 5mm",
          }}
        >
          {options.map((opt, idx) => (
            <div
              key={idx}
              style={{ display: "flex", gap: "1.5mm", alignItems: "flex-start" }}
            >
              <span style={{ fontWeight: 600 }}>{idx + 1})</span>
              <RichContent
                html={question.optionsHtml?.[idx]}
                text={opt}
                className="text-[10pt] leading-8"
              />
            </div>
          ))}
        </div>
      )}

      {question.type === "PHOTO" && (
        <div style={{ marginTop: "2mm", marginInlineStart: "8mm" }}>
          <div
            style={{
              height: "32mm",
              border: "1px dashed #777",
              borderRadius: "2mm",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#888",
              fontSize: "8pt",
            }}
          >
            محل چسباندن تصویر پاسخ
          </div>
        </div>
      )}

      {(question.type === "DESCRIPTIVE" ||
        question.type === "FILL_BLANK") && (
        <div style={{ marginTop: "2mm", marginInlineStart: "8mm" }}>
          <div style={{ color: "#666", fontSize: "8pt" }}>پاسخ:</div>
          <div style={{ borderBottom: "1px dotted #888", height: "7mm" }} />
          <div style={{ borderBottom: "1px dotted #888", height: "7mm" }} />
          {question.type === "DESCRIPTIVE" && (
            <div style={{ borderBottom: "1px dotted #888", height: "7mm" }} />
          )}
        </div>
      )}
    </div>
  );
}

export default function ExamSheetPrint({
  onClose,
  schoolTitle,
  lessonTitle,
  gradeTitle,
  startAt,
  endAt,
  durationMinutes,
  periodTitle,
  questions,
}: {
  onClose: () => void;
  schoolTitle: string;
  lessonTitle: string;
  gradeTitle?: string;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  durationMinutes?: number | null;
  periodTitle?: string;
  questions: PrintQuestion[];
}) {
  return (
    <ExamPrintOverlay
      title="برگه آزمون A4"
      hint="برای چاپ روی کاغذ A4، در پنجره چاپ گزینه‌های حاشیه را روی None/بدون حاشیه تنظیم کنید."
      onClose={onClose}
    >
      <div
        className="exam-print-page"
        style={{
          width: "210mm",
          minHeight: "297mm",
          padding: "12mm",
          boxSizing: "border-box",
          background: "#fff",
          color: "#111",
          direction: "rtl",
          marginBottom: "6mm",
        }}
      >
        <ExamPrintHeader
          schoolTitle={schoolTitle}
          lessonTitle={lessonTitle}
          gradeTitle={gradeTitle}
          startAt={startAt}
          endAt={endAt}
          durationMinutes={durationMinutes}
          periodTitle={periodTitle}
        />

        {questions.length === 0 ? (
          <div style={{ textAlign: "center", color: "#777", fontSize: "10pt" }}>
            سوالی برای این درس ثبت نشده است.
          </div>
        ) : (
          questions.map((q, idx) => (
            <PrintQuestionItem
              key={q.id ?? idx}
              question={q}
              number={idx + 1}
            />
          ))
        )}
      </div>
    </ExamPrintOverlay>
  );
}
