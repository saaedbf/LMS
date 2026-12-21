"use client";

import ExamPrintOverlay from "./ExamPrintOverlay";
import {
  ANSWER_SHEET_FIDUCIALS,
  ANSWER_SHEET_QR,
  buildAnswerSheetLayout,
  getAnswerSheetPageCount,
} from "@/lib/examScanner/layout";
import { buildAnswerSheetToken } from "@/lib/examScanner/barcode";
import {
  buildAnswerSheetQr,
  qrMatrixToSvgPath,
} from "@/lib/examScanner/qr";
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

function toFaDigits(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export type AnswerSheetStudent = {
  enrollmentId: string;
  studentName: string;
  nationalCode: string;
  klassTitle: string;
};

export default function AnswerSheetsPrint({
  onClose,
  examId,
  examTitle,
  schoolTitle,
  startAt,
  endAt,
  questionCount,
  students,
}: {
  onClose: () => void;
  examId: string;
  examTitle: string;
  schoolTitle: string;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  questionCount: number;
  students: AnswerSheetStudent[];
}) {
  const pageCount = getAnswerSheetPageCount(questionCount);

  return (
    <ExamPrintOverlay
      title="پاسخ‌برگ‌های A4"
      hint={`${students.length} دانش‌آموز • هر دانش‌آموز ${pageCount} صفحه • هر صفحه دارای کد QR و حباب‌های ۱ تا ۴ برای هر سوال`}
      onClose={onClose}
    >
      {students.length === 0 ? (
        <div
          className="exam-print-page"
          style={{
            width: "210mm",
            minHeight: "120mm",
            padding: "20mm",
            background: "#fff",
            direction: "rtl",
            textAlign: "center",
            fontSize: "12pt",
            color: "#555",
          }}
        >
          دانش‌آموزی در کلاس‌های این آزمون ثبت‌نام نشده است.
        </div>
      ) : (
        students.flatMap((student) =>
          Array.from({ length: pageCount }, (_, pageIndex) => {
            const token = buildAnswerSheetToken({
              examId,
              enrollmentId: student.enrollmentId,
              page: pageIndex + 1,
              pageCount,
            });
            const qr = buildAnswerSheetQr(token);
            const qrPath = qrMatrixToSvgPath(qr);
            const layout = buildAnswerSheetLayout(questionCount, pageIndex);

            return (
              <div
                key={`${student.enrollmentId}-${pageIndex}`}
                className="exam-print-page"
                style={{
                  width: "210mm",
                  height: "297mm",
                  position: "relative",
                  overflow: "hidden",
                  background: "#fff",
                  color: "#111",
                  direction: "rtl",
                  marginBottom: "6mm",
                  pageBreakAfter: "always",
                }}
              >
                {/* نشانه‌های گوشه و حباب‌ها */}
                <svg
                  viewBox="0 0 210 297"
                  width="210mm"
                  height="297mm"
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "210mm",
                    height: "297mm",
                  }}
                >
                  {ANSWER_SHEET_FIDUCIALS.map((f) => (
                    <rect
                      key={f.key}
                      x={f.cx - f.size / 2}
                      y={f.cy - f.size / 2}
                      width={f.size}
                      height={f.size}
                      fill="#000"
                    />
                  ))}

                  {layout.questionLabels.map((label) => (
                    <text
                      key={`lbl-${label.questionNumber}`}
                      x={label.x}
                      y={label.y + 2.2}
                      fontSize="3.1"
                      fontWeight="700"
                      fill="#111"
                    >
                      {toFaDigits(label.questionNumber)}
                    </text>
                  ))}

                  {layout.bubbles.map((b) => (
                    <g key={`${b.questionNumber}-${b.optionIndex}`}>
                      <circle
                        cx={b.x}
                        cy={b.y}
                        r={b.r}
                        fill="#fff"
                        stroke="#111"
                        strokeWidth="0.3"
                      />
                      <text
                        x={b.x}
                        y={b.y + 0.85}
                        textAnchor="middle"
                        fontSize="2.15"
                        fill="#a1a1aa"
                        fontWeight="600"
                      >
                        {toFaDigits(b.optionIndex + 1)}
                      </text>
                    </g>
                  ))}
                </svg>

                {/* کد QR شناسایی */}
                <div
                  style={{
                    position: "absolute",
                    left: `${ANSWER_SHEET_QR.x}mm`,
                    top: `${ANSWER_SHEET_QR.y}mm`,
                    width: `${ANSWER_SHEET_QR.width}mm`,
                    height: `${ANSWER_SHEET_QR.height}mm`,
                    background: "#fff",
                    padding: `${ANSWER_SHEET_QR.padding}mm`,
                    boxSizing: "border-box",
                    overflow: "hidden",
                  }}
                >
                  <svg
                    viewBox={`0 0 ${qr.size} ${qr.size}`}
                    width="100%"
                    height="100%"
                    shapeRendering="crispEdges"
                    style={{ display: "block" }}
                    aria-label="کد QR شناسایی پاسخ‌برگ"
                  >
                    <rect
                      x="0"
                      y="0"
                      width={qr.size}
                      height={qr.size}
                      fill="#fff"
                    />
                    <path d={qrPath} fill="#000" />
                  </svg>
                </div>

                {/* اطلاعات دانش‌آموز و آزمون */}
                <div
                  style={{
                    position: "absolute",
                    left: "14mm",
                    top: "26mm",
                    width: "182mm",
                    fontSize: "8.3pt",
                    lineHeight: 1.55,
                  }}
                >
                  <div
                    style={{
                      textAlign: "center",
                      fontSize: "11pt",
                      fontWeight: 800,
                      color: "#111",
                      marginBottom: "1mm",
                      maxWidth: "112mm",
                      marginLeft: "auto",
                      marginRight: "auto",
                    }}
                  >
                    {examTitle || "آزمون"}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderBottom: "1px solid #222",
                      paddingBottom: "1mm",
                      marginBottom: "1.2mm",
                    }}
                  >
                    <strong style={{ fontSize: "9.5pt" }}>
                      {schoolTitle || "مدرسه"}
                    </strong>
                    <span style={{ fontSize: "8pt", color: "#333" }}>
                      پاسخ‌برگ آزمون
                    </span>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.35fr 1fr 1fr",
                      gap: "1mm 4mm",
                    }}
                  >
                    <span>
                      نام دانش‌آموز:{" "}
                      <strong>{student.studentName}</strong>
                    </span>
                    <span>کد ملی: {student.nationalCode}</span>
                    <span>کلاس: {student.klassTitle}</span>
                    <span>تاریخ: {formatDate(startAt)}</span>
                    <span>ساعت: {formatTime(startAt)}</span>
                    <span>
                      صفحه {toFaDigits(pageIndex + 1)} از{" "}
                      {toFaDigits(pageCount)}
                    </span>
                  </div>
                  <div
                    style={{
                      marginTop: "1.5mm",
                      paddingTop: "1mm",
                      borderTop: "1px dashed #999",
                      fontSize: "7.2pt",
                      color: "#444",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "3mm",
                    }}
                  >
                    <span>
                      راهنما: برای هر سوال، گزینه صحیح (۱ تا ۴) را با مداد
                      کاملاً پر کنید.
                    </span>
                    <span>
                      {endAt ? `پایان آزمون: ${formatTime(endAt)}` : ""}
                    </span>
                  </div>
                </div>
              </div>
            );
          }),
        )
      )}
    </ExamPrintOverlay>
  );
}
