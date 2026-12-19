"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  School,
  GraduationCap,
  ChevronLeft,
  Loader2,
  FilePlus2,
  PenLine,
} from "lucide-react";
import { setActiveContext } from "@/actions/authActions";
import { toast } from "react-toastify";

export default function SelectSchoolButton({
  assignmentId,
  schoolId,
  schoolTitle,
  schoolSubTitle,
  academicYears,
  schoolSex,
}: any) {
  const [isPending, startTransition] = useTransition();
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const router = useRouter();

  const go = (path: string) => {
    setPendingPath(path);
    startTransition(async () => {
      try {
        // ⬅️ setActiveContext انتظار یک عدد (Int) را دارد
        await setActiveContext(Number(assignmentId));
        router.push(path ? `/teacher/${schoolId}/${path}` : `/teacher/${schoolId}`);
      } catch (error) {
        setPendingPath(null);
        toast.error("خطا در انتخاب مدرسه");
      }
    });
  };

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
      <button
        type="button"
        onClick={() => go("")}
        disabled={isPending}
        className="group flex w-full flex-col p-5 text-right disabled:cursor-wait disabled:opacity-70"
      >
        <div className="flex w-full items-start justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            {isPending && pendingPath === "" ? (
              <Loader2 size={24} className="animate-spin" />
            ) : (
              <School size={24} />
            )}
          </div>
          <ChevronLeft
            size={20}
            className="text-zinc-400 transition-transform group-hover:-translate-x-1"
          />
        </div>

        <h3 className="mt-3 text-base font-bold text-zinc-800">{schoolTitle}</h3>
        {schoolSubTitle && (
          <p className="mt-1 text-xs text-zinc-500">{schoolSubTitle}</p>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {academicYears.map((year: any) => (
            <span
              key={year.id}
              className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                year.isActive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-zinc-100 text-zinc-500"
              }`}
            >
              {year.title}
              {year.isActive && " (جاری)"}
            </span>
          ))}
        </div>

        <div className="mt-3 flex items-center gap-1 text-[11px] text-zinc-400">
          <GraduationCap size={12} />
          <span>
            {schoolSex === "Boy"
              ? "پسرانه"
              : schoolSex === "Girl"
                ? "دخترانه"
                : "مختلط"}
          </span>
        </div>
      </button>

      <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 p-3">
        <button
          type="button"
          onClick={() => go("builder")}
          disabled={isPending}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {isPending && pendingPath === "builder" ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <FilePlus2 size={14} />
          )}
          آزمون‌ساز
        </button>
        <button
          type="button"
          onClick={() => go("designer")}
          disabled={isPending}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
        >
          {isPending && pendingPath === "designer" ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <PenLine size={14} />
          )}
          طراحی سوال تفویضی
        </button>
      </div>
    </div>
  );
}
