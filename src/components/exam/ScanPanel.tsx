import Link from "next/link";
import { ArrowRight, ScanLine } from "lucide-react";
import AnswerSheetScanner, {
  type ScanQuestionItem,
  type ScanStudentItem,
} from "@/components/exam/AnswerSheetScanner";

type ScanData = {
  exam: {
    id: string;
    mode: "COLLECTIVE" | "SEPARATE";
    schoolTitle: string;
    periodTitle: string;
    payeTitle: string;
    reshtehTitle: string;
    klassTitle: string;
    lessonTitle: string;
  };
  questions: ScanQuestionItem[];
  students: ScanStudentItem[];
};

export default function ScanPanel({
  data,
  backHref,
}: {
  data: ScanData;
  backHref: string;
}) {
  const { exam } = data;
  const examTitle =
    exam.mode === "COLLECTIVE"
      ? `${exam.payeTitle}${exam.reshtehTitle ? ` - ${exam.reshtehTitle}` : ""}`
      : `${exam.klassTitle}${exam.lessonTitle ? ` - ${exam.lessonTitle}` : ""}`;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowRight size={16} />
          بازگشت به چاپ برگه‌ها
        </Link>
      </div>

      <div className="rounded-xl bg-gradient-to-l from-emerald-600 to-teal-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <ScanLine size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">اسکن و تصحیح خودکار پاسخ‌برگ‌ها</h1>
            <p className="mt-1 text-sm text-emerald-100">
              {exam.schoolTitle} • {exam.periodTitle} • {examTitle}
            </p>
          </div>
        </div>
      </div>

      <AnswerSheetScanner
        examId={exam.id}
        examTitle={examTitle}
        questions={data.questions}
        students={data.students}
      />
    </div>
  );
}
