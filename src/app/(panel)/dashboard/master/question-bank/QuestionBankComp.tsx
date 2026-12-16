"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Filter,
  ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import TitlePage from "@/components/widgets/TitlePage";
import BackButton from "@/components/widgets/Elements/BackButton";
import {
  deleteQuestionBankItem,
  deleteQuestionBankItems,
  listQuestionBankItems,
} from "@/actions/questionBankActions";
import {
  DIFFICULTY_BADGE_CLASSES,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type QuestionDifficultyValue,
  type QuestionTypeValue,
} from "@/lib/questionBank/constants";
import RichContent from "@/components/widgets/RichContent";
import RichAnswer from "@/components/widgets/RichAnswer";
import type { BankItem, QuestionBankMeta } from "./types";
import QuestionBankForm from "./QuestionBankForm";
import QuestionBankImport from "./QuestionBankImport";

const PAGE_SIZE = 20;

type Filters = {
  payeId: number | "";
  lessonId: string;
  chapter: string;
  difficulty: string;
  type: string;
  search: string;
};

const EMPTY_FILTERS: Filters = {
  payeId: "",
  lessonId: "",
  chapter: "",
  difficulty: "",
  type: "",
  search: "",
};

const SOURCE_LABELS: Record<string, string> = {
  manual: "دستی",
  monta: "مونتا",
  excel: "اکسل",
};

export default function QuestionBankComp({ meta }: { meta: QuestionBankMeta }) {
  const [tab, setTab] = useState<"list" | "import">("list");
  const [draftFilters, setDraftFilters] = useState<Filters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(EMPTY_FILTERS);
  const [items, setItems] = useState<BankItem[]>([]);
  const [chapters, setChapters] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BankItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BankItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const lessonsForPaye = useMemo(() => {
    if (!draftFilters.payeId) return meta.lessons;
    return meta.lessons.filter((l) => l.payeId === draftFilters.payeId);
  }, [meta.lessons, draftFilters.payeId]);

  const load = useCallback(
    async (nextPage = page, filters = appliedFilters) => {
      setLoading(true);
      try {
        const res = await listQuestionBankItems({
          darsPayeReshtehId: filters.lessonId || null,
          payeId: filters.payeId || null,
          chapter: filters.chapter || null,
          difficulty: filters.difficulty || null,
          type: filters.type || null,
          search: filters.search || null,
          page: nextPage,
          pageSize: PAGE_SIZE,
        });
        if (res.status === "error") {
          toast.error(res.error);
          setItems([]);
          setTotal(0);
          return;
        }
        setItems(res.data.items as BankItem[]);
        setTotal(res.data.total);
        setPage(res.data.page);
        setChapters(res.data.chapters);
      } catch (err: any) {
        toast.error(err?.message || "خطا در دریافت سوالات");
      } finally {
        setLoading(false);
      }
    },
    [appliedFilters, page],
  );

  useEffect(() => {
    load(1, EMPTY_FILTERS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyFilters() {
    const next = { ...draftFilters };
    setAppliedFilters(next);
    setPage(1);
    load(1, next);
  }

  function resetFilters() {
    setDraftFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(1);
    load(1, EMPTY_FILTERS);
  }

  function changePaye(value: string) {
    const payeId = value ? Number(value) : "";
    setDraftFilters((prev) => {
      const stillValid =
        !payeId ||
        meta.lessons.some((l) => l.id === prev.lessonId && l.payeId === payeId);
      return {
        ...prev,
        payeId,
        lessonId: stillValid ? prev.lessonId : "",
      };
    });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteQuestionBankItem(deleteTarget.id);
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success("سوال از بانک حذف شد.");
      setDeleteTarget(null);
      load(page, appliedFilters);
    } catch (err: any) {
      toast.error(err?.message || "خطا در حذف سوال");
    } finally {
      setDeleting(false);
    }
  }

  async function handleBulkDelete() {
    if (items.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await deleteQuestionBankItems(items.map((item) => item.id));
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${res.data.count.toLocaleString("fa-IR")} سوال از این صفحه حذف شد.`,
      );
      setBulkDeleteOpen(false);
      const nextTotal = Math.max(0, total - res.data.count);
      const nextPage = Math.min(
        page,
        Math.max(1, Math.ceil(nextTotal / PAGE_SIZE)),
      );
      load(nextPage, appliedFilters);
    } catch (err: any) {
      toast.error(err?.message || "خطا در حذف گروهی سوالات");
    } finally {
      setBulkDeleting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeFilterCount = [
    appliedFilters.payeId,
    appliedFilters.lessonId,
    appliedFilters.chapter,
    appliedFilters.difficulty,
    appliedFilters.type,
    appliedFilters.search,
  ].filter(Boolean).length;

  return (
    <div className="space-y-4 p-2">
      <TitlePage>بانک سوال</TitlePage>
      <BackButton
        href="/dashboard/master"
        label="بازگشت به پنل مدیریت کل"
        className="mb-2"
      />

      <div className="rounded-2xl bg-gradient-to-l from-fuchsia-600 to-purple-600 p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
              <BookMarked size={26} />
            </div>
            <div>
              <h1 className="text-lg font-bold sm:text-xl">بانک سوال</h1>
              <p className="mt-1 text-xs text-fuchsia-100 sm:text-sm">
                سوالات را دستی یا گروهی ثبت کنید تا در طراحی آزمون آنلاین قابل
                استفاده باشند.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-fuchsia-700 shadow hover:bg-fuchsia-50"
          >
            <Plus size={16} />
            افزودن سوال
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("list")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === "list"
              ? "bg-fuchsia-600 text-white"
              : "border border-zinc-300 bg-white text-zinc-700"
          }`}
        >
          <BookMarked size={15} />
          لیست سوالات
        </button>
        <button
          type="button"
          onClick={() => setTab("import")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            tab === "import"
              ? "bg-emerald-600 text-white"
              : "border border-zinc-300 bg-white text-zinc-700"
          }`}
        >
          <Upload size={15} />
          ورود گروهی
        </button>
      </div>

      {tab === "import" ? (
        <QuestionBankImport
          meta={meta}
          onImported={() => load(1, appliedFilters)}
        />
      ) : (
        <>
          <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-zinc-700">
              <Filter size={15} className="text-fuchsia-600" />
              فیلترها
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[10px] text-fuchsia-700">
                  {activeFilterCount} فعال
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  پایه
                </label>
                <select
                  value={draftFilters.payeId}
                  onChange={(e) => changePaye(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                >
                  <option value="">همه پایه‌ها</option>
                  {meta.payes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  درس
                </label>
                <select
                  value={draftFilters.lessonId}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      lessonId: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                >
                  <option value="">همه درس‌ها</option>
                  {lessonsForPaye.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title} — {l.payeTitle} ({l.reshtehTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  فصل
                </label>
                <select
                  value={draftFilters.chapter}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      chapter: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                  disabled={chapters.length === 0}
                >
                  <option value="">همه فصل‌ها</option>
                  {chapters.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  سطح دشواری
                </label>
                <select
                  value={draftFilters.difficulty}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      difficulty: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                >
                  <option value="">همه سطوح</option>
                  {(
                    Object.keys(DIFFICULTY_LABELS) as QuestionDifficultyValue[]
                  ).map((d) => (
                    <option key={d} value={d}>
                      {DIFFICULTY_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  نوع سوال
                </label>
                <select
                  value={draftFilters.type}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      type: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-zinc-300 p-2 text-sm"
                >
                  <option value="">همه انواع</option>
                  {(
                    Object.keys(QUESTION_TYPE_LABELS) as QuestionTypeValue[]
                  ).map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  جستجو در متن
                </label>
                <div className="flex items-center gap-1 rounded-lg border border-zinc-300 px-2">
                  <Search size={14} className="text-zinc-400" />
                  <input
                    value={draftFilters.search}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        search: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") applyFilters();
                    }}
                    className="w-full border-0 bg-transparent p-2 text-sm outline-none"
                    placeholder="عبارت مورد نظر..."
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applyFilters}
                className="inline-flex items-center gap-2 rounded-lg bg-fuchsia-600 px-4 py-2 text-xs font-medium text-white hover:bg-fuchsia-700"
              >
                <Filter size={13} />
                اعمال فیلتر
              </button>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50"
              >
                <X size={13} />
                پاک کردن
              </button>
              <button
                type="button"
                onClick={() => load(page, appliedFilters)}
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50"
                title="به‌روزرسانی"
              >
                <RefreshCw size={13} />
                به‌روزرسانی
              </button>
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={loading || items.length === 0}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                title="حذف همه سوالات نمایش‌داده‌شده در این صفحه"
              >
                <Trash2 size={13} />
                حذف سوالات این صفحه ({items.length.toLocaleString("fa-IR")})
              </button>
              <span className="mr-auto text-xs text-zinc-500">
                {total.toLocaleString("fa-IR")} سوال
              </span>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white p-10 text-sm text-zinc-500">
              <Loader2 size={18} className="animate-spin" />
              در حال بارگذاری...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500">
              سوالی با این فیلترها پیدا نشد.
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-fuchsia-600 px-4 py-2 text-xs font-medium text-white hover:bg-fuchsia-700"
                >
                  <Plus size={13} />
                  افزودن اولین سوال
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item, index) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px]">
                    <span className="rounded-full bg-zinc-100 px-2 py-1 text-zinc-600">
                      #{total === 0 ? 0 : (page - 1) * PAGE_SIZE + index + 1}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2 py-1 text-indigo-700">
                      {item.lessonTitle} — {item.payeTitle}
                    </span>
                    {item.sourceLessonTitle && (
                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">
                        {item.sourceLessonTitle}
                      </span>
                    )}
                    {item.chapter && (
                      <span className="rounded-full bg-purple-50 px-2 py-1 text-purple-700">
                        {item.chapter}
                      </span>
                    )}
                    {item.subtitle && (
                      <span className="rounded-full bg-sky-50 px-2 py-1 text-sky-700">
                        {item.subtitle}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-1 font-medium ${DIFFICULTY_BADGE_CLASSES[item.difficulty]}`}
                    >
                      {DIFFICULTY_LABELS[item.difficulty]}
                    </span>
                    <span className="rounded-full bg-zinc-100 px-2 py-1 text-zinc-600">
                      {QUESTION_TYPE_LABELS[item.type]}
                    </span>
                    <span className="rounded-full bg-zinc-50 px-2 py-1 text-zinc-500">
                      منبع: {SOURCE_LABELS[item.source] ?? item.source}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <div className="flex-1">
                      <RichContent
                        html={item.textHtml}
                        text={item.text}
                        className="whitespace-pre-wrap text-sm leading-7 text-zinc-800"
                      />

                      {item.type === "MULTIPLE_CHOICE" &&
                        item.options.length > 0 && (
                          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {item.options.map((opt, optIndex) => (
                              <div
                                key={optIndex}
                                className={`flex items-center gap-2 rounded-lg border p-2 text-xs ${
                                  item.correctOption === optIndex
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                    : "border-zinc-200 text-zinc-700"
                                }`}
                              >
                                <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full border border-current text-[10px]">
                                  {optIndex + 1}
                                </span>
                                <RichContent
                                  as="span"
                                  html={item.optionsHtml?.[optIndex]}
                                  text={opt}
                                  className="flex-1"
                                />
                                {item.correctOption === optIndex && (
                                  <span className="text-[10px] font-bold">
                                    صحیح
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                    </div>

                    {item.imageData && !item.textHtml && (
                      <div
                        className="flex flex-none flex-col items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1"
                        title="تصویر سوال"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageData}
                          alt="تصویر سوال"
                          draggable={false}
                          className="pointer-events-none h-20 w-auto max-w-[160px] select-none object-contain"
                        />
                        <span className="inline-flex items-center gap-1 text-[9px] text-zinc-500">
                          <ImageIcon size={10} />
                          تصویر سوال
                        </span>
                      </div>
                    )}
                  </div>

                  {(item.answerText || item.answerHtml) && (
                    <details className="mt-2 rounded-lg border border-fuchsia-100 bg-fuchsia-50/50 p-2 text-xs text-zinc-700">
                      <summary className="cursor-pointer select-none font-medium text-fuchsia-700">
                        پاسخ تشریحی
                      </summary>
                      <RichAnswer
                        html={item.answerHtml}
                        text={item.answerText}
                        className="mt-1 text-xs"
                      />
                    </details>
                  )}

                  <div className="mt-3 flex justify-end gap-2 border-t border-zinc-100 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setFormOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50"
                    >
                      <Pencil size={13} />
                      ویرایش
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 size={13} />
                      حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => load(page - 1, appliedFilters)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
              >
                <ChevronRight size={13} />
                قبلی
              </button>
              <span className="text-xs text-zinc-500">
                صفحه {page.toLocaleString("fa-IR")} از{" "}
                {totalPages.toLocaleString("fa-IR")}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => load(page + 1, appliedFilters)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
              >
                بعدی
                <ChevronLeft size={13} />
              </button>
            </div>
          )}

          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[11px] leading-6 text-zinc-600">
            سوالات این بانک بر اساس «درس دقیق» ذخیره می‌شوند؛ هنگام طراحی آزمون
            آنلاین، فقط سوالات همان درس قابل انتخاب است. فیلتر فصل و سطح دشواری
            هم در طراحی آزمون در دسترس است.
          </div>
        </>
      )}

      {formOpen && (
        <QuestionBankForm
          meta={meta}
          item={editingItem}
          onClose={() => {
            setFormOpen(false);
            setEditingItem(null);
          }}
          onSaved={() => load(page, appliedFilters)}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-zinc-800">
              حذف سوال از بانک
            </h3>
            <p className="mt-2 line-clamp-3 text-xs leading-6 text-zinc-600">
              {deleteTarget.text}
            </p>
            <p className="mt-2 text-[11px] text-rose-600">
              این سوال از لیست بانک حذف می‌شود؛ آزمون‌های قبلی تغییری نمی‌کنند.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-xs text-zinc-700 hover:bg-zinc-50"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 size={13} className="animate-spin" />}
                حذف
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-700">
              <Trash2 size={18} />
              <h3 className="text-sm font-bold">
                حذف گروهی سوالات این صفحه
              </h3>
            </div>
            <p className="mt-3 text-xs leading-6 text-zinc-700">
              همهٔ{" "}
              <strong className="text-rose-700">
                {items.length.toLocaleString("fa-IR")} سوال
              </strong>{" "}
              نمایش‌داده‌شده در صفحهٔ {page.toLocaleString("fa-IR")} از بانک
              سوال حذف می‌شوند.
            </p>
            <p className="mt-2 text-[11px] leading-6 text-rose-600">
              این سوالات از لیست بانک حذف می‌شوند؛ آزمون‌های قبلی تغییری
              نمی‌کنند و این عملیات قابل بازگشت نیست.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                disabled={bulkDeleting}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={bulkDeleting || items.length === 0}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {bulkDeleting && (
                  <Loader2 size={13} className="animate-spin" />
                )}
                حذف {items.length.toLocaleString("fa-IR")} سوال
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
