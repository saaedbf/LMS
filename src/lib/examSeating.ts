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

export type ExamRoomRange = {
  id: string;
  name: string;
  seatStart: number;
  seatEnd: number;
};

export type ExamRoomStudent = ExamSeatingStudent & {
  rowNumber: number;
};

export type ExamRoomGroup = {
  room: ExamRoomRange;
  students: ExamRoomStudent[];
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

export function groupExamStudentsByRoom(
  students: ExamSeatingStudent[],
  rooms: ExamRoomRange[],
): { groups: ExamRoomGroup[]; unassigned: ExamRoomStudent[] } {
  const sortedRooms = [...rooms].sort(
    (a, b) =>
      a.seatStart - b.seatStart ||
      a.seatEnd - b.seatEnd ||
      faCollator.compare(a.name, b.name),
  );
  const sortedStudents = [...students].sort(
    (a, b) => a.seatNumber - b.seatNumber,
  );

  const groupMap = new Map<string, ExamRoomGroup>();
  const groups: ExamRoomGroup[] = sortedRooms.map((room) => {
    const group: ExamRoomGroup = { room, students: [] };
    groupMap.set(room.id, group);
    return group;
  });
  const unassigned: ExamRoomStudent[] = [];

  for (const student of sortedStudents) {
    const room = sortedRooms.find(
      (item) =>
        student.seatNumber >= item.seatStart &&
        student.seatNumber <= item.seatEnd,
    );

    if (!room) {
      unassigned.push({
        ...student,
        rowNumber: unassigned.length + 1,
      });
      continue;
    }

    const group = groupMap.get(room.id)!;
    group.students.push({
      ...student,
      rowNumber: group.students.length + 1,
    });
  }

  return { groups, unassigned };
}
