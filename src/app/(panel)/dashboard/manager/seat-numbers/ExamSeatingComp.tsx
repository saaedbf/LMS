"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Printer,
  FileText,
  FileSpreadsheet,
  List,
  Users,
  ChevronDown,
  Plus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import type { ExamSeatingSetup } from "@/actions/examSeatingActions";
import {
  createExamRoom,
  deleteExamRoom,
  getExamSeatingStudents,
  getExamSeatingStudentsForAllGrades,
  updateExamRoom,
} from "@/actions/examSeatingActions";
import {
  groupExamStudentsByRoom,
  resolveExamRoomName,
  type ExamRoomRange,
  type ExamSeatOrderMode,
  type ExamSeatingGradeGroup,
  type ExamSeatingStudent,
} from "@/lib/examSeating";
import { exportToExcel } from "@/lib/utils/exportExcel";
import TitlePage from "@/components/widgets/TitlePage";
import BackButton from "@/components/widgets/Elements/BackButton";
import SearchableSelect from "@/components/widgets/Elements/SearchableSelect";
import SeatNumbersPrint from "@/components/exam/SeatNumbersPrint";
import AttendanceSignListPrint from "@/components/exam/AttendanceSignListPrint";
import ClassSeatNumbersPrint from "@/components/exam/ClassSeatNumbersPrint";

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

const ALL_PAYES_ID = -1;

function toFaDigits(value: number | string) {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export default function ExamSeatingComp({
  setup,
  initialRooms,
}: {
  setup: ExamSeatingSetup;
  initialRooms: ExamRoomRange[];
}) {
  const payeOptions = useMemo(() => {
    const options = setup.payes.map((paye) => ({
      id: paye.id,
      title: paye.title,
    }));
    if (setup.firstCyclePayes?.length === 3) {
      return [{ id: ALL_PAYES_ID, title: "هر سه پایه" }, ...options];
    }
    return options;
  }, [setup.payes, setup.firstCyclePayes]);

  const [payeId, setPayeId] = useState<number>(setup.payes[0]?.id ?? 0);
  const [includeBothShifts, setIncludeBothShifts] = useState(false);
  const [orderMode, setOrderMode] =
    useState<ExamSeatOrderMode>("CLASS_SURNAME");
  const [students, setStudents] = useState<ExamSeatingStudent[]>([]);
  const [allGradeGroups, setAllGradeGroups] = useState<
    ExamSeatingGradeGroup[] | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printView, setPrintView] = useState<
    "seats" | "sign" | "classSeats" | null
  >(null);
  const requestRef = useRef(0);

  const [rooms, setRooms] = useState<ExamRoomRange[]>(initialRooms);
  const [roomName, setRoomName] = useState("");
  const [roomStart, setRoomStart] = useState("");
  const [roomEnd, setRoomEnd] = useState("");
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [roomSaving, setRoomSaving] = useState(false);

  useEffect(() => {
    if (!payeId) {
      setStudents([]);
      setAllGradeGroups(null);
      setError(null);
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    if (payeId === ALL_PAYES_ID) {
      getExamSeatingStudentsForAllGrades({
        includeBothShifts,
        orderMode,
      })
        .then((res) => {
          if (requestId !== requestRef.current) return;
          if (res.status === "error") {
            setAllGradeGroups([]);
            setError(res.error);
            return;
          }
          setAllGradeGroups(res.data.grades);
        })
        .catch((err) => {
          if (requestId !== requestRef.current) return;
          console.error("getExamSeatingStudentsForAllGrades error:", err);
          setAllGradeGroups([]);
          setError("خطا در دریافت فهرست دانش‌آموزان سه پایه");
        })
        .finally(() => {
          if (requestId === requestRef.current) setLoading(false);
        });
      return;
    }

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

  const isAllGradesMode = payeId === ALL_PAYES_ID;
  const displayStudents = useMemo(
    () =>
      isAllGradesMode
        ? (allGradeGroups ?? []).flatMap((group) => group.students)
        : students,
    [isAllGradesMode, allGradeGroups, students],
  );
  const selectedPayeTitle = isAllGradesMode
    ? "هر سه پایه"
    : setup.payes.find((paye) => paye.id === payeId)?.title ?? "";
  const classCount = useMemo(
    () => new Set(displayStudents.map((student) => student.klassId)).size,
    [displayStudents],
  );
  const canPrint = displayStudents.length > 0 && !loading;

  const previewRows = useMemo<
    (ExamSeatingStudent & { gradeTitle?: string })[]
  >(() => {
    if (isAllGradesMode) {
      return (allGradeGroups ?? []).flatMap((group) =>
        group.students.map((student) => ({
          ...student,
          gradeTitle: group.payeTitle,
        })),
      );
    }
    return students;
  }, [isAllGradesMode, allGradeGroups, students]);

  const roomGroupingSummary = useMemo(() => {
    const counts = new Map<string, number>();
    let unassigned = 0;
    const studentSets = isAllGradesMode
      ? (allGradeGroups ?? []).map((group) => group.students)
      : [students];

    for (const groupStudents of studentSets) {
      const grouping = groupExamStudentsByRoom(groupStudents, rooms);
      for (const group of grouping.groups) {
        counts.set(
          group.room.id,
          (counts.get(group.room.id) ?? 0) + group.students.length,
        );
      }
      unassigned += grouping.unassigned.length;
    }

    return { counts, unassigned };
  }, [isAllGradesMode, allGradeGroups, students, rooms]);
  const roomStudentCounts = roomGroupingSummary.counts;
  const unassignedCount = roomGroupingSummary.unassigned;

  const resetRoomForm = () => {
    setRoomName("");
    setRoomStart("");
    setRoomEnd("");
    setEditingRoomId(null);
    setRoomError(null);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roomSaving) return;

    setRoomError(null);
    const trimmedName = roomName.trim();
    const start = Number(roomStart);
    const end = Number(roomEnd);

    if (!trimmedName) {
      setRoomError("نام اتاق را وارد کنید");
      return;
    }
    if (!Number.isInteger(start) || start < 1) {
      setRoomError("شماره صندلی شروع باید یک عدد مثبت باشد");
      return;
    }
    if (!Number.isInteger(end) || end < 1) {
      setRoomError("شماره صندلی پایان باید یک عدد مثبت باشد");
      return;
    }
    if (end < start) {
      setRoomError("شماره صندلی پایان نباید کمتر از شماره صندلی شروع باشد");
      return;
    }

    setRoomSaving(true);
    try {
      const res = editingRoomId
        ? await updateExamRoom({
            id: editingRoomId,
            name: trimmedName,
            seatStart: start,
            seatEnd: end,
          })
        : await createExamRoom({
            name: trimmedName,
            seatStart: start,
            seatEnd: end,
          });

      if (res.status === "error") {
        setRoomError(res.error);
        return;
      }
      setRooms(res.data);
      resetRoomForm();
    } catch (err) {
      console.error("saveExamRoom error:", err);
      setRoomError("خطا در ذخیره اتاق");
    } finally {
      setRoomSaving(false);
    }
  };

  const startEditRoom = (room: ExamRoomRange) => {
    setEditingRoomId(room.id);
    setRoomName(room.name);
    setRoomStart(String(room.seatStart));
    setRoomEnd(String(room.seatEnd));
    setRoomError(null);
  };

  const handleDeleteRoom = async (room: ExamRoomRange) => {
    if (roomSaving) return;
    if (!window.confirm(`اتاق «${room.name}» حذف شود؟`)) return;

    setRoomSaving(true);
    setRoomError(null);
    try {
      const res = await deleteExamRoom({ id: room.id });
      if (res.status === "error") {
        setRoomError(res.error);
        return;
      }
      setRooms(res.data);
      if (editingRoomId === room.id) resetRoomForm();
    } catch (err) {
      console.error("deleteExamRoom error:", err);
      setRoomError("خطا در حذف اتاق");
    } finally {
      setRoomSaving(false);
    }
  };

  const handleExportSeatExcel = () => {
    if (displayStudents.length === 0) {
      toast.warn("داده‌ای برای خروجی وجود ندارد");
      return;
    }

    const rows = displayStudents.map((student) => ({
      nationalCode: student.nationalCode,
      lastName: student.lastName,
      firstName: student.firstName,
      klassTitle: student.klassTitle,
      seatNumber: student.seatNumber,
      roomName: resolveExamRoomName(student.seatNumber, rooms),
    }));

    const result = exportToExcel({
      data: rows,
      fileName: `لیست-شماره-صندلی-${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: "شماره صندلی",
      columns: [
        { key: "nationalCode", title: "کد ملی", width: 16 },
        { key: "lastName", title: "نام خانوادگی", width: 20 },
        { key: "firstName", title: "نام", width: 16 },
        { key: "klassTitle", title: "شماره کلاس", width: 14 },
        { key: "seatNumber", title: "شماره صندلی", width: 14 },
        { key: "roomName", title: "محل استقرار", width: 24 },
      ],
    });

    if (!result.ok) {
      toast.warn(result.message ?? "داده‌ای برای خروجی وجود ندارد");
      return;
    }

    toast.success(`فایل اکسل (${toFaDigits(rows.length)} رکورد) دانلود شد`);
  };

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
          <div>
            <h2 className="text-sm font-semibold text-zinc-800">
              تعریف اتاق‌ها
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              بازه شماره صندلی هر اتاق را مشخص کنید؛ دانش‌آموزان لیست امضا
              براساس همین بازه‌ها در صفحات جداگانه هر اتاق قرار می‌گیرند.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveRoom}
          className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 md:grid-cols-4 md:items-end"
        >
          <div className="md:col-span-1">
            <label
              htmlFor="room-name"
              className="mb-1 block text-xs font-medium text-zinc-600"
            >
              نام اتاق
            </label>
            <input
              id="room-name"
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="مثلاً اتاق ۱۰۱"
              disabled={roomSaving}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div>
            <label
              htmlFor="room-start"
              className="mb-1 block text-xs font-medium text-zinc-600"
            >
              شماره صندلی شروع
            </label>
            <input
              id="room-start"
              type="number"
              min={1}
              value={roomStart}
              onChange={(e) => setRoomStart(e.target.value)}
              placeholder="۱"
              disabled={roomSaving}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div>
            <label
              htmlFor="room-end"
              className="mb-1 block text-xs font-medium text-zinc-600"
            >
              شماره صندلی پایان
            </label>
            <input
              id="room-end"
              type="number"
              min={1}
              value={roomEnd}
              onChange={(e) => setRoomEnd(e.target.value)}
              placeholder="۳۰"
              disabled={roomSaving}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={roomSaving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {roomSaving ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Plus size={15} />
              )}
              {editingRoomId ? "ذخیره تغییرات" : "افزودن اتاق"}
            </button>
            {editingRoomId && (
              <button
                type="button"
                onClick={resetRoomForm}
                disabled={roomSaving}
                title="انصراف"
                className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-600 transition-colors hover:bg-zinc-50 disabled:opacity-60"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </form>

        {roomError && (
          <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            {roomError}
          </div>
        )}

        {rooms.length > 0 ? (
          <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-200">
            <table className="w-full min-w-[560px] text-right text-sm">
              <thead className="bg-zinc-100 text-xs text-zinc-600">
                <tr>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    نام اتاق
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    شماره صندلی شروع
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    شماره صندلی پایان
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    تعداد دانش‌آموز
                  </th>
                  <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                    عملیات
                  </th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr
                    key={room.id}
                    className={
                      editingRoomId === room.id
                        ? "bg-indigo-50"
                        : "odd:bg-white even:bg-zinc-50/60"
                    }
                  >
                    <td className="border-b border-zinc-100 px-3 py-2 font-medium text-zinc-800">
                      {room.name}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2">
                      {toFaDigits(room.seatStart)}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2">
                      {toFaDigits(room.seatEnd)}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2 font-semibold text-indigo-700">
                      {toFaDigits(roomStudentCounts.get(room.id) ?? 0)}
                    </td>
                    <td className="border-b border-zinc-100 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditRoom(room)}
                          disabled={roomSaving}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                        >
                          <Pencil size={13} />
                          ویرایش
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(room)}
                          disabled={roomSaving}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 size={13} />
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-3 rounded-lg bg-zinc-50 p-4 text-center text-sm text-zinc-500">
            هنوز اتاقی تعریف نشده است. برای چاپ لیست امضا به تفکیک اتاق،
            اتاق‌ها را تعریف کنید.
          </div>
        )}

        {displayStudents.length > 0 && rooms.length > 0 && (
          <div
            className={`mt-3 rounded-lg p-3 text-xs leading-5 ${
              unassignedCount > 0
                ? "bg-amber-50 text-amber-800"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {unassignedCount > 0 ? (
              <>
                {toFaDigits(unassignedCount)} دانش‌آموز خارج از بازه شماره
                صندلی اتاق‌ها قرار دارد و در برگه «بدون اتاق» چاپ می‌شود.
              </>
            ) : (
              <>
                همه {toFaDigits(displayStudents.length)} دانش‌آموز در اتاق‌های
                تعریف‌شده قرار گرفته‌اند.
              </>
            )}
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
              {toFaDigits(displayStudents.length)} دانش‌آموز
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
        ) : loading && displayStudents.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-lg bg-zinc-50 p-8 text-sm text-zinc-500">
            <Loader2 size={18} className="animate-spin" />
            در حال دریافت فهرست دانش‌آموزان...
          </div>
        ) : displayStudents.length === 0 ? (
          <div className="rounded-lg bg-zinc-50 p-6 text-center text-sm text-zinc-500">
            دانش‌آموزی برای این پایه ثبت‌نام نشده است.
          </div>
        ) : (
          <div className="max-h-[460px] overflow-auto rounded-lg border border-zinc-200">
            <table className="w-full min-w-[520px] text-right text-sm">
              <thead className="sticky top-0 z-10 bg-zinc-100 text-xs text-zinc-600">
                <tr>
                  {isAllGradesMode && (
                    <th className="border-b border-zinc-200 px-3 py-2 font-semibold">
                      پایه
                    </th>
                  )}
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
                {previewRows.map((student) => (
                  <tr
                    key={`${student.gradeTitle ?? ""}-${student.enrollmentId}`}
                    className="odd:bg-white even:bg-zinc-50/60"
                  >
                    {isAllGradesMode && (
                      <td className="border-b border-zinc-100 px-3 py-2 text-zinc-600">
                        {student.gradeTitle}
                      </td>
                    )}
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
          onClick={() => setPrintView("classSeats")}
          disabled={!canPrint}
          className="inline-flex items-center gap-2 rounded-lg border border-indigo-600 bg-white px-4 py-2.5 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <List size={17} />
          لیست شماره صندلی به تفکیک کلاس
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
        <button
          type="button"
          onClick={handleExportSeatExcel}
          disabled={!canPrint}
          title="خروجی اکسل لیست شماره صندلی"
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileSpreadsheet size={17} />
          خروجی اکسل
        </button>
      </div>

      {printView === "seats" && (
        <SeatNumbersPrint
          students={displayStudents}
          payeTitle={selectedPayeTitle}
          allGrades={isAllGradesMode ? allGradeGroups ?? [] : undefined}
          onClose={() => setPrintView(null)}
        />
      )}

      {printView === "sign" && (
        <AttendanceSignListPrint
          students={displayStudents}
          rooms={rooms}
          gradeGroups={isAllGradesMode ? allGradeGroups ?? [] : undefined}
          schoolTitle={setup.schoolTitle}
          academicYearTitle={setup.academicYearTitle}
          payeTitle={selectedPayeTitle}
          onClose={() => setPrintView(null)}
        />
      )}

      {printView === "classSeats" && (
        <ClassSeatNumbersPrint
          students={displayStudents}
          rooms={rooms}
          schoolTitle={setup.schoolTitle}
          academicYearTitle={setup.academicYearTitle}
          payeTitle={selectedPayeTitle}
          onClose={() => setPrintView(null)}
        />
      )}
    </div>
  );
}
