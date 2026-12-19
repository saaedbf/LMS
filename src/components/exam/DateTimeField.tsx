"use client";

import { useEffect, useMemo, useState } from "react";
import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import { Clock } from "lucide-react";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const FIVE_MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export default function DateTimeField({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  required?: boolean;
}) {
  const [hourState, setHourState] = useState(8);
  const [minuteState, setMinuteState] = useState(0);

  useEffect(() => {
    if (value) {
      setHourState(value.getHours());
      setMinuteState(value.getMinutes());
    }
  }, [value]);

  const hour = value ? value.getHours() : hourState;
  const minute = value ? value.getMinutes() : minuteState;

  const minuteOptions = useMemo(() => {
    if (FIVE_MINUTES.includes(minute)) return FIVE_MINUTES;
    return [...FIVE_MINUTES, minute].sort((a, b) => a - b);
  }, [minute]);

  const applyTime = (nextHour: number, nextMinute: number) => {
    if (value) {
      const next = new Date(value);
      next.setHours(nextHour, nextMinute, 0, 0);
      onChange(next);
    } else {
      setHourState(nextHour);
      setMinuteState(nextMinute);
    }
  };

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-zinc-600">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </label>
      <div className="space-y-1.5">
        <DatePicker
          value={value}
          onChange={(selected: any) => {
            if (!selected) {
              onChange(null);
              return;
            }
            const next: Date = selected?.toDate
              ? selected.toDate()
              : new Date(selected);
            next.setHours(
              value ? value.getHours() : hourState,
              value ? value.getMinutes() : minuteState,
              0,
              0,
            );
            onChange(next);
          }}
          calendar={persian}
          locale={persian_fa}
          calendarPosition="bottom-right"
          format="YYYY/MM/DD"
          inputClass="w-full rounded-lg border border-zinc-300 p-2 text-xs text-right"
          containerClassName="w-full"
          placeholder="تاریخ"
          editable={false}
        />

        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50/60 px-2 py-1.5">
          <Clock size={13} className="flex-none text-zinc-400" />
          <span className="text-[10px] font-medium text-zinc-500">ساعت</span>
          <select
            aria-label="ساعت"
            value={hour}
            onChange={(e) => applyTime(Number(e.target.value), minute)}
            className="rounded-md border border-zinc-300 bg-white px-1.5 py-1 text-xs font-medium text-zinc-700 outline-none focus:border-blue-400"
            dir="ltr"
          >
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {pad(h)}
              </option>
            ))}
          </select>
          <span className="text-xs font-bold text-zinc-400">:</span>
          <span className="text-[10px] font-medium text-zinc-500">دقیقه</span>
          <select
            aria-label="دقیقه"
            value={minute}
            onChange={(e) => applyTime(hour, Number(e.target.value))}
            className="rounded-md border border-zinc-300 bg-white px-1.5 py-1 text-xs font-medium text-zinc-700 outline-none focus:border-blue-400"
            dir="ltr"
          >
            {minuteOptions.map((m) => (
              <option key={m} value={m}>
                {pad(m)}
              </option>
            ))}
          </select>
          <span
            className="mr-auto rounded-md bg-white px-2 py-1 text-[11px] font-bold text-zinc-700 shadow-sm ring-1 ring-zinc-200"
            dir="ltr"
          >
            {pad(hour)}:{pad(minute)}
          </span>
          <span className="basis-full text-[9px] text-zinc-400">
            قالب ۲۴ ساعته • دقیقه‌ها به صورت ۵ دقیقه‌ای
          </span>
        </div>
      </div>
    </div>
  );
}
