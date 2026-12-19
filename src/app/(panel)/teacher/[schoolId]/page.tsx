import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  GraduationCap,
  PenLine,
} from "lucide-react";
import { getTeacherSchools } from "@/actions/teacherPanelActions";
import { getTeacherDesignAssignments } from "@/actions/examDesignActions";
import { getTeacherOnlineExams } from "@/actions/onlineExamActions";

type Props = {
  params: Promise<{ schoolId: string }>;
};

export default async function TeacherSchoolHomePage({ params }: Props) {
  const { schoolId: schoolIdStr } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  const res = await getTeacherSchools();

  if (res.status === "error") {
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {res.error}
        </div>
        <Link
          href="/teacher"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ChevronLeft size={16} />
          بازگشت به لیست مدارس
        </Link>
      </div>
    );
  }

  const school = res.data.find((item: any) => item.schoolId === schoolId);
  if (!school) notFound();

  const [designRes, examsRes] = await Promise.all([
    getTeacherDesignAssignments(schoolId),
    getTeacherOnlineExams(schoolId),
  ]);
  const hasDelegatedDesign =
    designRes.status === "success" && designRes.data.items.length > 0;
  const hasGradingExams =
    examsRes.status === "success" && examsRes.data.items.length > 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-gradient-to-l from-blue-600 to-blue-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <GraduationCap size={26} />
          </div>
          <div>
            <h1 className="text-lg font-bold">پنل معلم</h1>
            <p className="mt-1 text-sm text-blue-100">
              {school
                ? [school.schoolTitle, school.schoolSubTitle]
                    .filter(Boolean)
                    .join(" - ")
                : "یکی از بخش‌های زیر را انتخاب کنید."}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href={`/teacher/${schoolId}/periods`}
          className="group flex flex-col rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ClipboardList size={28} />
            </div>
            <ChevronLeft
              size={20}
              className="text-zinc-400 transition-transform group-hover:-translate-x-1"
            />
          </div>
          <h2 className="mt-4 text-base font-bold text-zinc-800">ثبت نمره</h2>
          <p className="mt-1 text-xs leading-6 text-zinc-500">
            انتخاب دوره، کلاس و درس برای ثبت و ویرایش نمرات دانش‌آموزان.
          </p>
        </Link>

        {hasGradingExams && (
          <Link
            href={`/teacher/${schoolId}/exams`}
            className="group flex flex-col rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <ClipboardCheck size={28} />
              </div>
              <ChevronLeft
                size={20}
                className="text-zinc-400 transition-transform group-hover:-translate-x-1"
              />
            </div>
            <h2 className="mt-4 text-base font-bold text-zinc-800">
              تصحیح اوراق
            </h2>
            <p className="mt-1 text-xs leading-6 text-zinc-500">
              تصحیح پاسخ‌برگ آزمون‌های آنلاین تشریحی، جای خالی و تصویری.
            </p>
          </Link>
        )}

        <Link
          href={`/teacher/${schoolId}/builder`}
          className="group flex flex-col rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <FilePlus2 size={28} />
            </div>
            <ChevronLeft
              size={20}
              className="text-zinc-400 transition-transform group-hover:-translate-x-1"
            />
          </div>
          <h2 className="mt-4 text-base font-bold text-zinc-800">آزمون‌ساز</h2>
          <p className="mt-1 text-xs leading-6 text-zinc-500">
            ساخت آزمون آنلاین مستقل برای کلاس‌ها و دروس خودتان، چاپ برگه و
            پاسخ‌برگ و اسکن.
          </p>
        </Link>

        {hasDelegatedDesign && (
          <Link
            href={`/teacher/${schoolId}/designer`}
            className="group flex flex-col rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
                <PenLine size={28} />
              </div>
              <ChevronLeft
                size={20}
                className="text-zinc-400 transition-transform group-hover:-translate-x-1"
              />
            </div>
            <h2 className="mt-4 text-base font-bold text-zinc-800">
              طراحی سوال تفویض شده
            </h2>
            <p className="mt-1 text-xs leading-6 text-zinc-500">
              طراحی سوالات آزمون‌هایی که مدیر مدرسه به شما تفویض کرده و چاپ
              برگه آزمون A4.
            </p>
          </Link>
        )}
      </div>

      <Link
        href="/teacher"
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <ChevronLeft size={16} />
        تغییر مدرسه
      </Link>
    </div>
  );
}
