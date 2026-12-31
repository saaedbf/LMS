-- AlterEnum
ALTER TYPE "DebtType" ADD VALUE 'EXAM';

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('EXTRA_PROGRAM', 'PARTICIPATION', 'EXAM', 'OTHER');

-- AlterTable
ALTER TABLE "financial_transaction" ADD COLUMN "paymentPurpose" "PaymentPurpose";
