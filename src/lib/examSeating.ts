export type ExamSeatOrderMode = "CLASS_SURNAME" | "SURNAME" | "RANDOM";

export type ExamSeatingStudentInput = {
  enrollmentId: string;
  firstName: string;
  lastName: string;
  klassId: string;
  klassTitle: string;
};

export type ExamSeatingStudent = ExamSeatingStudentInput & {
  seatNumber: number;
};

const faCollator = new Intl.Collator("fa", {
  sensitivity: "base",
  numeric: true,
});

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim();
}

export function compareExamStudentsBySurname(
  a: ExamSeatingStudentInput,
  b: ExamSeatingStudentInput,
) {
  return (
    faCollator.compare(normalizeText(a.lastName), normalizeText(b.lastName)) ||
    faCollator.compare(normalizeText(a.firstName), normalizeText(b.firstName)) ||
    faCollator.compare(normalizeText(a.klassTitle), normalizeText(b.klassTitle)) ||
    a.enrollmentId.localeCompare(b.enrollmentId)
  );
}

export function orderExamSeatingStudents(
  rows: ExamSeatingStudentInput[],
  orderMode: ExamSeatOrderMode,
  random: () => number = Math.random,
): ExamSeatingStudent[] {
  const items = [...rows];

  if (orderMode === "RANDOM") {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
  } else if (orderMode === "CLASS_SURNAME") {
    items.sort(
      (a, b) =>
        faCollator.compare(
          normalizeText(a.klassTitle),
          normalizeText(b.klassTitle),
        ) || compareExamStudentsBySurname(a, b),
    );
  } else {
    items.sort(compareExamStudentsBySurname);
  }

  return items.map((item, index) => ({
    ...item,
    seatNumber: index + 1,
  }));
}
