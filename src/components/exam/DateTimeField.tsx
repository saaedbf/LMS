"use client";

import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function dateToTime(value: Date | null) {
  if (!value) return "";
  return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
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
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-zinc-600">
        {label}
        {required && <span className="text-rose-500"> *</span>}
      </label>
      <div className="flex items-center gap-1">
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
            if (value) {
              next.setHours(value.getHours(), value.getMinutes(), 0, 0);
            } else {
              next.setHours(0, 0, 0, 0);
            }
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
        <input
          type="time"
          value={dateToTime(value)}
          onChange={(e) => {
            const [h, m] = e.target.value.split(":").map(Number);
            if (isNaN(h)) {
              if (!value) return;
              const next = new Date(value);
              next.setHours(0, 0, 0, 0);
              onChange(next);
              return;
            }
            const next = value ? new Date(value) : new Date();
            next.setHours(h, m || 0, 0, 0);
            onChange(next);
          }}
          className="w-24 rounded-lg border border-zinc-300 p-2 text-xs"
          dir="ltr"
        />
      </div>
    </div>
  );
}
