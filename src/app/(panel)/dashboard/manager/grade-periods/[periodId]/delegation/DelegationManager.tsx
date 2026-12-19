"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Loader2,
  Save,
  UserCheck,
  Users,
} from "lucide-react";
import {
  getDesignDelegationData,
  saveDesignDelegationAssignments,
} from "@/actions/examDesignActions";
import SearchableSelect from "@/components/widgets/Elements/SearchableSelect";

type DelegationData = {
  period: {
    id: string;
    title: string;
    mode: "COLLECTIVE" | "SEPARATE";
    hasOnlineExam: boolean;
  };
  lessons: {
    darsPayeReshtehId: string;
    title: string;
    payeId: number;
    payeTitle: string;
    reshtehTahsiliId: number;
    reshtehTitle: string;
    klassTitles: string[];
    assignedTeacherId: string | null;
  }[];
  teachers: {
    id: string;
    name: string;
    nationalCode: string;
    schoolTitles: string[];
  }[];
};

export default function DelegationManager({
  gradePeriodId,
}: {
  gradePeriodId: string;
}) {
  const [data, setData] = useState<DelegationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [initialSelection, setInitialSelection] = useState<
    Record<string, string>
  >({});

  const load = async () => {
    setLoading(true);
    setError(null);
    const res = await getDesignDelegationData(gradePeriodId);
    if (res.status === "error") {
      setError(res.error);
      setData(null);
      setLoading(false);
      return;
    }
    const d = res.data as unknown as DelegationData;
    setData(d);
    const initial: Record<string, string> = {};
    for (const lesson of d.lessons) {
      initial[lesson.darsPayeReshtehId] = lesson.assignedTeacherId ?? "";
    }
    setSelection(initial);
    setInitialSelection(initial);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradePeriodId]);

  const assignedCount = useMemo(
    () =>
      Object.values(selection).filter((teacherId) => teacherId.length > 0)
        .length,
    [selection],
  );

  const teacherOptions = useMemo(
    () =>
      (data?.teachers ?? []).map((teacher) => ({
        id: teacher.id,
        title: `${teacher.name} — ${teacher.schoolTitles.join("، ")} (${teacher.nationalCode})`,
      })),
    [data],
  );

  const dirty = useMemo(
    () =>
      Object.keys(selection).some(
        (lessonId) => selection[lessonId] !== initialSelection[lessonId],
      ),
    [selection, initialSelection],
  );

  const handleSave = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const assignments = data.lessons.map((lesson) => ({
        darsPayeReshtehId: lesson.darsPayeReshtehId,
        teacherId: selection[lesson.darsPayeReshtehId] || null,
      }));
      const res = await saveDesignDelegationAssignments(
        gradePeriodId,
        assignments,
      );
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success("تفویض طراحی سوالات با موفقیت ذخیره شد.");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "خطا در ذخیره تفویض طراحی");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-zinc-500">
        <Loader2 size={18} className="animate-spin" />
        در حال بارگذاری...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-3">
        <Link
          href={`/dashboard/manager/grade-periods/${gradePeriodId}/online-exam`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowRight size={16} />
          بازگشت به طراحی آزمون
        </Link>
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {error || "اطلاعات تفویض یافت نشد."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <Link
        href={`/dashboard/manager/grade-periods/${gradePeriodId}/online-exam`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <ArrowRight size={16} />
        بازگشت به طراحی آزمون
      </Link>

      <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-violet-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <UserCheck size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">تفویض طراحی سوالات به معلمان</h1>
            <p className="mt-1 text-sm text-indigo-100">
              دوره: {data.period.title} • حالت:{" "}
              {data.period.mode === "COLLECTIVE" ? "مجموعه‌ای" : "جدا"}
            </p>
          </div>
        </div>
      </div>

      {!data.period.hasOnlineExam && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-800">
          <AlertCircle size={16} className="mt-0.5 flex-none" />
          <span>
            آزمون آنلاین برای این دوره فعال نشده است. ابتدا از طریق ویرایش دوره
            گزینه «آزمون آنلاین» را فعال کنید تا امکان تفویض و طراحی فراهم شود.
          </span>
        </div>
      )}

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-6 text-blue-800">
        برای هر درس می‌توانید یک معلم را به عنوان طراح سوالات انتخاب کنید. این
        تفویض فقط شامل طراحی سوالات همان درس است و تصحیح و ثبت نمرات هر کلاس
        همچنان بر عهده معلم همان کلاس خواهد بود. معلمان مدارس هر دو نوبت
        (مدرسه و مدرسه مقابل) قابل انتخاب هستند.
      </div>

      {data.lessons.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
          درسی در این دوره وجود ندارد.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-xs text-zinc-600 shadow-sm">
            <span>
              {data.lessons.length} درس •{" "}
              <strong>{assignedCount}</strong> درس تفویض‌شده •{" "}
              {data.teachers.length} معلم قابل انتخاب
            </span>
            <button
              type="button"
              onClick={() => setSelection({ ...initialSelection })}
              disabled={!dirty || saving}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 disabled:opacity-40"
            >
              بازگردانی تغییرات
            </button>
          </div>

          <div className="space-y-3">
            {data.lessons.map((lesson) => {
              const selectedTeacher = data.teachers.find(
                (t) => t.id === selection[lesson.darsPayeReshtehId],
              );
              return (
                <div
                  key={lesson.darsPayeReshtehId}
                  className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <BookOpen size={16} className="text-indigo-600" />
                        <h3 className="text-sm font-bold text-zinc-800">
                          {lesson.title}
                        </h3>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {lesson.payeTitle}
                        {lesson.reshtehTitle
                          ? ` - ${lesson.reshtehTitle}`
                          : ""}
                        {lesson.klassTitles.length > 0
                          ? ` • کلاس‌ها: ${lesson.klassTitles.join("، ")}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        selectedTeacher
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {selectedTeacher
                        ? `طراح: ${selectedTeacher.name}`
                        : "بدون تفویض"}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                    <SearchableSelect
                      title="معلم طراح"
                      options={teacherOptions}
                      value={selection[lesson.darsPayeReshtehId] || ""}
                      clearValue=""
                      onChange={(value) =>
                        setSelection((prev) => ({
                          ...prev,
                          [lesson.darsPayeReshtehId]: value,
                        }))
                      }
                      placeholder="بدون تفویض (طراحی توسط مدیر)"
                      disabled={saving}
                      wrapperClass="min-w-0"
                    />
                    {selectedTeacher && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelection((prev) => ({
                            ...prev,
                            [lesson.darsPayeReshtehId]: "",
                          }))
                        }
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50"
                      >
                        <Users size={13} />
                        لغو تفویض
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <span className="text-xs text-zinc-500">
            {dirty
              ? "تغییرات ذخیره نشده دارید."
              : "همه تغییرات ذخیره شده است."}
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !dirty || data.lessons.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            {saving ? "در حال ذخیره..." : "ذخیره تفویض طراحی"}
          </button>
        </div>
      </div>
    </div>
  );
}
