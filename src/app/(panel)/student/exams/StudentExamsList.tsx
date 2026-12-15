"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Clock,
  CalendarClock,
  CheckCircle2,
  PlayCircle,
  Lock,
  FileQuestion,
} from "lucide-react";
import { convertGregorianToJalali } from "@/lib/dateUtils";

export type StudentExamItem = {
  id: string;
  title: string;
  mode: "COLLECTIVE" | "SEPARATE";
  startAt: string;
  endAt: string;
  durationMinutes: number;
  questionsCount: number;
  totalScore: number;
  status: "upcoming" | "active" | "ended" | "submitted" | "expired";
  reviewAvailable: boolean;
  reviewFrom: string | null;
  groupTitle: string;
  attempt: {
    id: string;
    startedAt: string;
    deadline: string | null;
    submittedAt: string | null;
    totalScore: number | null;
  } | null;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${convertGregorianToJalali(d)} - ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

function computeStatus(item: StudentExamItem, now: Date): StudentExamItem["status"] {
  if (item.attempt?.submittedAt) return "submitted";
  if (now < new Date(item.startAt)) return "upcoming";
  if (now > new Date(item.endAt)) return "ended";
  if (item.attempt?.deadline && now > new Date(item.attempt.deadline)) {
    return "expired";
  }
  return "active";
}

const STATUS_STYLES: Record<
  StudentExamItem["status"],
  { card: string; badge: string; label: string }
> = {
  active: {
    card: "border-emerald-400 bg-emerald-50 shadow-md ring-1 ring-emerald-200",
    badge: "bg-emerald-600 text-white",
    label: "در حال برگزاری",
  },
  upcoming: {
    card: "border-amber-300 bg-amber-50",
    badge: "bg-amber-500 text-white",
    label: "آزمون آینده",
  },
  ended: {
    card: "border-zinc-200 bg-white",
    badge: "bg-zinc-400 text-white",
    label: "پایان یافته",
  },
  submitted: {
    card: "border-blue-300 bg-blue-50",
    badge: "bg-blue-600 text-white",
    label: "ثبت نهایی شده",
  },
  expired: {
    card: "border-rose-300 bg-rose-50",
    badge: "bg-rose-600 text-white",
    label: "زمان تمام شده",
  },
};

export default function StudentExamsList({
  items,
  initialNow,
  compact = false,
}: {
  items: StudentExamItem[];
  initialNow: string;
  compact?: boolean;
}) {
  const [now, setNow] = useState(() => new Date(initialNow));

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30 * 1000);
    return () => clearInterval(timer);
  }, []);

  const visible = compact ? items.slice(0, 3) : items;

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500">
        آزمون آنلاینی برای شما ثبت نشده است.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {visible.map((item) => {
        const status = computeStatus(item, now);
        const styles = STATUS_STYLES[status];
        const canEnter = status === "active";

        return (
          <div
            key={item.id}
            className={`rounded-xl border-2 p-4 transition-all ${styles.card}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 flex-none items-center justify-center rounded-lg ${
                    status === "active"
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-zinc-600"
                  }`}
                >
                  {status === "submitted" ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <ClipboardList size={20} />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-800">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {item.groupTitle}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock size={12} />
                      {formatDateTime(item.startAt)} تا{" "}
                      {formatDateTime(item.endAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} />
                      {item.durationMinutes} دقیقه
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileQuestion size={12} />
                      {item.questionsCount} سوال
                    </span>
                    <span>بارم کل: {item.totalScore}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${styles.badge}`}
                >
                  {styles.label}
                </span>
                {item.attempt?.submittedAt && (
                  <span className="text-xs font-semibold text-blue-700">
                    نمره فعلی:{" "}
                    {item.attempt.totalScore !== null
                      ? item.attempt.totalScore
                      : "در انتظار تصحیح"}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              {status === "upcoming" && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                  <Lock size={13} />
                  هنوز شروع نشده است
                </span>
              )}
              {status === "ended" && (
                <span className="text-xs text-zinc-500">
                  زمان شرکت در آزمون گذشته است
                </span>
              )}
              {status === "expired" && (
                <span className="text-xs text-rose-700">
                  زمان پاسخ‌دهی شما به پایان رسیده است
                </span>
              )}
              {canEnter && (
                <Link
                  href={`/student/exams/${item.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <PlayCircle size={15} />
                  {item.attempt ? "ادامه آزمون" : "ورود به آزمون"}
                </Link>
              )}
              {status === "submitted" && item.reviewAvailable && (
                <Link
                  href={`/student/exams/${item.id}/review`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <FileQuestion size={15} />
                  مشاهده سوالات و پاسخ تشریحی
                </Link>
              )}
              {status === "submitted" && !item.reviewAvailable && (
                <span className="text-xs text-zinc-500">
                  {item.reviewFrom
                    ? `نمایش پاسخ‌ها و پاسخ تشریحی از ${formatDateTime(
                        item.reviewFrom,
                      )}`
                    : "پاسخ‌ها پس از پایان مهلت نمایش داده می‌شود"}
                </span>
              )}
            </div>
          </div>
        );
      })}

      {compact && items.length > visible.length && (
        <div className="text-center">
          <Link
            href="/student/exams"
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            مشاهده همه آزمون‌ها ({items.length})
          </Link>
        </div>
      )}
    </div>
  );
}
