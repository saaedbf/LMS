"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";

export default function ExamPrintOverlay({
  title,
  onClose,
  children,
  hint,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  hint?: string;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div className="exam-print-overlay fixed inset-0 z-[100] flex flex-col bg-zinc-900/60">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-3 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-zinc-800">{title}</h2>
          {hint && <p className="mt-0.5 text-[11px] text-zinc-500">{hint}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Printer size={15} />
            چاپ
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
          >
            <X size={15} />
            بستن
          </button>
        </div>
      </div>

      <div className="exam-print-scroll flex-1 overflow-auto bg-zinc-200/70 p-4">
        <div className="exam-print-root mx-auto w-[210mm]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
