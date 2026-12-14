-- CreateEnum
CREATE TYPE "OnlineExamMode" AS ENUM ('COLLECTIVE', 'SEPARATE');

-- CreateEnum
CREATE TYPE "OnlineQuestionType" AS ENUM ('MULTIPLE_CHOICE', 'FILL_BLANK', 'DESCRIPTIVE', 'PHOTO');

-- AlterTable
ALTER TABLE "grade_period" ADD COLUMN "hasOnlineExam" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "onlineExamMode" "OnlineExamMode" NOT NULL DEFAULT 'SEPARATE';

-- CreateTable
CREATE TABLE "online_exam" (
    "id" TEXT NOT NULL,
    "gradePeriodId" TEXT NOT NULL,
    "mode" "OnlineExamMode" NOT NULL,
    "payeId" INTEGER,
    "reshtehTahsiliId" INTEGER,
    "klassId" TEXT,
    "darsPayeReshtehId" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastEditedByUsername" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "online_exam_question" (
    "id" TEXT NOT NULL,
    "onlineExamId" TEXT NOT NULL,
    "darsPayeReshtehId" TEXT NOT NULL,
    "type" "OnlineQuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "options" JSONB,
    "correctOption" INTEGER,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_exam_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "online_exam_attempt" (
    "id" TEXT NOT NULL,
    "onlineExamId" TEXT NOT NULL,
    "studentEnrollmentId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "currentQuestionIndex" INTEGER NOT NULL DEFAULT 0,
    "totalScore" DOUBLE PRECISION,
    "lastEditedByUsername" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_exam_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "online_exam_answer" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "selectedOption" INTEGER,
    "textAnswer" TEXT,
    "imageData" TEXT,
    "isCorrect" BOOLEAN,
    "score" DOUBLE PRECISION,
    "isGraded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "online_exam_answer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "online_exam_gradePeriodId_idx" ON "online_exam"("gradePeriodId");

-- CreateIndex
CREATE INDEX "online_exam_payeId_reshtehTahsiliId_idx" ON "online_exam"("payeId", "reshtehTahsiliId");

-- CreateIndex
CREATE INDEX "online_exam_klassId_idx" ON "online_exam"("klassId");

-- CreateIndex
CREATE INDEX "online_exam_darsPayeReshtehId_idx" ON "online_exam"("darsPayeReshtehId");

-- CreateIndex
CREATE INDEX "online_exam_question_onlineExamId_idx" ON "online_exam_question"("onlineExamId");

-- CreateIndex
CREATE INDEX "online_exam_question_darsPayeReshtehId_idx" ON "online_exam_question"("darsPayeReshtehId");

-- CreateIndex
CREATE INDEX "online_exam_attempt_studentEnrollmentId_idx" ON "online_exam_attempt"("studentEnrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "online_exam_attempt_onlineExamId_studentEnrollmentId_key" ON "online_exam_attempt"("onlineExamId", "studentEnrollmentId");

-- CreateIndex
CREATE INDEX "online_exam_answer_attemptId_idx" ON "online_exam_answer"("attemptId");

-- CreateIndex
CREATE INDEX "online_exam_answer_questionId_idx" ON "online_exam_answer"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "online_exam_answer_attemptId_questionId_key" ON "online_exam_answer"("attemptId", "questionId");

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_gradePeriodId_fkey" FOREIGN KEY ("gradePeriodId") REFERENCES "grade_period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_payeId_fkey" FOREIGN KEY ("payeId") REFERENCES "Paye"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_reshtehTahsiliId_fkey" FOREIGN KEY ("reshtehTahsiliId") REFERENCES "ReshtehTahsili"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_klassId_fkey" FOREIGN KEY ("klassId") REFERENCES "klass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam" ADD CONSTRAINT "online_exam_darsPayeReshtehId_fkey" FOREIGN KEY ("darsPayeReshtehId") REFERENCES "dars_paye_reshteh"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_question" ADD CONSTRAINT "online_exam_question_onlineExamId_fkey" FOREIGN KEY ("onlineExamId") REFERENCES "online_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_question" ADD CONSTRAINT "online_exam_question_darsPayeReshtehId_fkey" FOREIGN KEY ("darsPayeReshtehId") REFERENCES "dars_paye_reshteh"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_attempt" ADD CONSTRAINT "online_exam_attempt_onlineExamId_fkey" FOREIGN KEY ("onlineExamId") REFERENCES "online_exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_attempt" ADD CONSTRAINT "online_exam_attempt_studentEnrollmentId_fkey" FOREIGN KEY ("studentEnrollmentId") REFERENCES "student_enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_answer" ADD CONSTRAINT "online_exam_answer_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "online_exam_attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "online_exam_answer" ADD CONSTRAINT "online_exam_answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "online_exam_question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
