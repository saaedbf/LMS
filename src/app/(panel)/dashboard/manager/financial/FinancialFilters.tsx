"use client";

import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Filter, X } from "lucide-react";
import {
  DEBT_TYPE_OPTIONS,
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_PURPOSE_OPTIONS,
} from "@/lib/financialLabels";
import {
  convertGregorianToJalali,
  parseJalaliDate,
} from "@/lib/dateUtils";

export default function FinancialFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const transactionType = searchParams.get("type") || "";
  const fromDate = searchParams.get("fromDate") || "";
  const toDate = searchParams.get("toDate") || "";
  const category = searchParams.get("category") || "";
  const purpose = searchParams.get("purpose") || "";
  const searchField = searchParams.get("searchField") || "";

  const updateFilter = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value.trim()) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    params.set("page", "1");
    router.push(`${pathname}?${params.toString()}`);
  };

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    [
      "type",
      "fromDate",
      "toDate",
      "category",
      "purpose",
      "searchField",
      "searchValue",
    ].forEach((key) => params.delete(key));
    params.set("page", "1");
    router.push(`${pathname}?${params.toString()}`);
  };

  const hasActiveFilters = Boolean(
    transactionType ||
      fromDate ||
      toDate ||
      category ||
      purpose ||
      searchField,
  );

  const fromDateValue = fromDate ? parseJalaliDate(fromDate) : null;
  const toDateValue = toDate ? parseJalaliDate(toDate) : null;

  return (
    <div className="mb-4 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
          <Filter size={15} className="text-zinc-500" />
          فیلترهای مالی
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50"
          >
            <X size={13} />
            پاک کردن فیلترها
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            نوع تراکنش
          </label>
          <select
            value={transactionType}
            onChange={(e) => updateFilter("type", e.target.value)}
            className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs"
          >
            <option value="">هر دو</option>
            <option value="DEBT">بدهکاری</option>
            <option value="PAYMENT">بستانکاری</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            از تاریخ
          </label>
          <DatePicker
            value={fromDateValue || undefined}
            onChange={(date: any) => {
              if (!date) {
                updateFilter("fromDate", "");
                return;
              }
              const jsDate = date.toDate ? date.toDate() : new Date(date);
              updateFilter("fromDate", convertGregorianToJalali(jsDate));
            }}
            calendar={persian}
            locale={persian_fa}
            calendarPosition="bottom-right"
            format="YYYY/MM/DD"
            containerClassName="w-full"
            inputClass="h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-right text-xs"
            placeholder="انتخاب تاریخ"
            editable={false}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            تا تاریخ
          </label>
          <DatePicker
            value={toDateValue || undefined}
            onChange={(date: any) => {
              if (!date) {
                updateFilter("toDate", "");
                return;
              }
              const jsDate = date.toDate ? date.toDate() : new Date(date);
              updateFilter("toDate", convertGregorianToJalali(jsDate));
            }}
            calendar={persian}
            locale={persian_fa}
            calendarPosition="bottom-right"
            format="YYYY/MM/DD"
            containerClassName="w-full"
            inputClass="h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-right text-xs"
            placeholder="انتخاب تاریخ"
            editable={false}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            دسته‌بندی
          </label>
          <select
            value={category}
            onChange={(e) => updateFilter("category", e.target.value)}
            className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs"
          >
            <option value="">همه دسته‌بندی‌ها</option>
            <optgroup label="نوع بدهکاری">
              {DEBT_TYPE_OPTIONS.map((opt) => (
                <option key={`debt:${opt.value}`} value={`debt:${opt.value}`}>
                  {opt.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="روش پرداخت">
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option
                  key={`payment:${opt.value}`}
                  value={`payment:${opt.value}`}
                >
                  {opt.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600">
            بابت
          </label>
          <select
            value={purpose}
            onChange={(e) => updateFilter("purpose", e.target.value)}
            className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs"
          >
            <option value="">همه</option>
            {PAYMENT_PURPOSE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
