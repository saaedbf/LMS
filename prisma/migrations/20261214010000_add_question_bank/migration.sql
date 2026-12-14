-- CreateEnum
CREATE TYPE "QuestionDifficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- AlterTable
ALTER TABLE "online_exam_question" ADD COLUMN "imageData" TEXT;

-- CreateTable
CREATE TABLE "question_bank_item" (
    "id" TEXT NOT NULL,
    "darsPayeReshtehId" TEXT NOT NULL,
    "payeId" INTEGER NOT NULL,
    "chapter" TEXT,
    "subtitle" TEXT,
    "type" "OnlineQuestionType" NOT NULL DEFAULT 'MULTIPLE_CHOICE',
    "text" TEXT NOT NULL,
    "options" JSONB,
    "correctOption" INTEGER,
    "difficulty" "QuestionDifficulty" NOT NULL DEFAULT 'MEDIUM',
    "imageData" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "sourceRef" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdByUsername" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_bank_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "question_bank_item_darsPayeReshtehId_idx" ON "question_bank_item"("darsPayeReshtehId");

-- CreateIndex
CREATE INDEX "question_bank_item_payeId_idx" ON "question_bank_item"("payeId");

-- CreateIndex
CREATE INDEX "question_bank_item_darsPayeReshtehId_difficulty_idx" ON "question_bank_item"("darsPayeReshtehId", "difficulty");

-- CreateIndex
CREATE UNIQUE INDEX "question_bank_item_source_sourceRef_key" ON "question_bank_item"("source", "sourceRef");

-- AddForeignKey
ALTER TABLE "question_bank_item" ADD CONSTRAINT "question_bank_item_darsPayeReshtehId_fkey" FOREIGN KEY ("darsPayeReshtehId") REFERENCES "dars_paye_reshteh"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_bank_item" ADD CONSTRAINT "question_bank_item_payeId_fkey" FOREIGN KEY ("payeId") REFERENCES "Paye"("id") ON DELETE CASCADE ON UPDATE CASCADE;
