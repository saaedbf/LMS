import Link from "next/link";
import {
  CalendarClock,
  Clock,
  FileQuestion,
  Printer,
  ScanLine,
  Users,
} from "lucide-react";
import { getManagerExamPrintList } from "@/actions/onlineExamActions";
import { convertGregorianToJalali } from "@/lib/dateUtils";

export const dynamic = "force-dynamic";

function formatDateTime(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${convertGregorianToJalali(d)} - ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

export default async function ManagerExamPrintListPage() {
  const res = await getManagerExamPrintList();

  if (res.status === "error") {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {res.error}
        </div>
        <Link
          href="/dashboard/manager"
          className="inline-flex rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
        >
          بازگشت
        </Link>
      </div>
    );
  }

  const exams = res.data.exams;

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-violet-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <Printer size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">پنل چاپ و اسکن آزمون‌ها</h1>
            <p className="mt-1 text-sm text-indigo-100">
              چاپ برگه سوال، دفترچه رنگی و پاسخ‌برگ A4 و اسکن خودکار پاسخ‌برگ‌ها
            </p>
          </div>
        </div>
      </div>

      {exams.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          <p>هنوز آزمون آنلاینی برای چاپ و اسکن ثبت نشده است.</p>
          <Link
            href="/dashboard/manager/grade-periods"
            className="mt-3 inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            رفتن به دوره‌های ثبت نمره
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-zinc-800">
                    {exam.title || "آزمون"}
                  </h2>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {exam.schoolTitle} • {exam.periodTitle} •{" "}
                    {exam.mode === "COLLECTIVE" ? "مجموعه‌ای" : "جدا"}
                  </p>
                </div>
                <span
                  className={`flex-none rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    exam.isActive
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-zinc-100 text-zinc-500"
                  }`}
                >
                  {exam.isActive ? "فعال" : "غیرفعال"}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock size={12} />
                  {formatDateTime(exam.startAt)} تا{" "}
                  {formatDateTime(exam.endAt)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} />
                  {exam.durationMinutes} دقیقه
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileQuestion size={12} />
                  {exam.questionsCount} سوال
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users size={12} />
                  {exam.attemptsCount} شرکت‌کننده
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link
                  href={`/dashboard/manager/exams/${exam.id}/print`}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                >
                  <Printer size={13} />
                  چاپ برگه / دفترچه / پاسخ‌برگ
                </Link>
                <Link
                  href={`/dashboard/manager/exams/${exam.id}/scan`}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  <ScanLine size={13} />
                  اسکن پاسخ‌برگ‌ها
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
