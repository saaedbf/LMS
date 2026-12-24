"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { Eraser } from "lucide-react";
import ConfirmModal from "@/components/widgets/ConfirmModal";
import { clearGradePeriodGrades } from "@/actions/gradePeriodActions";

type Props = {
  gradePeriodId: string;
  periodTitle?: string;
  compact?: boolean;
};

export default function ClearGradesModal({
  gradePeriodId,
  periodTitle,
  compact = false,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function handleClear() {
    const res = await clearGradePeriodGrades(gradePeriodId);
    if (res.status === "error") {
      toast.error(res.error);
      return;
    }

    const { grades, attempts, examAnswers } = res.data;
    const parts: string[] = [];
    if (grades > 0) {
      parts.push(`${grades.toLocaleString("fa-IR")} نمره`);
    }
    if (attempts > 0) {
      parts.push(`${attempts.toLocaleString("fa-IR")} پاسخ‌برگ آنلاین`);
    }
    if (examAnswers > 0) {
      parts.push(`${examAnswers.toLocaleString("fa-IR")} پاسخ‌برگ تستی`);
    }

    toast.success(
      parts.length > 0
        ? `${parts.join("، ")} پاک شد.`
        : "نمره‌ای برای پاک کردن وجود نداشت.",
    );
    router.refresh();
  }

  return (
    <ConfirmModal
      title="پاک کردن نمرات دوره"
      desc="همه نمرات و پاسخ‌برگ‌های ثبت‌شده این دوره پاک می‌شوند."
      open={open}
      setOpen={setOpen}
      onConfirm={handleClear}
      confirmText="بله، پاک کن"
      cancelText="انصراف"
      confirmButtonClassName="bg-rose-600 hover:bg-rose-700"
      contentClassName="w-[95vw] max-w-md"
      trigger={
        compact ? (
          <button
            type="button"
            title="پاک کردن نمرات دوره"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-orange-300 text-orange-700 transition-colors hover:bg-orange-50"
          >
            <Eraser size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-orange-300 bg-white px-4 py-2 text-sm font-medium text-orange-700 shadow-sm transition-colors hover:bg-orange-50"
          >
            <Eraser size={16} />
            پاک کردن نمرات دوره
          </button>
        )
      }
    >
      <div className="px-4 py-3 text-sm leading-7 text-gray-700">
        {periodTitle && (
          <>
            آیا مطمئن هستید که همه نمرات دوره{" "}
            <strong>{periodTitle}</strong> پاک شود؟
            <br />
          </>
        )}
        با این کار همه نمرات ثبت‌شده، پاسخ‌برگ‌های آزمون آنلاین و پاسخ‌برگ‌های
        تستی این دوره برای همیشه حذف می‌شوند، دانش‌آموزان می‌توانند دوباره در
        آزمون شرکت کنند و امکان ویرایش طراحی آزمون آنلاین فراهم می‌شود. این
        عملیات قابل بازگشت نیست.
      </div>
    </ConfirmModal>
  );
}
