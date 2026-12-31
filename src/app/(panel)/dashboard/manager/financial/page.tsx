import {
  getFinancialTransactions,
  getFinancialFilterOptions,
} from "@/actions/financialActions";
import { getCurrentContext } from "@/actions/authActions"; // ⬅️ جدید
import { PAGE_SIZE } from "@/lib/schemas/env";
import { Props } from "@/types/myTypes";
import { redirect } from "next/navigation"; // ⬅️ جدید
import FinancialComp from "./FinancialComp";

export default async function FinancialPage({ searchParams }: Props) {
  const params = await searchParams;

  const page = Number(params.page) || 1;
  const sortField = params.sortField;
  const sortOrder = (params.sortOrder as "asc" | "desc") || "desc";
  const searchField = params.searchField;
  const searchValue = params.searchValue;
  const transactionType = params.type;
  const fromDate = params.fromDate;
  const toDate = params.toDate;
  const category = params.category;
  const purpose = params.purpose;

  // ⬇⬇ گرفتن context
  const context = await getCurrentContext();
  if (!context?.schoolId || !context.academicYearId) {
    redirect("/select-context");
  }

  const [data, filterOptions] = await Promise.all([
    getFinancialTransactions(page, PAGE_SIZE, {
      sortField,
      sortOrder,
      searchField,
      searchValue,
      transactionType,
      fromDate,
      toDate,
      category,
      purpose,
    }),
    getFinancialFilterOptions(),
  ]);

  return (
    <FinancialComp
      listItems={data.items as any}
      totalCount={data.total}
      pageSize={PAGE_SIZE}
      payes={filterOptions.payes || []}
      klasses={filterOptions.klasses || []}
      academicYearId={context.academicYearId} // ⬅️ حالا تعریف شده
    />
  );
}
