import Link from "next/link";
import { notFound } from "next/navigation";
import { getExamPaperData } from "@/actions/onlineExamActions";
import PrintCenter from "@/components/exam/PrintCenter";

type Props = {
  params: Promise<{ schoolId: string; examId: string }>;
};

export default async function TeacherExamPrintPage({ params }: Props) {
  const { schoolId: schoolIdStr, examId } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  const res = await getExamPaperData(examId);

  if (res.status === "error") {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {res.error}
        </div>
        <Link
          href={`/teacher/${schoolId}/exams`}
          className="inline-flex rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          بازگشت
        </Link>
      </div>
    );
  }

  return (
    <PrintCenter
      data={res.data as any}
      scanHref={`/teacher/${schoolId}/exams/${examId}/scan`}
    />
  );
}
