"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { Trash2 } from "lucide-react";
import { deleteFinancialTransactionsAction } from "@/actions/financialActions";

type Props = {
  ids: string[];
  onDeleted: () => void;
};

export default function FinancialBulkDeleteBtn({ ids, onDeleted }: Props) {
  const router = useRouter();
  const [showConfirm, setShowConfirm] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleDelete = () => {
    startTransition(async () => {
      try {
        const result = await deleteFinancialTransactionsAction({ ids });

        if (result.status === "error") {
          toast.error(result.error.toString());
          return;
        }

        toast.success(
          `${result.data?.deleted ?? ids.length} تراکنش انتخاب‌شده از صفحه جاری حذف شد`,
        );
        setShowConfirm(false);
        onDeleted();
        router.refresh();
      } catch (error) {
        console.error(error);
        toast.error("خطا در حذف گروهی تراکنش‌ها");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setShowConfirm(true)}
        disabled={ids.length === 0}
        title={
          ids.length === 0
            ? "ابتدا تراکنش‌های موردنظر در همین صفحه را انتخاب کنید"
            : "حذف تراکنش‌های انتخاب‌شده در صفحه جاری"
        }
        className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Trash2 size={16} />
        حذف گروهی {ids.length > 0 ? `(${ids.length})` : ""}
      </button>

      {showConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
          onClick={() => setShowConfirm(false)}
        >
          <div
            className="mx-4 w-full max-w-sm rounded-xl bg-white p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-zinc-900">
              تایید حذف گروهی تراکنش‌ها
            </h3>
            <p className="mt-2 text-xs leading-6 text-zinc-600">
              آیا از حذف <strong>{ids.length}</strong> تراکنش انتخاب‌شده در
              صفحه جاری مطمئن هستید؟ این عملیات فقط موارد انتخاب‌شده در همین
              صفحه را حذف می‌کند و قابل بازگشت نیست.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={isPending}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-xs"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isPending}
                className="rounded-lg bg-rose-600 px-5 py-2 text-xs text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isPending ? "در حال حذف..." : "حذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
