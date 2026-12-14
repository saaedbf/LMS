// components/class-course/ClassCourseComp.tsx
"use client";

import React, { useState } from "react";
import TextSearch from "@/components/widgets/Elements/table/TextSearch";
import HeadTr from "@/components/widgets/Elements/table/HeaddTr";
import Table from "@/components/widgets/Elements/table/Table";
import Tbody from "@/components/widgets/Elements/table/Tbody";
import Td from "@/components/widgets/Elements/table/Td";
import Tr from "@/components/widgets/Elements/table/Tr";
import ThActions from "@/components/widgets/Elements/table/ThActions";
import SortableTh from "@/components/widgets/Elements/table/SortableTh";
import TdActions from "@/components/widgets/Elements/table/TdActions";
import DataTableLayout from "@/components/widgets/DataTableLayout";
import Pagination from "@/components/widgets/Pagination";
import TitlePage from "@/components/widgets/TitlePage";
import TeacherSelectModal from "./TeacherSelectModal";
import BackButton from "@/components/widgets/Elements/BackButton";
import ScheduleModal from "./ScheduleModal";
import ViewClassScheduleModal from "./ViewClassScheduleModal";
import { FileSpreadsheet } from "lucide-react";
import { exportToExcel } from "@/lib/utils/exportExcel";
import { getAllClassCoursesForExport } from "@/actions/classCourseActions";
import { toast } from "react-toastify";
type Teacher = {
  id: string;
  firstName: string;
  lastName: string;
  nationalCode: string;
};

type ClassCourseItem = {
  id: string; // "klassId-darsId"
  klassId: string;
  klassTitle: string;
  payeId: number;
  payeTitle: string;
  reshtehTahsiliTitle: string;
  darsPayeReshtehId: string;
  lessonTitle: string;
  units: number;
  classCourseId: string | null;
  teacherId: string | null;
  teacher: Teacher | null;
  hasSchedule: boolean; // ⬅️ این خط اضافه شود
};

type Props = {
  listItems: ClassCourseItem[];
  totalCount: number;
  pageSize: number;
  initialBellCount: number;
};

export default function ClassCourseComp({
  listItems,
  totalCount,
  pageSize,
  initialBellCount,
}: Props) {
  // ذخیره تغییرات محلی برای به‌روزرسانی UI بدون refresh
  const [localChanges, setLocalChanges] = useState<
    Record<string, Teacher | null>
  >({});

  const getTeacher = (item: ClassCourseItem): Teacher | null => {
    if (item.id in localChanges) {
      return localChanges[item.id];
    }
    return item.teacher;
  };

  const handleTeacherChange = (itemId: string, teacher: Teacher | null) => {
    setLocalChanges((prev) => ({ ...prev, [itemId]: teacher }));
  };
  const [exporting, setExporting] = useState(false);

  // ⬇⬇ خروجی اکسل — همه ردیف‌ها (نه فقط صفحه فعلی)
  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const all = await getAllClassCoursesForExport();

      if (!all || all.length === 0) {
        toast.warn("داده‌ای برای خروجی وجود ندارد");
        return;
      }

      const data = all.map((item, idx) => ({
        rowNo: idx + 1,
        payeTitle: item.payeTitle,
        klassTitle: item.klassTitle,
        reshtehTahsiliTitle: item.reshtehTahsiliTitle,
        lessonTitle: item.lessonTitle,
        units: item.units,
        teacherName: item.teacherName ?? "انتخاب نشده",
        teacherNationalCode: item.teacherNationalCode ?? "-",
        hasSchedule: item.hasSchedule ? "دارد" : "ندارد",
      }));

      exportToExcel({
        data,
        fileName: `class-courses-${new Date().toISOString().slice(0, 10)}.xlsx`,
        sheetName: "تخصیص دروس",
        columns: [
          { key: "rowNo", title: "#", width: 6 },
          { key: "payeTitle", title: "پایه", width: 12 },
          { key: "klassTitle", title: "کلاس", width: 18 },
          { key: "reshtehTahsiliTitle", title: "رشته", width: 20 },
          { key: "lessonTitle", title: "درس", width: 20 },
          { key: "units", title: "واحد", width: 8 },
          { key: "teacherName", title: "معلم", width: 25 },
          { key: "teacherNationalCode", title: "کد ملی معلم", width: 15 },
          { key: "hasSchedule", title: "برنامه هفتگی", width: 12 },
        ],
      });

      toast.success(`${all.length} رکورد خروجی گرفته شد`);
    } catch (e) {
      console.error(e);
      toast.error("خطا در ساخت اکسل");
    } finally {
      setExporting(false);
    }
  };
  console.log();
  return (
    <div className="p-2">
      <TitlePage>تخصیص معلم به دروس کلاس‌ها</TitlePage>
      <div className="flex gap-2">
        <BackButton
          href="/dashboard/manager"
          label="بازگشت به پنل مدیریت"
          className="mb-3"
        />
        <div className="">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-100"
          >
            <FileSpreadsheet size={16} />
            خروجی اکسل
          </button>
        </div>
      </div>
      <div className="container mx-auto px-4 py-2">
        <DataTableLayout totalCount={totalCount} pageSize={pageSize}>
          <Table>
            <thead>
              <HeadTr>
                <SortableTh field="paye" sortable title="پایه">
                  <TextSearch field="paye" placeholder="جستجوی پایه..." />
                </SortableTh>

                <SortableTh field="klass" sortable title="کلاس">
                  <TextSearch field="klass" placeholder="جستجوی کلاس..." />
                </SortableTh>

                <SortableTh field="lesson" sortable title="درس">
                  <TextSearch field="lesson" placeholder="جستجوی درس..." />
                </SortableTh>

                <SortableTh field="teacher" sortable title="معلم">
                  <TextSearch field="teacher" placeholder="جستجوی معلم..." />
                </SortableTh>

                <ThActions>عملیات</ThActions>
              </HeadTr>
            </thead>

            <Tbody>
              {listItems.length === 0 ? (
                <Tr>
                  <Td>
                    <div className="py-6 text-center text-gray-500">
                      موردی برای نمایش وجود ندارد.
                    </div>
                  </Td>
                </Tr>
              ) : (
                listItems.map((item) => {
                  const teacher = getTeacher(item);

                  return (
                    <Tr key={item.id}>
                      <Td>
                        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                          {item.payeTitle}
                        </span>
                      </Td>

                      <Td>
                        <div className="flex flex-col">
                          <span className="text-sm text-zinc-800 dark:text-zinc-200">
                            {item.klassTitle}
                          </span>
                          <span className="text-xs text-zinc-500">
                            {item.reshtehTahsiliTitle}
                          </span>
                        </div>
                      </Td>

                      <Td>
                        <div className="flex flex-col">
                          <span className="text-sm text-zinc-800 dark:text-zinc-200">
                            {item.lessonTitle}
                          </span>
                          <span className="text-xs text-zinc-500">
                            {item.units} واحد
                          </span>
                        </div>
                      </Td>

                      <Td>
                        {teacher ? (
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-medium text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                              {teacher.firstName[0]}
                              {teacher.lastName[0]}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                                {teacher.firstName} {teacher.lastName}
                              </div>
                              <div className="text-xs text-zinc-500">
                                {teacher.nationalCode}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-600 dark:text-amber-400">
                            انتخاب نشده
                          </span>
                        )}
                      </Td>

                      <TdActions>
                        <div className="flex items-center justify-center gap-2">
                          <TeacherSelectModal
                            klassId={item.klassId}
                            darsPayeReshtehId={item.darsPayeReshtehId}
                            currentTeacher={teacher}
                            onAssigned={(newTeacher) =>
                              handleTeacherChange(item.id, newTeacher)
                            }
                          />

                          {/* ⬅️ دکمه برنامه هفتگی */}
                          {item.classCourseId && (
                            <ScheduleModal
                              classCourseId={item.classCourseId}
                              lessonTitle={item.lessonTitle}
                              hasSchedule={item.hasSchedule} // ⬅️ این خط اضافه شود
                              bellCount={initialBellCount} // باید از سرور (تنظیمات مدرسه) پاس داده شود
                            />
                          )}
                          {/* ⬅️ دکمه مشاهده برنامه کل کلاس */}
                          <ViewClassScheduleModal
                            klassId={item.klassId}
                            bellCount={initialBellCount}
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

        {/* <Pagination pageSize={pageSize} totalCount={totalCount} /> */}
      </div>
    </div>
  );
}
