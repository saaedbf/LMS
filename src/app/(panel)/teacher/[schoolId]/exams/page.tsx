import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ClipboardCheck,
  Clock,
  CalendarClock,
  Users,
  BookOpen,
  ChevronLeft,
} from "lucide-react";
import BackButton from "@/components/widgets/Elements/BackButton";
import { getTeacherOnlineExams } from "@/actions/onlineExamActions";
import { convertGregorianToJalali } from "@/lib/dateUtils";

type Props = {
  params: Promise<{ schoolId: string }>;
};

function formatDateTime(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${convertGregorianToJalali(d)} - ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

export default async function TeacherOnlineExamsPage({ params }: Props) {
  const { schoolId: schoolIdStr } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  const res = await getTeacherOnlineExams(schoolId);

  if (res.status === "error") {
    return (
      <div className="space-y-3">
        <BackButton href={`/teacher/${schoolId}`} label="بازگشت به پنل معلم" />
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {res.error}
        </div>
      </div>
    );
  }

  const { items } = res.data;

  return (
    <div className="space-y-4">
      <BackButton href={`/teacher/${schoolId}`} label="بازگشت به پنل معلم" />

      <div className="rounded-xl bg-gradient-to-l from-blue-600 to-blue-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <ClipboardCheck size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">تصحیح اوراق</h1>
            <p className="mt-1 text-sm text-blue-100">
              آزمون‌های تشریحی مرتبط با کلاس‌ها و دروس شما
            </p>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          <p>
            آزمون تشریحی‌ای برای تصحیح وجود ندارد. آزمون‌های کاملاً تستی به صورت
            خودکار تصحیح می‌شوند و نمره آن‌ها در بخش «ثبت نمره» قرار می‌گیرد.
          </p>
          <Link
            href={`/teacher/${schoolId}/periods`}
            className="mt-3 inline-flex rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
          >
            رفتن به ثبت نمره
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <Link
              key={item.id}
              href={`/teacher/${schoolId}/exams/${item.id}`}
              className="group flex flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
            >
              <div className="flex items-start justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <ClipboardCheck size={22} />
                </div>
                <ChevronLeft
                  size={18}
                  className="text-zinc-400 transition-transform group-hover:-translate-x-1"
                />
              </div>

              <div className="mt-3 text-[10px] font-medium text-blue-600">
                {item.periodTitle}
              </div>
              <h3 className="mt-0.5 text-sm font-bold text-zinc-800">
                {item.title}
              </h3>

              {item.lessonTitles.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {item.lessonTitles.map((lessonTitle) => (
                    <span
                      key={lessonTitle}
                      className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-600"
                    >
                      {lessonTitle}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock size={12} />
                  {formatDateTime(item.startAt)} تا {formatDateTime(item.endAt)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} />
                  {item.durationMinutes} دقیقه
                </span>
                <span className="inline-flex items-center gap-1">
                  <BookOpen size={12} />
                  {item.questionsCount} سوال
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users size={12} />
                  {item.attemptsCount} شرکت‌کننده
                </span>
              </div>

              <div className="mt-2 text-[10px] text-zinc-400">
                {item.submittedCount} نفر آزمون را ثبت نهایی کرده‌اند
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
