-- پاسخ تشریحی/توضیح پاسخ برای سوالات آزمون آنلاین و بانک سوال
ALTER TABLE "online_exam_question" ADD COLUMN "answerText" TEXT;
ALTER TABLE "question_bank_item" ADD COLUMN "answerText" TEXT;
