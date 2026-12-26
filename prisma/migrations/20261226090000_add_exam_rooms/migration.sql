-- CreateTable
CREATE TABLE "exam_room" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "seatStart" INTEGER NOT NULL,
    "seatEnd" INTEGER NOT NULL,
    "schoolId" INTEGER NOT NULL,
    "academicYearId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_room_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_room_schoolId_academicYearId_name_key" ON "exam_room"("schoolId", "academicYearId", "name");

-- CreateIndex
CREATE INDEX "exam_room_schoolId_academicYearId_idx" ON "exam_room"("schoolId", "academicYearId");

-- AddForeignKey
ALTER TABLE "exam_room" ADD CONSTRAINT "exam_room_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_room" ADD CONSTRAINT "exam_room_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "academic_year"("id") ON DELETE CASCADE ON UPDATE CASCADE;
