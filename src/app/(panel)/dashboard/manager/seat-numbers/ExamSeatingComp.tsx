"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Printer,
  FileText,
  Users,
  ChevronDown,
} from "lucide-react";
import type { ExamSeatingSetup } from "@/actions/examSeatingActions";
import { getExamSeatingStudents } from "@/actions/examSeatingActions";
import type {
  ExamSeatOrderMode,
  ExamSeatingStudent,
} from "@/lib/examSeating";
import TitlePage from "@/components/widgets/TitlePage";
import BackButton from "@/components/widgets/Elements/BackButton";
import SearchableSelect from "@/components/widgets/Elements/SearchableSelect";
import SeatNumbersPrint from "@/components/exam/SeatNumbersPrint";
import AttendanceSignListPrint from "@/components/exam/AttendanceSignListPrint";

const ORDER_OPTIONS: { value: ExamSeatOrderMode; label: string }[] = [
  {
    value: "CLASS_SURNAME",
    label: "به ترتیب کلاس و نام خانوادگی دانش آموز",
  },
  {
    value: "SURNAME",
    label: "به ترتیب نام خانوادگی دانش آموز",
  },
  {
    value: "RANDOM",
    label: "تصادفی",
  },
];

function toFaDigits(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export default function ExamSeatingComp({
  setup,
}: {
  setup: ExamSeatingSetup;
}) {
  const payeOptions = useMemo(
    () => setup.payes.map((paye) => ({ id: paye.id, title: paye.title })),
    [setup.payes],
  );

  const [payeId, setPayeId] = useState<number>(setup.payes[0]?.id ?? 0);
  const [includeBothShifts, setIncludeBothShifts] = useState(false);
  const [orderMode, setOrderMode] =
    useState<ExamSeatOrderMode>("CLASS_SURNAME");
  const [students, setStudents] = useState<ExamSeatingStudent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printView, setPrintView] = useState<"seats" | "sign" | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (!payeId) {
      setStudents([]);
      setError(null);
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    getExamSeatingStudents({
      payeId,
      includeBothShifts,
      orderMode,
    })
      .then((res) => {
        if (requestId !== requestRef.current) return;
        if (res.status === "error") {
          setStudents([]);
          setError(res.error);
          return;
        }
        setStudents(res.data.students);
      })
      .catch((err) => {
        if (requestId !== requestRef.current) return;
        console.error("getExamSeatingStudents error:", err);
        setStudents([]);
        setError("خطا در دریافت فهرست دانش‌آموزان");
      })
      .finally(() => {
        if (requestId === requestRef.current) setLoading(false);
      });
  }, [payeId, includeBothShifts, orderMode]);

  const selectedPayeTitle =
    setup.payes.find((paye) => paye.id === payeId)?.title ?? "";
  const classCount = useMemo(
    () => new Set(students.map((student) => student.klassId)).size,
    [students],
  );
  const canPrint = students.length > 0 && !loading;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TitlePage>چاپ شماره صندلی و لیست حضور و غیاب</TitlePage>
        <BackButton href="/dashboard/manager" label="بازگشت" />
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <SearchableSelect
              title="پایه"
              options={payeOptions}
              value={payeId || undefined}
              onChange={(value) => setPayeId(Number(value))}
              placeholder="انتخاب پایه"
              disabled={payeOptions.length === 0 || loading}
            />
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="seat-order-mode"
              className="relative top-3 z-10 mr-2 w-fit bg-white px-2 text-[#283df5]"
            >
              ترتیب شماره صندلی
            </label>
            <div className="relative">
              <select
                id="seat-order-mode"
                value={orderMode}
                onChange={(e) =>
                  setOrderMode(e.target.value as ExamSeatOrderMode)
                }
                disabled={loading}
                className="w-full appearance-none rounded-md border-2 border-[#3447f7] bg-white p-3 pl-9 text-sm text-gray-900 outline-none transition-colors hover:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:opacity-70"
              >
                {ORDER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
              />
            </div>
          </div>

          <div className="flex flex-col justify-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
            {setup.hasOppositeSchool ? (
              <>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-zinc-700">
                  <input
                    type="checkbox"
                    checked={includeBothShifts}
                    onChange={(e) => setIncludeBothShifts(e.target.checked)}
                    disabled={loading}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  <span>انتخاب از دونوبت</span>
                </label>
                <p className="text-[11px] leading-5 text-zinc-500">
                  با فعال‌سازی این گزینه، دانش‌آموزان و کلاس‌های هر دو نوبت
                  مدرسه با هم در فهرست قرار می‌گیرند.
                  {setup.oppositeSchoolTitle
                    ? ` (نوبت مخالف: ${setup.oppositeSchoolTitle})`
                    : ""}
                </p>
              </>
            ) : (
              <p className="text-xs leading-5 text-zinc-500">
                این مدرسه نوبت مخالف ندارد؛ فهرست فقط از مدرسه فعال تهیه
                می‌شود.
              </p>
            )}
          </div>
        </div>

        {setup.payes.length === 0 && (
          <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
            برای دوره تحصیلی این مدرسه پایه‌ای تعریف نشده است.
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-700">
            <Users size={17} className="text-indigo-600" />
            <span>پیش‌نمایش فهرست</span>
            {loading && <Loader2 size={15} className="animate-spin" />}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-indigo-700">
              {toFaDigits(students.length)} دانش‌آموز
            </span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">
              {toFaDigits(classCount)} کلاس
            </span>
            {selectedPayeTitle && (
              <span className="rounded-full bg-zinc-100 px-3 py-1">
                پایه {selectedPayeTitle}
              </span>
            )}
          </div>
        </div>

        {error ? (
          <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        ) : !payeId ? (
          <div className="rounded-lg bg-zinc-50 p-6 text-center text-sm text-zinc-500">
            ابتدا پایه را انتخاب کنید.
          </div>
        ) : loading && students.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-lg bg-zinc-50 p-8 text-sm text-zinc-500">
            <Loader2 size={18} className="animate-spin" />
            در حال دریافت فهرست دانش‌آموزان...
          </div>
        ) : students.length === 0 ? (
          <div className="rounded-lg bg-zinc-50 p-6 text-center text-sm text-zinc-500">
            دانش‌آموزی برای این پایه ثبت‌نام نشده است.
          </div>
        ) : (
          <div className="max-h-[460px] overflow-auto rounded-lg border border-zinc-200">
            <table className="w-full min-w-[520px] text-right text-sm">
              <thead className="sticky top-0 z-10 bg-zinc-100 text-xs text-zinc-600">
                <tr>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    شماره صندلی
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    نام خانوادگی
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    نام
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    شماره کلاس
                  </th>
                </tr>
              </thead>
              <tbody className={loading ? "opacity-50" : ""}>
                {students.map((student) => (
                  <tr
                    key={student.enrollmentId}
                    className="odd:bg-white even:bg-zinc-50/60"
                  >
                    <td className="border-b border-zinc-100 px-3 py-2 font-bold text-indigo-700">
                      {toFaDigits(student.seatNumber)}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2">
                      {student.lastName}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2">
                      {student.firstName}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2 text-zinc-600">
                      {student.klassTitle}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => setPrintView("sign")}
          disabled={!canPrint}
          className="inline-flex items-center gap-2 rounded-lg border border-indigo-600 bg-white px-4 py-2.5 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileText size={17} />
          لیست امضا
        </button>
        <button
          type="button"
          onClick={() => setPrintView("seats")}
          disabled={!canPrint}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Printer size={17} />
          چاپ شماره صندلی
        </button>
      </div>

      {printView === "seats" && (
        <SeatNumbersPrint
          students={students}
          payeTitle={selectedPayeTitle}
          onClose={() => setPrintView(null)}
        />
      )}

      {printView === "sign" && (
        <AttendanceSignListPrint
          students={students}
          schoolTitle={setup.schoolTitle}
          academicYearTitle={setup.academicYearTitle}
          payeTitle={selectedPayeTitle}
          onClose={() => setPrintView(null)}
        />
      )}
    </div>
  );
}
