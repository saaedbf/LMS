-- AlterTable
ALTER TABLE "online_exam_question"
  ADD COLUMN "textHtml" TEXT,
  ADD COLUMN "optionsHtml" JSONB;

-- AlterTable
ALTER TABLE "question_bank_item"
  ADD COLUMN "textHtml" TEXT,
  ADD COLUMN "optionsHtml" JSONB;
