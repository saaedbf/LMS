"use client";

import ExamPrintOverlay from "./ExamPrintOverlay";
import {
  buildAllGradesSeatPages,
  type ExamSeatingGradeGroup,
  type ExamSeatingStudent,
} from "@/lib/examSeating";

const SEATS_PER_PAGE = 30;
const SEAT_COLUMNS = 3;
const SEAT_ROWS = 10;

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
  allGrades,
  onClose,
}: {
  students: ExamSeatingStudent[];
  payeTitle: string;
  allGrades?: ExamSeatingGradeGroup[];
  onClose: () => void;
}) {
  const isAllGrades = Boolean(allGrades && allGrades.length > 0);
  const renderPages = isAllGrades
    ? buildAllGradesSeatPages(
        allGrades!,
        SEAT_ROWS,
        SEAT_COLUMNS,
      ).map((page) => ({
        slots: page.columns.flat(),
        columnFlow: true,
      }))
    : chunk(students, SEATS_PER_PAGE).map((pageStudents) => ({
        slots: Array.from(
          { length: SEATS_PER_PAGE },
          (_, index) => pageStudents[index],
        ),
        columnFlow: false,
      }));

  const totalStudents = isAllGrades
    ? allGrades!.reduce((sum, group) => sum + group.students.length, 0)
    : students.length;

  return (
    <ExamPrintOverlay
      title="چاپ شماره صندلی"
      hint={`${toFaDigits(totalStudents)} دانش‌آموز • هر برگه A4 شامل ${toFaDigits(SEATS_PER_PAGE)} کارت (۳ ستون × ۱۰ ردیف)`}
      onClose={onClose}
    >
      {renderPages.length === 0 ? (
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
        renderPages.map((page, pageIndex) => (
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
                gridTemplateRows: "repeat(10, minmax(0, 1fr))",
                gridAutoFlow: page.columnFlow ? "column" : "row",
                gap: "3.5mm",
              }}
            >
              {page.slots.map((student, cellIndex) => {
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
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      textAlign: "center",
                      overflow: "hidden",
                      gap: 5,
                      minHeight: 0,
                    }}
                  >
                    <div
                      style={{
                        flex: 2,
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 15,
                        lineHeight: 1,
                        height: "100%",
                        width: "100%",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          width: "100%",
                          height: "100%",
                          paddingBottom: "1mm",
                          alignItems: "center",
                          //   alignContent: "space-between",
                          justifyContent: "space-between",
                          //  justifyItems: "stretch",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "14pt",
                            fontWeight: 800,
                            fontFamily:
                              "'B Titr', Btitr, 'Btitr', 'B-Titr', 'Iransans', sans-serif",
                            lineHeight: 1.3,
                            wordBreak: "break-word",
                            paddingBottom: "2mm",
                          }}
                        >
                          {student.lastName} {student.firstName}
                        </div>

                        <div
                          style={{
                            width: "100%",
                            borderTop: "1px dashed #d4d4d8",
                            paddingTop: "1mm",
                            fontSize: "7pt",
                            color: "#333",
                            lineHeight: 1.3,
                          }}
                        >
                          {/* <div>شماره کلاس</div> */}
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
                    </div>

                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 15,
                        lineHeight: 1,
                        padding: "4mm",
                        border: "1px dashed #d4d4d8",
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
                          fontSize: "35pt",
                          fontWeight: 800,
                          lineHeight: 1,
                        }}
                      >
                        {toFaDigits(student.seatNumber)}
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
              صفحه {toFaDigits(pageIndex + 1)} از {toFaDigits(renderPages.length)}
            </div>
          </div>
        ))
      )}
    </ExamPrintOverlay>
  );
}
