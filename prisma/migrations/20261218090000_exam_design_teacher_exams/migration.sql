-- AlterTable
ALTER TABLE "grade_period" ADD COLUMN "isTeacherExamPeriod" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "online_exam" ADD COLUMN "designerTeacherId" TEXT,
ADD COLUMN "createdByTeacherId" TEXT;

-- CreateTable
CREATE TABLE "exam_design_assignment" (
    "id" TEXT NOT NULL,
    "gradePeriodId" TEXT NOT NULL,
    "darsPayeReshtehId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "lastEditedByUsername" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_design_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_design_assignment_gradePeriodId_darsPayeReshtehId_key" ON "exam_design_assignment"("gradePeriodId", "darsPayeReshtehId");

-- CreateIndex
CREATE INDEX "exam_design_assignment_teacherId_idx" ON "exam_design_assignment"("teacherId");

-- AddForeignKey
ALTER TABLE "exam_design_assignment" ADD CONSTRAINT "exam_design_assignment_gradePeriodId_fkey" FOREIGN KEY ("gradePeriodId") REFERENCES "grade_period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_design_assignment" ADD CONSTRAINT "exam_design_assignment_darsPayeReshtehId_fkey" FOREIGN KEY ("darsPayeReshtehId") REFERENCES "dars_paye_reshteh"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_design_assignment" ADD CONSTRAINT "exam_design_assignment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_designerTeacherId_fkey" FOREIGN KEY ("designerTeacherId") REFERENCES "teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_createdByTeacherId_fkey" FOREIGN KEY ("createdByTeacherId") REFERENCES "teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;
