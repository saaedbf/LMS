"use client";

import ExamPrintOverlay from "./ExamPrintOverlay";
import type { ExamSeatingStudent } from "@/lib/examSeating";

const SEATS_PER_PAGE = 18;

function toFaDigits(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

function chunk<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

export default function SeatNumbersPrint({
  students,
  payeTitle,
  onClose,
}: {
  students: ExamSeatingStudent[];
  payeTitle: string;
  onClose: () => void;
}) {
  const pages = chunk(students, SEATS_PER_PAGE);

  return (
    <ExamPrintOverlay
      title="چاپ شماره صندلی"
      hint={`${toFaDigits(students.length)} دانش‌آموز • هر برگه A4 شامل ۱۸ کارت (۳ ستون × ۶ ردیف)`}
      onClose={onClose}
    >
      {pages.length === 0 ? (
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
          دانش‌آموزی برای چاپ شماره صندلی یافت نشد.
        </div>
      ) : (
        pages.map((pageStudents, pageIndex) => (
          <div
            key={pageIndex}
            className="exam-print-page"
            style={{
              width: "210mm",
              height: "297mm",
              padding: "8mm",
              boxSizing: "border-box",
              background: "#fff",
              color: "#111",
              direction: "rtl",
              display: "flex",
              flexDirection: "column",
              pageBreakAfter: "always",
            }}
          >
            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gridTemplateRows: "repeat(6, minmax(0, 1fr))",
                gap: "3.5mm",
              }}
            >
              {Array.from({ length: SEATS_PER_PAGE }, (_, cellIndex) => {
                const student = pageStudents[cellIndex];
                if (!student) {
                  return <div key={cellIndex} />;
                }

                return (
                  <div
                    key={student.enrollmentId}
                    style={{
                      border: "1.5px solid #111",
                      borderRadius: "3mm",
                      padding: "2mm 2.5mm",
                      boxSizing: "border-box",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "space-between",
                      textAlign: "center",
                      overflow: "hidden",
                      minHeight: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        borderBottom: "1px dashed #9a9a9a",
                        paddingBottom: "1mm",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "14pt",
                          fontWeight: 800,
                          lineHeight: 1.3,
                          wordBreak: "break-word",
                          paddingBottom: "2mm",
                        }}
                      >
                        {student.lastName}
                      </div>
                      <div
                        style={{
                          fontSize: "10pt",
                          lineHeight: 1.3,
                          wordBreak: "break-word",
                        }}
                      >
                        {student.firstName}
                      </div>
                    </div>

                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 15,
                        lineHeight: 1,
                      }}
                    >
                      <div
                        style={{
                          fontSize: "8pt",
                          fontWeight: 600,
                          color: "#444",
                          marginBottom: "1mm",
                        }}
                      >
                        شماره صندلی
                      </div>
                      <div
                        style={{
                          fontSize: "28pt",
                          fontWeight: 800,
                          lineHeight: 1,
                        }}
                      >
                        {toFaDigits(student.seatNumber)}
                      </div>
                    </div>

                    <div
                      style={{
                        width: "100%",
                        borderTop: "1px solid #d4d4d8",
                        paddingTop: "1mm",
                        fontSize: "7pt",
                        color: "#333",
                        lineHeight: 1.3,
                      }}
                    >
                      <div>شماره کلاس</div>
                      <div
                        style={{
                          fontSize: "9.5pt",
                          fontWeight: 700,
                          color: "#111",
                          wordBreak: "break-word",
                        }}
                      >
                        {student.klassTitle}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div
              style={{
                marginTop: "1.5mm",
                fontSize: "7pt",
                color: "#555",
                textAlign: "center",
              }}
            >
              {payeTitle ? `پایه: ${payeTitle} • ` : ""}
              صفحه {toFaDigits(pageIndex + 1)} از {toFaDigits(pages.length)}
            </div>
          </div>
        ))
      )}
    </ExamPrintOverlay>
  );
}
