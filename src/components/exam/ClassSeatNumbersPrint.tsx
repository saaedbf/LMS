"use client";

import ExamPrintOverlay from "./ExamPrintOverlay";
import {
  buildExamClassSeatLists,
  type ExamClassSeatListStudent,
  type ExamRoomRange,
  type ExamSeatingStudent,
} from "@/lib/examSeating";

const STUDENTS_PER_PAGE = 40;
const BTITR_FONT_FAMILY =
  "'B Titr', Btitr, 'Btitr', 'B-Titr', 'Iransans', sans-serif";

const cellStyle: React.CSSProperties = {
  border: "0.6pt solid #333",
  padding: "0.45mm 0.8mm",
  verticalAlign: "middle",
  overflow: "hidden",
  wordBreak: "break-word",
  lineHeight: 1.35,
};

const headCellStyle: React.CSSProperties = {
  ...cellStyle,
  fontSize: "9.5pt",
  fontWeight: 800,
  background: "#f1f5f9",
  textAlign: "center",
};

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

function ClassSeatTable({
  students,
}: {
  students: ExamClassSeatListStudent[];
}) {
  return (
    <table
      style={{
        width: "100%",
        borderCollapse: "collapse",
        tableLayout: "fixed",
        fontSize: "9.5pt",
        fontFamily: BTITR_FONT_FAMILY,
      }}
    >
      <colgroup>
        <col style={{ width: "7%" }} />
        <col style={{ width: "25%" }} />
        <col style={{ width: "19%" }} />
        <col style={{ width: "13%" }} />
        <col style={{ width: "36%" }} />
      </colgroup>
      <thead>
        <tr>
          <th style={headCellStyle}>ردیف</th>
          <th style={headCellStyle}>نام خانوادگی</th>
          <th style={headCellStyle}>نام</th>
          <th style={headCellStyle}>شماره صندلی</th>
          <th style={headCellStyle}>محل استقرار</th>
        </tr>
      </thead>
      <tbody>
        {students.map((student) => (
          <tr key={student.enrollmentId}>
            <td style={{ ...cellStyle, textAlign: "center" }}>
              {toFaDigits(student.rowNumber)}
            </td>
            <td style={cellStyle}>{student.lastName}</td>
            <td style={cellStyle}>{student.firstName}</td>
            <td style={{ ...cellStyle, textAlign: "center" }}>
              {toFaDigits(student.seatNumber)}
            </td>
            <td style={{ ...cellStyle, textAlign: "center" }}>
              {student.roomName}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ClassSeatNumbersPrint({
  students,
  rooms,
  schoolTitle,
  academicYearTitle,
  payeTitle,
  onClose,
}: {
  students: ExamSeatingStudent[];
  rooms: ExamRoomRange[];
  schoolTitle: string;
  academicYearTitle: string;
  payeTitle: string;
  onClose: () => void;
}) {
  const classGroups = buildExamClassSeatLists(students, rooms);
  const pages = classGroups.flatMap((group) => {
    const pageChunks = chunk(group.students, STUDENTS_PER_PAGE);
    return pageChunks.map((pageStudents, index) => ({
      klassId: group.klassId,
      klassTitle: group.klassTitle,
      students: pageStudents,
      pageInClass: index + 1,
      totalPagesInClass: pageChunks.length,
    }));
  });

  return (
    <ExamPrintOverlay
      title="لیست شماره صندلی به تفکیک کلاس"
      hint={`${toFaDigits(students.length)} دانش‌آموز • ${toFaDigits(classGroups.length)} کلاس • ${toFaDigits(pages.length)} صفحه • هر کلاس در برگه جداگانه`}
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
            fontFamily: BTITR_FONT_FAMILY,
            color: "#555",
          }}
        >
          دانش‌آموزی برای چاپ لیست شماره صندلی یافت نشد.
        </div>
      ) : (
        pages.map((page, pageIndex) => (
          <div
            key={`${page.klassId}-${page.pageInClass}-${pageIndex}`}
            className="exam-print-page"
            style={{
              width: "210mm",
              height: "297mm",
              padding: "8mm",
              boxSizing: "border-box",
              background: "#fff",
              color: "#111",
              direction: "rtl",
              fontFamily: BTITR_FONT_FAMILY,
              display: "flex",
              flexDirection: "column",
              pageBreakAfter: "always",
            }}
          >
            <div style={{ textAlign: "center", marginBottom: "2mm" }}>
              <div
                style={{
                  fontSize: "16pt",
                  fontWeight: 800,
                  lineHeight: 1.5,
                }}
              >
                لیست شماره صندلی - کلاس {page.klassTitle}
              </div>
              <div
                style={{
                  marginTop: "1mm",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "3mm",
                  fontSize: "10pt",
                  color: "#333",
                }}
              >
                <span>
                  مدرسه: <strong>{schoolTitle || "مدرسه"}</strong>
                </span>
                <span>سال تحصیلی: {academicYearTitle}</span>
                {payeTitle && <span>پایه: {payeTitle}</span>}
              </div>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
              <ClassSeatTable students={page.students} />
            </div>

            <div
              style={{
                marginTop: "1.5mm",
                fontSize: "8pt",
                color: "#555",
                textAlign: "center",
              }}
            >
              کلاس {page.klassTitle} • صفحه {toFaDigits(page.pageInClass)} از{" "}
              {toFaDigits(page.totalPagesInClass)}
            </div>
          </div>
        ))
      )}
    </ExamPrintOverlay>
  );
}
