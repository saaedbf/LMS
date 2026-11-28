"use client";

import { useState } from "react";
import { toast } from "react-toastify";
import { Loader2, FileSpreadsheet } from "lucide-react";
import { exportToExcel } from "@/lib/utils/exportExcel";

type Props = {
  academicYearId?: number;
  payeId?: number;
  klassId?: string;
};

export default function FinanceExcelButton({
  academicYearId,
  payeId,
  klassId,
}: Props) {
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/finance-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academicYearId, payeId, klassId }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "خطا در دریافت داده");
        return;
      }

      const { data } = await res.json();

      if (!data || data.length === 0) {
        toast.warn("داده‌ای برای خروجی وجود ندارد");
        return;
      }

      exportToExcel({
        data,
        fileName: `finance-${new Date().toISOString().slice(0, 10)}.xlsx`,
        sheetName: "مالی",
        columns: [
          { key: "nationalCode", title: "کد ملی", width: 15 },
          { key: "fullName", title: "نام و نام خانوادگی", width: 25 },
          { key: "payeTitle", title: "پایه", width: 12 },
          { key: "klassTitle", title: "کلاس", width: 12 },
          {
            key: "type",
            title: "نوع",
            width: 12,
            render: (r) => (r.type === "DEBTOR" ? "بدهکار" : "بستانکار"),
          },
          {
            key: "amount",
            title: "مبلغ",
            width: 15,
            render: (r) => Number(r.amount).toLocaleString("fa-IR"),
          },
          { key: "description", title: "شرح", width: 30 },
        ],
      });

      toast.success("فایل اکسل دانلود شد");
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "خطا در ساخت اکسل");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={loading}
      className="inline-flex h-9 items-center justify-center rounded-md border border-emerald-300 px-2 text-xs text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
    >
      {loading ? (
        <Loader2 size={16} className="animate-spin" />
      ) : (
        <FileSpreadsheet size={16} />
      )}
      {loading ? "در حال ساخت..." : "دانلود اکسل "}
    </button>
  );
}
