"use client";

import React, { useEffect, useMemo, useState } from "react";
import HeadTr from "@/components/widgets/Elements/table/HeaddTr";
import Table from "@/components/widgets/Elements/table/Table";
import Tbody from "@/components/widgets/Elements/table/Tbody";
import Td from "@/components/widgets/Elements/table/Td";
import Tr from "@/components/widgets/Elements/table/Tr";
import TdActions from "@/components/widgets/Elements/table/TdActions";
import ThActions from "@/components/widgets/Elements/table/ThActions";
import SortableTh from "@/components/widgets/Elements/table/SortableTh";
import TextSearch from "@/components/widgets/Elements/table/TextSearch";
import DataTableLayout from "@/components/widgets/DataTableLayout";
import TitlePage from "@/components/widgets/TitlePage";
import ActionModal from "@/components/widgets/ActionModal";
import EditBtn from "@/components/widgets/Elements/EditBtn";
import BackButton from "@/components/widgets/Elements/BackButton";
import { TrendingDown, TrendingUp } from "lucide-react";
import { convertGregorianToJalali } from "@/lib/dateUtils";
import { DebtCreateForm } from "./DebtCreateForm";
import { PaymentCreateForm } from "./PaymentCreateForm";
import FinancialEditForm from "./FinancialEditForm";
import FinancialDeleteBtn from "./FinancialDeleteBtn";
import FinancialFilters from "./FinancialFilters";
import FinancialBulkDeleteBtn from "./FinancialBulkDeleteBtn";
import {
  DEBT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  getPaymentPurposeLabel,
} from "@/lib/financialLabels";
import FinancialStatusModal from "./FinancialStatusModal";
import dynamic from "next/dynamic";

const FinancePdfButton = dynamic(
  () => import("@/components/FinancePdfButton"),
  { ssr: false, loading: () => <span className="text-xs">...</span> },
);
const FinanceExcelButton = dynamic(
  () => import("@/components/FinanceExcelButton"),
  { ssr: false, loading: () => <span className="text-xs">...</span> },
);

type FinancialItem = {
  id: string;
  type: "DEBT" | "PAYMENT";
  amount: bigint;
  debtType: string | null;
  paymentMethod: string | null;
  paymentPurpose: string | null;
  date: Date;
  description: string | null;
  studentEnrollment: {
    student: { id: string; firstName: string; lastName: string };
    paye: { id: number; title: string } | null;
    klass: { id: string; title: string } | null;
    id: string;
  };
};

type Props = {
  listItems: FinancialItem[];
  totalCount: number;
  pageSize: number;
  payes: { id: number; title: string }[];
  klasses: { id: string; title: string; payeId: number }[];
  academicYearId: number;
  payeId?: number;
  klassId?: string;
};

export default function FinancialComp({
  listItems,
  totalCount,
  pageSize,
  payes,
  klasses,
  academicYearId,
  payeId,
  klassId,
}: Props) {
  const [openDebt, setOpenDebt] = useState(false);
  const [openPayment, setOpenPayment] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const currentPageIds = useMemo(
    () => listItems.map((item) => item.id),
    [listItems],
  );

  // با تغییر صفحه یا فیلترها، انتخاب‌های صفحه قبلی پاک می‌شوند.
  useEffect(() => {
    setSelectedIds([]);
  }, [listItems]);

  const allCurrentSelected =
    currentPageIds.length > 0 &&
    currentPageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllCurrentPage = () => {
    if (allCurrentSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(currentPageIds);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="p-2">
      <TitlePage>مدیریت مالی</TitlePage>

      <div className="flex flex-wrap gap-2">
        <BackButton
          href="/dashboard/manager"
          label="بازگشت به پنل مدیریت"
          className="mb-3"
        />
        <FinancePdfButton
          academicYearId={academicYearId}
          payeId={payeId}
          klassId={klassId}
        />
        <FinanceExcelButton
          academicYearId={academicYearId}
          payeId={payeId}
          klassId={klassId}
        />
      </div>
      <div className="container mx-auto px-4 py-2">
        <FinancialFilters />

        <DataTableLayout
          totalCount={totalCount}
          pageSize={pageSize}
          action={
            <div className="flex flex-wrap gap-2">
              {/* ⬅️ حذف گروهی فقط برای موارد انتخاب‌شده در صفحه جاری */}
              <FinancialBulkDeleteBtn
                ids={selectedIds}
                onDeleted={() => setSelectedIds([])}
              />

              {/* ⬅️ دکمه ثبت بدهکاری */}
              <ActionModal
                title="ثبت بدهکاری"
                desc="ثبت بدهکاری برای یک یا چند دانش‌آموز"
                open={openDebt}
                setOpen={setOpenDebt}
                trigger={
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
                  >
                    <TrendingDown size={16} />
                    ثبت بدهکاری
                  </button>
                }
                contentClassName="w-[95vw] max-w-3xl"
              >
                <DebtCreateForm
                  payes={payes}
                  klasses={klasses}
                  onCreated={() => setOpenDebt(false)}
                  setOpen={setOpenDebt}
                />
              </ActionModal>

              {/* ⬅️ دکمه ثبت پرداخت */}
              <ActionModal
                title="ثبت پرداخت"
                desc="ثبت پرداخت برای یک یا چند دانش‌آموز"
                open={openPayment}
                setOpen={setOpenPayment}
                trigger={
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    <TrendingUp size={16} />
                    ثبت پرداخت
                  </button>
                }
                contentClassName="w-[95vw] max-w-3xl"
              >
                <PaymentCreateForm
                  payes={payes}
                  klasses={klasses}
                  onCreated={() => setOpenPayment(false)}
                  setOpen={setOpenPayment}
                />
              </ActionModal>
            </div>
          }
        >
          <Table>
            <thead>
              <HeadTr>
                <th className="w-10 px-3 text-center">
                  <input
                    type="checkbox"
                    checked={allCurrentSelected}
                    onChange={toggleSelectAllCurrentPage}
                    disabled={currentPageIds.length === 0}
                    aria-label="انتخاب همه تراکنش‌های صفحه جاری"
                    title="انتخاب همه تراکنش‌های صفحه جاری"
                    className="h-4 w-4 cursor-pointer accent-rose-600"
                  />
                </th>
                <SortableTh field="studentName" sortable title="دانش‌آموز">
                  <TextSearch field="studentName" placeholder="جستجو..." />
                </SortableTh>
                <SortableTh field="paye" sortable title="پایه / کلاس">
                  <TextSearch field="paye" placeholder="جستجو..." />
                </SortableTh>
                <SortableTh field="type" title="نوع">
                  <span className="text-xs text-gray-400">
                    بدهکاری / پرداخت
                  </span>
                </SortableTh>
                <SortableTh field="category" title="دسته‌بندی">
                  <span className="text-xs text-gray-400">نوع / روش / بابت</span>
                </SortableTh>
                <SortableTh field="amount" sortable title="مبلغ (تومان)">
                  <span className="text-xs text-gray-400">تومان</span>
                </SortableTh>
                <SortableTh field="date" sortable title="تاریخ">
                  <span className="text-xs text-gray-400">شمسی</span>
                </SortableTh>
                <SortableTh field="description" title="شرح">
                  <TextSearch field="description" placeholder="جستجو..." />
                </SortableTh>
                <ThActions>عملیات</ThActions>
              </HeadTr>
            </thead>
            <Tbody>
              {listItems.length === 0 ? (
                <Tr>
                  <td
                    colSpan={9}
                    className="border border-gray-400 px-6 py-6 text-center text-gray-500"
                  >
                    تراکنشی برای نمایش وجود ندارد.
                  </td>
                </Tr>
              ) : (
                listItems.map((item) => {
                  const isEditOpen = editingId === item.id;
                  const isDebt = item.type === "DEBT";

                  return (
                    <Tr key={item.id}>
                      <td className="border border-gray-400 px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                          aria-label="انتخاب تراکنش"
                          className="h-4 w-4 cursor-pointer accent-rose-600"
                        />
                      </td>
                      <Td>
                        <div className="font-medium text-zinc-900">
                          {item.studentEnrollment.student.firstName}{" "}
                          {item.studentEnrollment.student.lastName}
                        </div>
                      </Td>
                      <Td>
                        <div className="flex flex-col text-xs">
                          <span>
                            {item.studentEnrollment.paye?.title || "-"}
                          </span>
                          <span className="text-zinc-500">
                            {item.studentEnrollment.klass?.title || "-"}
                          </span>
                        </div>
                      </Td>
                      <Td>
                        {isDebt ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                            <TrendingDown size={12} />
                            بدهکاری
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            <TrendingUp size={12} />
                            پرداخت
                          </span>
                        )}
                      </Td>
                      <Td>
                        {isDebt ? (
                          <span className="text-xs text-zinc-600">
                            {DEBT_TYPE_LABELS[item.debtType || ""] || "-"}
                          </span>
                        ) : (
                          <div className="flex flex-col gap-0.5 text-xs text-zinc-600">
                            <span>
                              {PAYMENT_METHOD_LABELS[item.paymentMethod || ""] ||
                                "-"}
                            </span>
                            <span className="text-[11px] text-zinc-500">
                              بابت: {getPaymentPurposeLabel(item.paymentPurpose)}
                            </span>
                          </div>
                        )}
                      </Td>
                      <Td>
                        <span
                          className={`font-bold ${isDebt ? "text-rose-600" : "text-emerald-600"}`}
                          dir="ltr"
                        >
                          {Number(item.amount).toLocaleString("fa-IR")}
                        </span>
                      </Td>
                      <Td>{convertGregorianToJalali(new Date(item.date))}</Td>
                      <Td>
                        <span
                          className="line-clamp-1 max-w-[180px] text-xs text-zinc-500"
                          title={item.description || "-"}
                        >
                          {item.description || "-"}
                        </span>
                      </Td>
                      <TdActions>
                        <div className="flex items-center justify-center gap-1">
                          {/* ⬅️ دکمه وضعیت مالی */}
                          <FinancialStatusModal
                            enrollmentId={item.studentEnrollment.id}
                            studentName={`${item.studentEnrollment.student.firstName} ${item.studentEnrollment.student.lastName}`}
                          />
                          <ActionModal
                            title="ویرایش تراکنش"
                            desc="ویرایش اطلاعات تراکنش مالی"
                            open={isEditOpen}
                            setOpen={(isOpen) =>
                              setEditingId(isOpen ? item.id : null)
                            }
                            contentClassName="w-[95vw] max-w-md"
                            trigger={
                              <span onClick={() => setEditingId(item.id)}>
                                <EditBtn />
                              </span>
                            }
                          >
                            <FinancialEditForm
                              key={item.id}
                              transaction={{
                                id: item.id,
                                type: item.type,
                                amount: Number(item.amount),
                                debtType: item.debtType,
                                paymentMethod: item.paymentMethod,
                                paymentPurpose: item.paymentPurpose,
                                date: item.date,
                                description: item.description,
                                studentName: `${item.studentEnrollment.student.firstName} ${item.studentEnrollment.student.lastName}`,
                              }}
                              setOpen={(isOpen) => {
                                if (!isOpen) setEditingId(null);
                              }}
                            />
                          </ActionModal>

                          <FinancialDeleteBtn
                            transactionId={item.id}
                            studentName={`${item.studentEnrollment.student.firstName} ${item.studentEnrollment.student.lastName}`}
                            amount={Number(item.amount)}
                          />
                        </div>
                      </TdActions>
                    </Tr>
                  );
                })
              )}
            </Tbody>
          </Table>
        </DataTableLayout>
      </div>
    </div>
  );
}
