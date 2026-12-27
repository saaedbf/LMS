"use client";

import ExamPrintOverlay from "./ExamPrintOverlay";
import {
  groupExamStudentsByRoom,
  type ExamRoomRange,
  type ExamRoomStudent,
  type ExamSeatingGradeGroup,
  type ExamSeatingStudent,
} from "@/lib/examSeating";

const STUDENTS_PER_COLUMN = 20;
const STUDENTS_PER_PAGE = STUDENTS_PER_COLUMN * 2;

const cellStyle: React.CSSProperties = {
  border: "0.6pt solid #333",
  padding: "0.5mm 0.6mm",
  verticalAlign: "middle",
  overflow: "hidden",
  wordBreak: "break-word",
};

const headCellStyle: React.CSSProperties = {
  ...cellStyle,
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

function SignatureTable({
  students,
}: {
  students: (ExamRoomStudent | undefined)[];
}) {
  return (
    <table
      style={{
        width: "100%",
        height: "100%",
        borderCollapse: "collapse",
        tableLayout: "fixed",
        fontSize: "7pt",
      }}
    >
      <colgroup>
        <col style={{ width: "8%" }} />
        <col style={{ width: "21%" }} />
        <col style={{ width: "15%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "32%" }} />
      </colgroup>
      <thead>
        <tr>
          <th style={headCellStyle}>ردیف</th>
          <th style={headCellStyle}>نام خانوادگی</th>
          <th style={headCellStyle}>نام</th>
          <th style={headCellStyle}>شماره کلاس</th>
          <th style={headCellStyle}>شماره صندلی</th>
          <th style={headCellStyle}>امضا</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: STUDENTS_PER_COLUMN }, (_, rowIndex) => {
          const student = students[rowIndex];
          return (
            <tr key={rowIndex}>
              <td style={{ ...cellStyle, textAlign: "center" }}>
                {student ? toFaDigits(student.rowNumber) : ""}
              </td>
              <td style={cellStyle}>{student?.lastName ?? ""}</td>
              <td style={cellStyle}>{student?.firstName ?? ""}</td>
              <td style={{ ...cellStyle, textAlign: "center" }}>
                {student?.klassTitle ?? ""}
              </td>
              <td style={{ ...cellStyle, textAlign: "center" }}>
                {student ? toFaDigits(student.seatNumber) : ""}
              </td>
              <td style={cellStyle} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function AttendanceSignListPrint({
  students,
  rooms,
  schoolTitle,
  academicYearTitle,
  payeTitle,
  gradeGroups,
  onClose,
}: {
  students: ExamSeatingStudent[];
  rooms: ExamRoomRange[];
  schoolTitle: string;
  academicYearTitle: string;
  payeTitle: string;
  gradeGroups?: ExamSeatingGradeGroup[];
  onClose: () => void;
}) {
  const sections =
    gradeGroups && gradeGroups.length > 0
      ? gradeGroups.map((group) => ({
          title: group.payeTitle,
          students: group.students,
        }))
      : [{ title: payeTitle, students }];

  const pages = sections.flatMap((section) => {
    const { groups, unassigned } = groupExamStudentsByRoom(
      section.students,
      rooms,
    );
    const allGroups =
      unassigned.length > 0
        ? [
            ...groups,
            {
              room: {
                id: "__unassigned__",
                name: "بدون اتاق",
                seatStart: 0,
                seatEnd: 0,
              },
              students: unassigned,
            },
          ]
        : groups;

    return allGroups.flatMap((group) =>
      chunk(group.students, STUDENTS_PER_PAGE).map((pageStudents) => ({
        gradeTitle: section.title,
        room: group.room,
        students: pageStudents,
      })),
    );
  });

  const totalStudents = sections.reduce(
    (sum, section) => sum + section.students.length,
    0,
  );

  return (
    <ExamPrintOverlay
      title="لیست حضور و غیاب و امضا"
      hint={`${toFaDigits(totalStudents)} دانش‌آموز • ${toFaDigits(pages.length)} صفحه • هر برگه A4 شامل ۲ ستون ۲۰ نفره (۴۰ دانش‌آموز)`}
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
          دانش‌آموزی برای چاپ لیست امضا یافت نشد.
        </div>
      ) : (
        pages.map((page, pageIndex) => {
          const pageStudents = page.students;
          const rightColumn = Array.from(
            { length: STUDENTS_PER_COLUMN },
            (_, i) => pageStudents[i],
          );
          const leftColumn = Array.from(
            { length: STUDENTS_PER_COLUMN },
            (_, i) => pageStudents[i + STUDENTS_PER_COLUMN],
          );

          return (
            <div
              key={`${page.gradeTitle}-${page.room.id}-${pageIndex}`}
              className="exam-print-page"
              style={{
                width: "210mm",
                height: "297mm",
                padding: "7mm 8mm",
                boxSizing: "border-box",
                background: "#fff",
                color: "#111",
                direction: "rtl",
                display: "flex",
                flexDirection: "column",
                pageBreakAfter: "always",
              }}
            >
              <div style={{ textAlign: "center", marginBottom: "1.5mm" }}>
                <div
                  style={{
                    fontSize: "12pt",
                    fontWeight: 800,
                    lineHeight: 1.45,
                  }}
                >
                  لیست حضور و غیاب امتحانات ---------------- سال تحصیلی{" "}
                  {academicYearTitle}
                </div>
                <div
                  style={{
                    marginTop: "1mm",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "3mm",
                    fontSize: "9pt",
                  }}
                >
                  <span>
                    مدرسه: <strong>{schoolTitle || "مدرسه"}</strong>
                  </span>
                  <span style={{ fontSize: "10pt" }}>
                    اتاق: <strong>{page.room.name}</strong>
                  </span>
                  <span>پایه: {page.gradeTitle}</span>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "8mm",
                  fontSize: "8.5pt",
                  marginBottom: "2mm",
                }}
              >
                <span>تاریخ آزمون: ................................</span>
                <span>نام آزمون: ................................</span>
              </div>

              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "3mm",
                }}
              >
                <SignatureTable students={rightColumn} />
                <SignatureTable students={leftColumn} />
              </div>

              <div
                style={{
                  marginTop: "1.5mm",
                  fontSize: "7pt",
                  color: "#555",
                  textAlign: "center",
                }}
              >
                اتاق {page.room.name} • صفحه {toFaDigits(pageIndex + 1)} از{" "}
                {toFaDigits(pages.length)}
              </div>
            </div>
          );
        })
      )}
    </ExamPrintOverlay>
  );
}
