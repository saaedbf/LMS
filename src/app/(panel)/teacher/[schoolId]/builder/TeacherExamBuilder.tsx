"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  FilePlus2,
  FileQuestion,
  Loader2,
  Printer,
  ScanLine,
  School,
  Users,
} from "lucide-react";
import {
  createTeacherExam,
  getTeacherCreatedExams,
  getTeacherExamBuilderData,
} from "@/actions/examDesignActions";
import DateTimeField from "@/components/exam/DateTimeField";
import QuestionsEditor, {
  makeId,
  totalScoreOfQuestions,
  validateAndBuildQuestionsPayload,
  type EditableQuestion,
} from "@/components/exam/QuestionsEditor";
import QuestionBankPicker, {
  type BankPickedQuestion,
} from "@/components/exam/QuestionBankPicker";
import { mathTextToPlain } from "@/lib/questionBank/formatMathText";
import { convertGregorianToJalali } from "@/lib/dateUtils";

type BuilderClass = {
  klassId: string;
  klassTitle: string;
  reshtehTitle: string;
  studentsCount: number;
};

type BuilderSchool = {
  schoolId: number;
  schoolTitle: string;
  classes: BuilderClass[];
};

type BuilderLesson = {
  darsPayeReshtehId: string;
  title: string;
  payeId: number;
  payeTitle: string;
  reshtehTahsiliId: number;
  reshtehTitle: string;
  schools: BuilderSchool[];
};

type CreatedExam = {
  id: string;
  periodId: string;
  schoolId: number;
  schoolTitle: string;
  title: string;
  klassTitle: string;
  payeTitle: string;
  reshtehTitle: string;
  lessonTitle: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  isActive: boolean;
  questionsCount: number;
  totalScore: number;
  hasSubjective: boolean;
  attemptsCount: number;
  submittedCount: number;
  attempts: {
    id: string;
    studentName: string;
    nationalCode: string;
    submittedAt: string | null;
    totalScore: number | null;
  }[];
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDateTime(iso: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return `${convertGregorianToJalali(d)} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TeacherExamBuilder({ schoolId }: { schoolId: number }) {
  const [lessons, setLessons] = useState<BuilderLesson[]>([]);
  const [createdExams, setCreatedExams] = useState<CreatedExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingCreated, setLoadingCreated] = useState(false);

  const [gradeKey, setGradeKey] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [startAt, setStartAt] = useState<Date | null>(null);
  const [endAt, setEndAt] = useState<Date | null>(null);
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [isActive, setIsActive] = useState(true);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [creating, setCreating] = useState(false);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);

  const loadBuilder = async () => {
    setLoading(true);
    setLoadError(null);
    const res = await getTeacherExamBuilderData(schoolId);
    if (res.status === "error") {
      setLoadError(res.error);
      setLessons([]);
      setLoading(false);
      return;
    }
    setLessons(res.data.lessons as BuilderLesson[]);
    setLoading(false);
  };

  const loadCreated = async () => {
    setLoadingCreated(true);
    try {
      const res = await getTeacherCreatedExams(schoolId);
      if (res.status === "success") {
        setCreatedExams(res.data.items as CreatedExam[]);
      } else {
        toast.error(res.error);
      }
    } catch {
      // ignore
    } finally {
      setLoadingCreated(false);
    }
  };

  useEffect(() => {
    loadBuilder();
    loadCreated();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  const grades = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lessons) {
      const key = `${l.payeId}|${l.reshtehTahsiliId}`;
      if (!map.has(key)) {
        map.set(
          key,
          `${l.payeTitle}${l.reshtehTitle ? ` - ${l.reshtehTitle}` : ""}`,
        );
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [lessons]);

  const filteredLessons = useMemo(() => {
    if (!gradeKey) return [];
    const [payeId, reshtehId] = gradeKey.split("|").map(Number);
    return lessons.filter(
      (l) => l.payeId === payeId && l.reshtehTahsiliId === reshtehId,
    );
  }, [lessons, gradeKey]);

  const selectedLesson = useMemo(
    () => lessons.find((l) => l.darsPayeReshtehId === lessonId) ?? null,
    [lessons, lessonId],
  );

  const selectedClassSet = useMemo(
    () => new Set(selectedClassIds),
    [selectedClassIds],
  );

  const toggleClass = (klassId: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(klassId)
        ? prev.filter((id) => id !== klassId)
        : [...prev, klassId],
    );
  };

  const toggleSchool = (school: BuilderSchool) => {
    const ids = school.classes.map((c) => c.klassId);
    const allSelected = ids.every((id) => selectedClassSet.has(id));
    setSelectedClassIds((prev) => {
      if (allSelected) {
        return prev.filter((id) => !ids.includes(id));
      }
      return Array.from(new Set([...prev, ...ids]));
    });
  };

  const handleGradeChange = (value: string) => {
    setGradeKey(value);
    setLessonId("");
    setSelectedClassIds([]);
    setQuestions([]);
    setBankPickerOpen(false);
  };

  const handleLessonChange = (value: string) => {
    setLessonId(value);
    setSelectedClassIds([]);
    setQuestions([]);
    setBankPickerOpen(false);
  };

  const addQuestionsFromBank = (
    lessonId: string,
    picked: BankPickedQuestion[],
    score: number,
  ) => {
    setQuestions((prev) => [
      ...prev,
      ...picked.map((q) => ({
        tempId: makeId(),
        darsPayeReshtehId: lessonId,
        type: q.type,
        text: mathTextToPlain(q.text),
        textHtml: q.textHtml ?? null,
        options:
          Array.isArray(q.options) && q.options.length > 0
            ? q.options.map((option) => mathTextToPlain(option))
            : ["", "", "", ""],
        optionsHtml:
          Array.isArray(q.optionsHtml) && q.optionsHtml.length > 0
            ? q.optionsHtml
            : null,
        correctOption: q.correctOption,
        imageData: q.imageData,
        answerText: q.answerText,
        answerHtml: q.answerHtml ?? null,
        score,
      })),
    ]);
    toast.success(`${picked.length} سوال از بانک اضافه شد.`);
  };

  const resetForm = () => {
    setSelectedClassIds([]);
    setStartAt(null);
    setEndAt(null);
    setDurationMinutes("30");
    setIsActive(true);
    setQuestions([]);
  };

  const handleCreate = async () => {
    if (!selectedLesson) {
      toast.error("ابتدا پایه و درس را انتخاب کنید.");
      return;
    }
    if (selectedClassIds.length === 0) {
      toast.error("حداقل یک کلاس را انتخاب کنید.");
      return;
    }
    if (!startAt || !endAt) {
      toast.error("تاریخ و ساعت شروع و پایان آزمون را مشخص کنید.");
      return;
    }
    if (startAt >= endAt) {
      toast.error("تاریخ شروع باید قبل از تاریخ پایان باشد.");
      return;
    }
    const duration = Number(durationMinutes);
    if (!Number.isInteger(duration) || duration <= 0) {
      toast.error("مدت آزمون باید عددی صحیح و بزرگ‌تر از صفر باشد.");
      return;
    }
    let payloadQuestions;
    try {
      payloadQuestions = validateAndBuildQuestionsPayload(questions);
    } catch (err: any) {
      toast.error(err?.message || "خطا در اعتبارسنجی سوالات");
      return;
    }

    setCreating(true);
    try {
      const res = await createTeacherExam(schoolId, {
        darsPayeReshtehId: selectedLesson.darsPayeReshtehId,
        klassIds: selectedClassIds,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        durationMinutes: duration,
        isActive,
        questions: payloadQuestions,
      });
      if (res.status === "error") {
        toast.error(res.error);
        return;
      }
      toast.success(
        `آزمون برای ${res.data.created} کلاس با موفقیت ایجاد شد و برای دانش‌آموزان نمایش داده می‌شود.`,
      );
      resetForm();
      await loadCreated();
    } catch (err: any) {
      toast.error(err?.message || "خطا در ایجاد آزمون");
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-zinc-500">
        <Loader2 size={18} className="animate-spin" />
        در حال بارگذاری...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-3">
        <Link
          href={`/teacher/${schoolId}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <ArrowRight size={16} />
          بازگشت به پنل معلم
        </Link>
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {loadError}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href={`/teacher/${schoolId}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <ArrowRight size={16} />
        بازگشت به پنل معلم
      </Link>

      <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-sky-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <FilePlus2 size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">آزمون‌ساز معلم</h1>
            <p className="mt-1 text-sm text-indigo-100">
              ساخت آزمون آنلاین مستقل برای کلاس‌ها و دروس خودتان
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-zinc-800">
          <FilePlus2 size={17} className="text-indigo-600" />
          ایجاد آزمون جدید
        </h2>

        {lessons.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs leading-6 text-zinc-500">
            در سال تحصیلی جاری درسی برای شما تخصیص داده نشده است. برای ساخت
            آزمون باید مدیر مدرسه درس و کلاس به شما اختصاص دهد.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  پایه و رشته <span className="text-rose-500">*</span>
                </label>
                <select
                  value={gradeKey}
                  onChange={(e) => handleGradeChange(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white p-2 text-xs"
                >
                  <option value="">انتخاب پایه و رشته...</option>
                  {grades.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  درس <span className="text-rose-500">*</span>
                </label>
                <select
                  value={lessonId}
                  disabled={!gradeKey}
                  onChange={(e) => handleLessonChange(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white p-2 text-xs disabled:bg-zinc-50 disabled:text-zinc-400"
                >
                  <option value="">
                    {gradeKey ? "انتخاب درس..." : "ابتدا پایه را انتخاب کنید"}
                  </option>
                  {filteredLessons.map((l) => (
                    <option
                      key={l.darsPayeReshtehId}
                      value={l.darsPayeReshtehId}
                    >
                      {l.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedLesson && (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-zinc-600">
                    انتخاب کلاس‌ها (درخت مدارس و کلاس‌ها){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-zinc-500">
                    {selectedClassIds.length} کلاس انتخاب‌شده
                  </span>
                </div>
                <div className="space-y-2">
                  {selectedLesson.schools.map((school) => {
                    const ids = school.classes.map((c) => c.klassId);
                    const allSelected =
                      ids.length > 0 && ids.every((id) => selectedClassSet.has(id));
                    const someSelected = ids.some((id) =>
                      selectedClassSet.has(id),
                    );
                    return (
                      <div
                        key={school.schoolId}
                        className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-3"
                      >
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-700">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someSelected && !allSelected;
                            }}
                            onChange={() => toggleSchool(school)}
                            className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
                          />
                          <School size={14} className="text-indigo-600" />
                          {school.schoolTitle}
                          <span className="text-[10px] font-normal text-zinc-400">
                            ({school.classes.length} کلاس)
                          </span>
                        </label>

                        <div className="mt-2 grid grid-cols-1 gap-1.5 pr-6 sm:grid-cols-2">
                          {school.classes.map((klass) => (
                            <label
                              key={klass.klassId}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                                selectedClassSet.has(klass.klassId)
                                  ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                                  : "border-zinc-200 bg-white text-zinc-700"
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={selectedClassSet.has(klass.klassId)}
                                  onChange={() => toggleClass(klass.klassId)}
                                  className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
                                />
                                <span>
                                  {klass.klassTitle}
                                  {klass.reshtehTitle && (
                                    <span className="mr-1 text-[10px] text-zinc-400">
                                      ({klass.reshtehTitle})
                                    </span>
                                  )}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                                <Users size={11} />
                                {klass.studentsCount}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-zinc-200 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-zinc-700">
                  زمان‌بندی آزمون
                </h3>
                <label className="flex items-center gap-2 text-xs text-zinc-600">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
                  />
                  آزمون فعال باشد
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <DateTimeField
                  label="تاریخ و ساعت شروع"
                  value={startAt}
                  onChange={setStartAt}
                  required
                />
                <DateTimeField
                  label="تاریخ و ساعت پایان"
                  value={endAt}
                  onChange={setEndAt}
                  required
                />
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600">
                    مدت آزمون (دقیقه)
                  </label>
                  <div className="flex items-center gap-2 rounded-lg border border-zinc-300 p-2">
                    <Clock size={14} className="text-zinc-400" />
                    <input
                      type="number"
                      min={1}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                      className="w-full border-0 bg-transparent text-xs outline-none"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 p-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-zinc-700">
                  سوالات آزمون
                </h3>
                {selectedLesson && (
                  <button
                    type="button"
                    onClick={() => setBankPickerOpen(true)}
                    disabled={creating}
                    className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300 bg-white px-3 py-1.5 text-xs font-medium text-fuchsia-700 hover:bg-fuchsia-50 disabled:opacity-50"
                  >
                    <BookOpen size={14} />
                    افزودن از بانک سوال
                  </button>
                )}
              </div>
              {selectedLesson ? (
                <QuestionsEditor
                  lessonId={selectedLesson.darsPayeReshtehId}
                  questions={questions}
                  onChange={setQuestions}
                  disabled={creating}
                />
              ) : (
                <p className="py-4 text-center text-xs text-zinc-400">
                  ابتدا درس را انتخاب کنید تا بتوانید سوال اضافه کنید.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-zinc-500">
                {questions.length} سوال • مجموع بارم:{" "}
                {totalScoreOfQuestions(questions)}
              </div>
              <button
                type="button"
                onClick={handleCreate}
                disabled={creating || !selectedLesson}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <FilePlus2 size={16} />
                )}
                {creating
                  ? "در حال ایجاد..."
                  : `ایجاد آزمون برای ${selectedClassIds.length} کلاس`}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-800">
            <FileQuestion size={17} className="text-emerald-600" />
            آزمون‌های ایجادشده توسط من
          </h2>
          <button
            type="button"
            onClick={loadCreated}
            disabled={loadingCreated}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
          >
            {loadingCreated && <Loader2 size={13} className="animate-spin" />}
            به‌روزرسانی
          </button>
        </div>

        {createdExams.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
            هنوز آزمونی توسط شما ایجاد نشده است.
          </div>
        ) : (
          <div className="space-y-3">
            {createdExams.map((exam) => (
              <div
                key={exam.id}
                className="rounded-xl border border-zinc-200 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-800">
                      {exam.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      {exam.schoolTitle} • {exam.payeTitle}
                      {exam.reshtehTitle ? ` - ${exam.reshtehTitle}` : ""} •
                      کلاس {exam.klassTitle}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      exam.isActive
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    {exam.isActive ? "فعال" : "غیرفعال"}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock size={12} />
                    {formatDateTime(exam.startAt)} تا{" "}
                    {formatDateTime(exam.endAt)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} />
                    {exam.durationMinutes} دقیقه
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileQuestion size={12} />
                    {exam.questionsCount} سوال • بارم {exam.totalScore}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users size={12} />
                    {exam.attemptsCount} شرکت‌کننده ({exam.submittedCount} ثبت
                    نهایی)
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/teacher/${exam.schoolId}/exams/${exam.id}/print`}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                  >
                    <Printer size={13} />
                    چاپ برگه / پاسخ‌برگ
                  </Link>
                  <Link
                    href={`/teacher/${exam.schoolId}/exams/${exam.id}/scan`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    <ScanLine size={13} />
                    اسکن پاسخ‌برگ‌ها
                  </Link>
                  <Link
                    href={`/teacher/${exam.schoolId}/exams/${exam.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <CheckCircle2 size={13} />
                    مشاهده و تصحیح
                  </Link>
                </div>

                {exam.attempts.length > 0 && (
                  <details className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50/60">
                    <summary className="flex cursor-pointer items-center gap-1 px-3 py-2 text-xs font-medium text-zinc-700">
                      <ChevronDown size={14} />
                      نتایج دانش‌آموزان ({exam.attempts.length})
                    </summary>
                    <div className="overflow-x-auto border-t border-zinc-200 bg-white p-2">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-zinc-200 text-right text-zinc-500">
                            <th className="py-1.5 pl-3">دانش‌آموز</th>
                            <th className="py-1.5 pl-3">کد ملی</th>
                            <th className="py-1.5 pl-3">زمان ثبت</th>
                            <th className="py-1.5 pl-3">نمره</th>
                          </tr>
                        </thead>
                        <tbody>
                          {exam.attempts.map((a) => (
                            <tr
                              key={a.id}
                              className="border-b border-zinc-100 last:border-0"
                            >
                              <td className="py-1.5 pl-3 font-medium text-zinc-800">
                                {a.studentName}
                              </td>
                              <td className="py-1.5 pl-3 text-zinc-600" dir="ltr">
                                {a.nationalCode}
                              </td>
                              <td className="py-1.5 pl-3 text-zinc-600">
                                {a.submittedAt
                                  ? formatDateTime(a.submittedAt)
                                  : "در حال آزمون"}
                              </td>
                              <td className="py-1.5 pl-3 font-bold text-indigo-700">
                                {a.totalScore !== null ? a.totalScore : "-"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {bankPickerOpen && selectedLesson && (
        <QuestionBankPicker
          lessonId={selectedLesson.darsPayeReshtehId}
          lessonTitle={selectedLesson.title}
          onClose={() => setBankPickerOpen(false)}
          onAdd={(picked, score) =>
            addQuestionsFromBank(
              selectedLesson.darsPayeReshtehId,
              picked,
              score,
            )
          }
        />
      )}
    </div>
  );
}
