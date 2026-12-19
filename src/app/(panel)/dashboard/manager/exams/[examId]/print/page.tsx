import Link from "next/link";
import { getExamPaperData } from "@/actions/onlineExamActions";
import PrintCenter from "@/components/exam/PrintCenter";

type Props = {
  params: Promise<{ examId: string }>;
};

export default async function ManagerExamPrintPage({ params }: Props) {
  const { examId } = await params;
  const res = await getExamPaperData(examId);

  if (res.status === "error") {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {res.error}
        </div>
        <Link
          href="/dashboard/manager/grade-periods"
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
      scanHref={`/dashboard/manager/exams/${examId}/scan`}
    />
  );
}
