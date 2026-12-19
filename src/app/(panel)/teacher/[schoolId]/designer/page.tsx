import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileQuestion,
  PenLine,
} from "lucide-react";
import BackButton from "@/components/widgets/Elements/BackButton";
import { getTeacherDesignAssignments } from "@/actions/examDesignActions";
import { convertGregorianToJalali } from "@/lib/dateUtils";

type Props = {
  params: Promise<{ schoolId: string }>;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDateTime(iso: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return `${convertGregorianToJalali(d)} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default async function TeacherDesignerPage({ params }: Props) {
  const { schoolId: schoolIdStr } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  const res = await getTeacherDesignAssignments(schoolId);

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

  const items = res.data.items as {
    id: string;
    periodId: string;
    periodTitle: string;
    mode: "COLLECTIVE" | "SEPARATE";
    hasOnlineExam: boolean;
    lessonId: string;
    lessonTitle: string;
    payeTitle: string;
    reshtehTitle: string;
    klassTitles: string[];
    examId: string | null;
    questionsCount: number;
    startAt: string | null;
    endAt: string | null;
    durationMinutes: number | null;
    isActive: boolean | null;
  }[];

  return (
    <div className="space-y-4">
      <BackButton href={`/teacher/${schoolId}`} label="بازگشت به پنل معلم" />

      <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-violet-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <PenLine size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">طراحی سوالات تفویض‌شده</h1>
            <p className="mt-1 text-sm text-indigo-100">
              دروسی که مدیر مدرسه طراحی سوالات آزمون آنلاین آن‌ها را به شما
              سپرده است.
            </p>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          <p>در حال حاضر طراحی سوال درسی به شما تفویض نشده است.</p>
          <Link
            href={`/teacher/${schoolId}/builder`}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            رفتن به آزمون‌ساز
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const designed = item.examId !== null;
            return (
              <Link
                key={item.id}
                href={`/teacher/${schoolId}/designer/${item.periodId}/${item.lessonId}`}
                className="group flex flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <BookOpen size={22} />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      designed
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {designed
                      ? `طراحی‌شده (${item.questionsCount} سوال)`
                      : "در انتظار طراحی"}
                  </span>
                </div>

                <div className="mt-3 text-[10px] font-medium text-indigo-600">
                  {item.periodTitle}
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-zinc-800">
                  {item.lessonTitle}
                </h3>
                <p className="mt-1 text-[11px] text-zinc-500">
                  {item.payeTitle}
                  {item.reshtehTitle ? ` - ${item.reshtehTitle}` : ""}
                  {item.klassTitles.length > 0
                    ? ` • کلاس‌ها: ${item.klassTitles.join("، ")}`
                    : ""}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <FileQuestion size={12} />
                    {item.mode === "COLLECTIVE" ? "مجموعه‌ای" : "جدا"}
                  </span>
                  {item.startAt && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock size={12} />
                      {formatDateTime(item.startAt)}
                    </span>
                  )}
                  {item.durationMinutes && (
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} />
                      {item.durationMinutes} دقیقه
                    </span>
                  )}
                  {item.isActive === false && (
                    <span className="text-rose-600">غیرفعال</span>
                  )}
                </div>

                <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-700">
                  {designed ? (
                    <>
                      <CheckCircle2 size={14} />
                      ویرایش طراحی
                    </>
                  ) : (
                    <>
                      <PenLine size={14} />
                      طراحی سوالات
                    </>
                  )}
                  <ArrowRight size={14} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
