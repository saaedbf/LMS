"use client";

import type { CSSProperties } from "react";
import ExamPrintOverlay from "./ExamPrintOverlay";
import { PrintQuestionItem } from "./ExamSheetPrint";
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

export type BookletLesson = {
  id: string;
  title: string;
  questions: PrintQuestion[];
};

const LESSON_ACCENTS = [
  "#4338ca",
  "#7c3aed",
  "#c026d3",
  "#0f766e",
  "#b45309",
  "#be123c",
  "#1d4ed8",
  "#6d28d9",
];

export default function ExamBookletPrint({
  onClose,
  schoolTitle,
  periodTitle,
  payeTitle,
  reshtehTitle,
  startAt,
  endAt,
  durationMinutes,
  lessons,
}: {
  onClose: () => void;
  schoolTitle: string;
  periodTitle?: string;
  payeTitle: string;
  reshtehTitle: string;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  durationMinutes?: number | null;
  lessons: BookletLesson[];
}) {
  const allQuestions = lessons.flatMap((l) => l.questions);
  const totalScore = allQuestions.reduce(
    (sum, q) => sum + (Number(q.score) || 0),
    0,
  );

  let runningNumber = 0;
  const lessonsWithStart = lessons.map((lesson) => {
    const startNumber = runningNumber + 1;
    runningNumber += lesson.questions.length;
    const score = lesson.questions.reduce(
      (sum, q) => sum + (Number(q.score) || 0),
      0,
    );
    return { lesson, startNumber, score };
  });

  const metaItems: { label: string; value: string }[] = [
    { label: "تاریخ آزمون", value: formatDate(startAt) },
    { label: "ساعت شروع", value: formatTime(startAt) },
    { label: "ساعت پایان", value: endAt ? formatTime(endAt) : "-" },
    {
      label: "مدت پاسخ‌دهی",
      value: durationMinutes ? `${durationMinutes} دقیقه` : "-",
    },
    { label: "تعداد سوال", value: `${allQuestions.length} سوال` },
    { label: "مجموع بارم", value: `${totalScore} نمره` },
  ];

  return (
    <ExamPrintOverlay
      title="دفترچه آزمون A4 (رنگی)"
      hint="صفحه اول جلد و راهنمای آزمون است و سپس سوالات دروس به صورت پیوسته با رنگ اختصاصی هر درس چاپ می‌شود. برای چاپ رنگی، در پنجره چاپ گزینه Background graphics را فعال کنید."
      onClose={onClose}
    >
      {/* جلد دفترچه */}
      <div
        className="exam-print-page exam-print-cover"
        style={{
          width: "210mm",
          minHeight: "297mm",
          boxSizing: "border-box",
          background: "#fff",
          color: "#1e1b4b",
          direction: "rtl",
          marginBottom: "6mm",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            background:
              "linear-gradient(135deg, #312e81 0%, #4338ca 48%, #7c3aed 100%)",
            color: "#fff",
            padding: "16mm 16mm 13mm",
            borderBottomLeftRadius: "12mm",
            borderBottomRightRadius: "12mm",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "4mm",
              fontSize: "11pt",
              fontWeight: 700,
            }}
          >
            <span>{schoolTitle}</span>
            {periodTitle && (
              <span
                style={{
                  background: "rgba(255,255,255,0.18)",
                  padding: "1.5mm 4mm",
                  borderRadius: "999px",
                  fontSize: "9pt",
                  fontWeight: 600,
                }}
              >
                {periodTitle}
              </span>
            )}
          </div>

          <div style={{ textAlign: "center", marginTop: "10mm" }}>
            <div
              style={{
                display: "inline-block",
                border: "1px solid rgba(255,255,255,0.45)",
                borderRadius: "999px",
                padding: "1mm 5mm",
                fontSize: "9pt",
                letterSpacing: "0.3mm",
                marginBottom: "4mm",
              }}
            >
              آزمون کتبی
            </div>
            <div
              style={{
                fontSize: "32pt",
                fontWeight: 900,
                letterSpacing: "0.5mm",
                lineHeight: 1.3,
              }}
            >
              دفترچه آزمون
            </div>
            <div
              style={{
                marginTop: "3mm",
                fontSize: "15pt",
                fontWeight: 700,
              }}
            >
              {payeTitle}
              {reshtehTitle ? ` - ${reshtehTitle}` : ""}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "2mm",
              marginTop: "7mm",
            }}
          >
            {["#f0abfc", "#a5b4fc", "#67e8f9", "#fde68a"].map((color) => (
              <span
                key={color}
                style={{
                  display: "block",
                  width: "16mm",
                  height: "1.6mm",
                  borderRadius: "999px",
                  background: color,
                }}
              />
            ))}
          </div>
        </div>

        <div
          style={{
            padding: "9mm 16mm 10mm",
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: "6mm",
          }}
        >
          {/* مشخصات آزمون */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: "3mm",
            }}
          >
            {metaItems.map((item, idx) => (
              <div
                key={item.label}
                style={{
                  background: idx % 2 === 0 ? "#eef2ff" : "#faf5ff",
                  border: "1px solid #ddd6fe",
                  borderRight: `3px solid ${
                    idx % 2 === 0 ? "#4338ca" : "#7c3aed"
                  }`,
                  borderRadius: "3mm",
                  padding: "2.5mm 4mm",
                }}
              >
                <div style={{ fontSize: "8pt", color: "#6366f1" }}>
                  {item.label}
                </div>
                <div
                  style={{
                    marginTop: "1mm",
                    fontSize: "11pt",
                    fontWeight: 800,
                    color: "#312e81",
                  }}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* راهنمای پاسخ‌دهی */}
          <div
            style={{
              border: "1px solid #ddd6fe",
              borderRight: "4px solid #7c3aed",
              background: "#faf5ff",
              borderRadius: "3mm",
              padding: "4mm 5mm",
            }}
          >
            <div
              style={{
                fontWeight: 800,
                color: "#5b21b6",
                fontSize: "11pt",
                marginBottom: "1.5mm",
              }}
            >
              راهنمای پاسخ‌دهی
            </div>
            <ul
              style={{
                margin: 0,
                paddingInlineStart: "5mm",
                fontSize: "9pt",
                lineHeight: 2,
                color: "#3b0764",
              }}
            >
              <li>
                این دفترچه شامل <strong>{allQuestions.length} سوال</strong> با
                مجموع <strong>{totalScore} بارم</strong> است؛ پیش از شروع،
                تعداد صفحات و سلامت آن را بررسی کنید.
              </li>
              <li>
                پاسخ سوالات چندگزینه‌ای را روی <strong>پاسخ‌برگ</strong> با
                مداد مشکی پر کنید.
              </li>
              <li>
                سوالات تشریحی و جای خالی را در همان محل مشخص‌شده در دفترچه
                پاسخ دهید.
              </li>
              {durationMinutes ? (
                <li>
                  مدت پاسخ‌دهی <strong>{durationMinutes} دقیقه</strong> است؛
                  مدیریت زمان را در نظر بگیرید.
                </li>
              ) : null}
              <li>
                در پایان، دفترچه و پاسخ‌برگ را سالم و کامل تحویل دهید.
              </li>
            </ul>
          </div>

          {/* فهرست دروس */}
          <div>
            <div
              style={{
                fontSize: "11pt",
                fontWeight: 800,
                color: "#312e81",
                marginBottom: "2.5mm",
              }}
            >
              فهرست دروس و سوالات
            </div>
            {lessonsWithStart.length === 0 ? (
              <div
                style={{
                  border: "1px dashed #c7d2fe",
                  borderRadius: "3mm",
                  padding: "5mm",
                  textAlign: "center",
                  fontSize: "9.5pt",
                  color: "#6b7280",
                }}
              >
                برای این آزمون سوالی ثبت نشده است.
              </div>
            ) : (
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "9pt",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#eef2ff",
                      color: "#312e81",
                      textAlign: "center",
                    }}
                  >
                    <th style={cellStyle}>ردیف</th>
                    <th style={{ ...cellStyle, textAlign: "right" }}>
                      نام درس
                    </th>
                    <th style={cellStyle}>شماره سوال</th>
                    <th style={cellStyle}>تعداد</th>
                    <th style={cellStyle}>بارم</th>
                  </tr>
                </thead>
                <tbody>
                  {lessonsWithStart.map(
                    ({ lesson, startNumber, score }, idx) => {
                      const endNumber =
                        startNumber + lesson.questions.length - 1;
                      const accent =
                        LESSON_ACCENTS[idx % LESSON_ACCENTS.length];
                      return (
                        <tr
                          key={lesson.id}
                          style={{
                            background:
                              idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                          }}
                        >
                          <td
                            style={{
                              ...cellStyle,
                              borderRight: `4px solid ${accent}`,
                              fontWeight: 700,
                              color: accent,
                            }}
                          >
                            {idx + 1}
                          </td>
                          <td style={{ ...cellStyle, textAlign: "right" }}>
                            {lesson.title}
                          </td>
                          <td style={cellStyle}>
                            {lesson.questions.length
                              ? `${startNumber} تا ${endNumber}`
                              : "-"}
                          </td>
                          <td style={cellStyle}>
                            {lesson.questions.length}
                          </td>
                          <td style={cellStyle}>{score}</td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* مشخصات دانش‌آموز */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.6fr 1fr 1fr",
              gap: "4mm",
              border: "1px solid #c7d2fe",
              borderRadius: "3mm",
              padding: "4mm",
              marginTop: "auto",
            }}
          >
            {[
              "نام و نام خانوادگی",
              "کلاس",
              "شماره صندلی",
            ].map((label) => (
              <div key={label}>
                <div
                  style={{
                    fontSize: "8pt",
                    color: "#6366f1",
                    marginBottom: "2.5mm",
                  }}
                >
                  {label}
                </div>
                <div style={{ borderBottom: "1px dashed #818cf8" }} />
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              borderTop: "2px solid #4338ca",
              paddingTop: "3mm",
              fontSize: "8.5pt",
              color: "#4338ca",
              fontWeight: 600,
            }}
          >
            <span>{schoolTitle}</span>
            <span>
              دفترچه آزمون • {payeTitle}
              {reshtehTitle ? ` - ${reshtehTitle}` : ""}
            </span>
            <span>موفق باشید</span>
          </div>
        </div>
      </div>

      {/* روند پیوسته سوالات دروس؛ شکست صفحه فقط در صورت نیاز و پایان صفحه */}
      <div
        className="exam-print-flow"
        style={{
          width: "210mm",
          boxSizing: "border-box",
          padding: "12mm",
          background: "#fff",
          color: "#111",
          direction: "rtl",
          marginBottom: "6mm",
        }}
      >
        {lessonsWithStart.map(({ lesson, startNumber }, lessonIdx) => {
          const accent = LESSON_ACCENTS[lessonIdx % LESSON_ACCENTS.length];
          const firstQuestion = lesson.questions[0];
          const restQuestions = lesson.questions.slice(1);
          return (
            <div key={lesson.id} className="exam-print-lesson">
              <div
                style={{
                  breakInside: "avoid",
                  pageBreakInside: "avoid",
                }}
              >
                <div
                  className="exam-lesson-heading"
                  style={{
                    marginBottom: "4mm",
                    padding: "2.5mm 4mm",
                    borderRadius: "2.5mm",
                    borderRight: `4px solid ${accent}`,
                    background: `${accent}12`,
                    display: "flex",
                    alignItems: "center",
                    gap: "2mm",
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      width: "2.6mm",
                      height: "2.6mm",
                      borderRadius: "999px",
                      background: accent,
                    }}
                  />
                  <span
                    style={{
                      fontSize: "12.5pt",
                      fontWeight: 800,
                      color: accent,
                    }}
                  >
                    سوالات درس {lesson.title}
                  </span>
                </div>
                {firstQuestion ? (
                  <PrintQuestionItem
                    key={firstQuestion.id ?? `${lesson.id}-0`}
                    question={firstQuestion}
                    number={startNumber}
                    accent={accent}
                  />
                ) : (
                  <p
                    style={{
                      textAlign: "center",
                      color: "#777",
                      fontSize: "10pt",
                    }}
                  >
                    برای این درس سوالی ثبت نشده است.
                  </p>
                )}
              </div>

              {restQuestions.map((q, idx) => (
                <PrintQuestionItem
                  key={q.id ?? `${lesson.id}-${idx + 1}`}
                  question={q}
                  number={startNumber + idx + 1}
                  accent={accent}
                />
              ))}

              <div
                className="exam-lesson-end-box"
                style={{
                  breakInside: "avoid",
                  pageBreakInside: "avoid",
                  marginTop: "1mm",
                  marginBottom: "5mm",
                  padding: "2.5mm 4mm",
                  border: `1px solid ${accent}55`,
                  borderRight: `4px solid ${accent}`,
                  borderRadius: "2.5mm",
                  background: `${accent}14`,
                  color: accent,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "2mm",
                  fontSize: "9.5pt",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: "2.4mm",
                    height: "2.4mm",
                    borderRadius: "999px",
                    background: accent,
                  }}
                />
                پایان سوالات درس {lesson.title}
              </div>
            </div>
          );
        })}
      </div>
    </ExamPrintOverlay>
  );
}

const cellStyle: CSSProperties = {
  border: "1px solid #dbe4ff",
  padding: "1.8mm 2.5mm",
  textAlign: "center",
};
