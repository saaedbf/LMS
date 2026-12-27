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
const BTITR_FONT_FAMILY =
  "'B Titr', Btitr, 'Btitr', 'B-Titr', 'Iransans', sans-serif";

const cellStyle: React.CSSProperties = {
  border: "0.7pt solid #222",
  padding: "0.9mm 0.8mm",
  verticalAlign: "middle",
  overflow: "hidden",
  wordBreak: "break-word",
  lineHeight: 1.3,
};

const headCellStyle: React.CSSProperties = {
  ...cellStyle,
  fontWeight: 800,
  background: "#eef2f7",
  textAlign: "center",
  lineHeight: 1.25,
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
  compact = false,
}: {
  students: ExamRoomStudent[];
  compact?: boolean;
}) {
  return (
    <table
      style={{
        width: "100%",
        borderCollapse: "collapse",
        tableLayout: "fixed",
        fontSize: compact ? "9.2pt" : "10.5pt",
        fontFamily: BTITR_FONT_FAMILY,
      }}
    >
      <colgroup>
        <col style={{ width: "8%" }} />
        <col style={{ width: "24%" }} />
        <col style={{ width: "17%" }} />
        <col style={{ width: "11%" }} />
        <col style={{ width: "11%" }} />
        <col style={{ width: "29%" }} />
      </colgroup>
      <thead>
        <tr>
          <th style={{ ...headCellStyle, fontSize: compact ? "8.6pt" : "9.8pt" }}>
            ردیف
          </th>
          <th style={{ ...headCellStyle, fontSize: compact ? "8.6pt" : "9.8pt" }}>
            نام خانوادگی
          </th>
          <th style={{ ...headCellStyle, fontSize: compact ? "8.6pt" : "9.8pt" }}>
            نام
          </th>
          <th style={{ ...headCellStyle, fontSize: compact ? "8.6pt" : "9.8pt" }}>
            شماره کلاس
          </th>
          <th style={{ ...headCellStyle, fontSize: compact ? "8.6pt" : "9.8pt" }}>
            شماره صندلی
          </th>
          <th style={{ ...headCellStyle, fontSize: compact ? "8.6pt" : "9.8pt" }}>
            امضا
          </th>
        </tr>
      </thead>
      <tbody>
        {students.map((student) => (
          <tr key={student.enrollmentId}>
            <td
              style={{
                ...cellStyle,
                padding: compact ? "0.55mm 0.6mm" : "0.9mm 0.8mm",
                textAlign: "center",
              }}
            >
              {toFaDigits(student.rowNumber)}
            </td>
            <td
              style={{
                ...cellStyle,
                padding: compact ? "0.55mm 0.6mm" : "0.9mm 0.8mm",
              }}
            >
              {student.lastName}
            </td>
            <td
              style={{
                ...cellStyle,
                padding: compact ? "0.55mm 0.6mm" : "0.9mm 0.8mm",
              }}
            >
              {student.firstName}
            </td>
            <td
              style={{
                ...cellStyle,
                padding: compact ? "0.55mm 0.6mm" : "0.9mm 0.8mm",
                textAlign: "center",
              }}
            >
              {student.klassTitle}
            </td>
            <td
              style={{
                ...cellStyle,
                padding: compact ? "0.55mm 0.6mm" : "0.9mm 0.8mm",
                textAlign: "center",
              }}
            >
              {toFaDigits(student.seatNumber)}
            </td>
            <td
              style={{
                ...cellStyle,
                padding: compact ? "0.55mm 0.6mm" : "0.9mm 0.8mm",
              }}
            />
          </tr>
        ))}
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
      hint={`${toFaDigits(totalStudents)} دانش‌آموز • ${toFaDigits(pages.length)} صفحه • هر اتاق در برگه جداگانه (حداکثر ۲ ستون ۲۰ نفره)`}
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
            fontSize: "13pt",
            fontFamily: BTITR_FONT_FAMILY,
            color: "#555",
          }}
        >
          دانش‌آموزی برای چاپ لیست امضا یافت نشد.
        </div>
      ) : (
        pages.map((page, pageIndex) => {
          const pageStudents = page.students;
          const hasSecondColumn = pageStudents.length > STUDENTS_PER_COLUMN;
          const columnSize = hasSecondColumn
            ? Math.ceil(pageStudents.length / 2)
            : pageStudents.length;
          const rightColumn = pageStudents.slice(0, columnSize);
          const leftColumn = hasSecondColumn
            ? pageStudents.slice(columnSize)
            : [];

          return (
            <div
              key={`${page.gradeTitle}-${page.room.id}-${pageIndex}`}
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
                    fontSize: "15pt",
                    fontWeight: 800,
                    lineHeight: 1.5,
                  }}
                >
                  لیست حضور و غیاب امتحانات - سال تحصیلی {academicYearTitle}
                </div>
                <div
                  style={{
                    marginTop: "1mm",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "3mm",
                    fontSize: "11pt",
                  }}
                >
                  <span>
                    مدرسه: <strong>{schoolTitle || "مدرسه"}</strong>
                  </span>
                  <span style={{ fontSize: "12pt" }}>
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
                  fontSize: "10pt",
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
                  display: hasSecondColumn ? "grid" : "block",
                  gridTemplateColumns: hasSecondColumn ? "1fr 1fr" : undefined,
                  gap: "4mm",
                }}
              >
                <SignatureTable
                  students={rightColumn}
                  compact={hasSecondColumn}
                />
                {hasSecondColumn && (
                  <SignatureTable students={leftColumn} compact />
                )}
              </div>

              <div
                style={{
                  marginTop: "1.5mm",
                  fontSize: "8pt",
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
