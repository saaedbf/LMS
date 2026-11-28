"use client";

import { useState } from "react";
import { pdf } from "@react-pdf/renderer";
import { toast } from "react-toastify";
import { Loader2, FileDown } from "lucide-react";
import { FinancePdf } from "@/lib/pdf/FinancePdf";

type Props = {
  academicYearId?: number;
  payeId?: number;
  klassId?: string;
};

export default function FinancePdfButton({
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

      const { data, meta } = await res.json();

      const blob = await pdf(
        <FinancePdf
          rows={data}
          schoolTitle={meta.schoolTitle}
          academicYearTitle={meta.academicYearTitle}
        />,
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `finance-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success("PDF دانلود شد");
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "خطا در ساخت PDF");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={loading}
      className="inline-flex h-9 items-center justify-center rounded-md border border-emerald-300 px-2 text-xs text-red-700 transition hover:bg-emerald-50 disabled:opacity-50"
    >
      {loading ? (
        <Loader2 size={16} className="animate-spin" />
      ) : (
        <FileDown size={16} />
      )}
      {loading ? "در حال ساخت..." : "دانلود PDF "}
    </button>
  );
}
