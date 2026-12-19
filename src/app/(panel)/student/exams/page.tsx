import { ClipboardList, PenLine } from "lucide-react";
import { getStudentOnlineExams } from "@/actions/onlineExamActions";
import StudentExamsList, { type StudentExamItem } from "./StudentExamsList";

export default async function StudentExamsPage() {
  const [res, teacherRes] = await Promise.all([
    getStudentOnlineExams(),
    getStudentOnlineExams({ teacherOnly: true }),
  ]);

  if (res.status === "error") {
    return (
      <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
        {res.error}
      </div>
    );
  }

  const { items, now } = res.data;
  const teacherItems =
    teacherRes.status === "success"
      ? (teacherRes.data.items as StudentExamItem[])
      : [];
  const teacherNow =
    teacherRes.status === "success" ? teacherRes.data.now : now;

  return (
    <div className="space-y-5">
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

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-800">
            آزمون‌های دوره‌های مدرسه
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            آزمون‌های آنلاین تعریف‌شده توسط مدرسه برای کلاس‌های شما
          </p>
        </div>
        <StudentExamsList
          items={items as StudentExamItem[]}
          initialNow={now}
        />
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-5">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <PenLine size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-800">
              آزمون‌های برگزار شده توسط معلمان
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              آزمون‌هایی که معلمان شما به صورت مستقل برای کلاس‌ها ایجاد کرده‌اند
            </p>
          </div>
        </div>

        {teacherRes.status === "error" ? (
          <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
            {teacherRes.error}
          </div>
        ) : (
          <StudentExamsList
            items={teacherItems}
            initialNow={teacherNow}
          />
        )}
      </section>
    </div>
  );
}
