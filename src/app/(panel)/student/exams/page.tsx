import { ClipboardList } from "lucide-react";
import { getStudentOnlineExams } from "@/actions/onlineExamActions";
import StudentExamsList, { type StudentExamItem } from "./StudentExamsList";

export default async function StudentExamsPage() {
  const res = await getStudentOnlineExams();

  if (res.status === "error") {
    return (
      <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
        {res.error}
      </div>
    );
  }

  const { items, now } = res.data;

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-gradient-to-l from-emerald-600 to-emerald-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <ClipboardList size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">آزمون‌های آنلاین</h1>
            <p className="mt-1 text-sm text-emerald-100">
              آزمون‌های در حال برگزاری و پیش‌روی شما
            </p>
          </div>
        </div>
      </div>

      <StudentExamsList
        items={items as StudentExamItem[]}
        initialNow={now}
      />
    </div>
  );
}
