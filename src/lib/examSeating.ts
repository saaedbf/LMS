export type ExamSeatOrderMode = "CLASS_SURNAME" | "SURNAME" | "RANDOM";

export type ExamSeatingStudentInput = {
  enrollmentId: string;
  nationalCode: string;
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

export type FirstCycleGradeKey = "7" | "8" | "9";

export type ExamSeatingGradeGroup = {
  payeId: number;
  payeTitle: string;
  gradeKey: FirstCycleGradeKey;
  students: ExamSeatingStudent[];
};

export type ExamClassSeatListStudent = ExamSeatingStudent & {
  rowNumber: number;
  roomName: string;
};

export type ExamClassSeatListGroup = {
  klassId: string;
  klassTitle: string;
  students: ExamClassSeatListStudent[];
};

export type AllGradesSeatPage = {
  columns: (ExamSeatingStudent | undefined)[][];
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

export function resolveExamRoomName(
  seatNumber: number,
  rooms: ExamRoomRange[],
) {
  const room = [...rooms]
    .sort(
      (a, b) =>
        a.seatStart - b.seatStart ||
        a.seatEnd - b.seatEnd ||
        faCollator.compare(a.name, b.name),
    )
    .find(
      (item) => seatNumber >= item.seatStart && seatNumber <= item.seatEnd,
    );

  return room?.name ?? "بدون اتاق";
}

export function buildExamClassSeatLists(
  students: ExamSeatingStudent[],
  rooms: ExamRoomRange[],
): ExamClassSeatListGroup[] {
  const sortedRooms = [...rooms].sort(
    (a, b) =>
      a.seatStart - b.seatStart ||
      a.seatEnd - b.seatEnd ||
      faCollator.compare(a.name, b.name),
  );
  const groupMap = new Map<string, ExamClassSeatListGroup>();

  for (const student of students) {
    const group = groupMap.get(student.klassId) ?? {
      klassId: student.klassId,
      klassTitle: student.klassTitle,
      students: [],
    };
    const room = sortedRooms.find(
      (item) =>
        student.seatNumber >= item.seatStart &&
        student.seatNumber <= item.seatEnd,
    );

    group.students.push({
      ...student,
      rowNumber: 0,
      roomName: room?.name ?? "بدون اتاق",
    });
    groupMap.set(student.klassId, group);
  }

  return Array.from(groupMap.values())
    .map((group) => ({
      ...group,
      students: [...group.students]
        .sort(compareExamStudentsBySurname)
        .map((student, index) => ({
          ...student,
          rowNumber: index + 1,
        })),
    }))
    .sort(
      (a, b) =>
        faCollator.compare(
          normalizeText(a.klassTitle),
          normalizeText(b.klassTitle),
        ) || a.klassId.localeCompare(b.klassId),
    );
}

export function buildAllGradesSeatPages(
  gradeGroups: ExamSeatingGradeGroup[],
  rowsPerColumn = 10,
  columnsPerPage = 3,
): AllGradesSeatPage[] {
  const orderedGroups = [...gradeGroups]
    .filter((group) => group.students.length > 0)
    .sort((a, b) => Number(a.gradeKey) - Number(b.gradeKey))
    .map((group) => ({ students: [...group.students] }));

  const pages: AllGradesSeatPage[] = [];

  while (orderedGroups.some((group) => group.students.length > 0)) {
    const activeGroups = orderedGroups.filter(
      (group) => group.students.length > 0,
    );
    const columns: (ExamSeatingStudent | undefined)[][] = Array.from(
      { length: columnsPerPage },
      () => [],
    );

    if (activeGroups.length >= columnsPerPage) {
      activeGroups
        .slice(0, columnsPerPage)
        .forEach((group, columnIndex) => {
          columns[columnIndex] = group.students.splice(0, rowsPerColumn);
        });
    } else if (activeGroups.length === 2) {
      activeGroups.forEach((group, columnIndex) => {
        columns[columnIndex] = group.students.splice(0, rowsPerColumn);
      });
    } else if (activeGroups.length === 1) {
      for (let columnIndex = 0; columnIndex < columnsPerPage; columnIndex++) {
        columns[columnIndex] = activeGroups[0].students.splice(
          0,
          rowsPerColumn,
        );
      }
    }

    for (let columnIndex = 0; columnIndex < columnsPerPage; columnIndex++) {
      while (columns[columnIndex].length < rowsPerColumn) {
        columns[columnIndex].push(undefined);
      }
    }

    pages.push({ columns });
  }

  return pages;
}
