"use client";

import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  FileText,
  Printer,
  ScanLine,
  Users,
} from "lucide-react";
import ExamSheetPrint from "@/components/exam/ExamSheetPrint";
import ExamBookletPrint from "@/components/exam/ExamBookletPrint";
import AnswerSheetsPrint from "@/components/exam/AnswerSheetsPrint";
import type { PrintQuestion } from "@/components/exam/types";

type PrintData = {
  exam: {
    id: string;
    mode: "COLLECTIVE" | "SEPARATE";
    startAt: string;
    endAt: string;
    durationMinutes: number;
    isActive: boolean;
    periodId: string;
    periodTitle: string;
    schoolId: number;
    schoolTitle: string;
    payeId: number | null;
    payeTitle: string;
    reshtehTahsiliId: number | null;
    reshtehTitle: string;
    klassId: string | null;
    klassTitle: string;
    lessonId: string | null;
    lessonTitle: string;
    createdByTeacherId: string | null;
    designerTeacherId: string | null;
  };
  lessons: {
    id: string;
    title: string;
    questions: (PrintQuestion & { id: string })[];
  }[];
  questions: (PrintQuestion & { id: string })[];
  students: {
    enrollmentId: string;
    studentName: string;
    nationalCode: string;
    klassId: string;
    klassTitle: string;
  }[];
};

export default function PrintCenter({
  data,
  scanHref,
}: {
  data: PrintData;
  scanHref?: string;
}) {
  const { exam, lessons, questions, students } = data;
  const [printLessonId, setPrintLessonId] = useState<string | "all" | null>(
    null,
  );
  const [bookletOpen, setBookletOpen] = useState(false);
  const [answersOpen, setAnswersOpen] = useState(false);

  const gradeTitle = `${exam.payeTitle}${exam.reshtehTitle ? ` - ${exam.reshtehTitle}` : ""}`;
  const answerSheetExamTitle =
    exam.mode === "COLLECTIVE"
      ? `${exam.payeTitle}${exam.reshtehTitle ? ` - ${exam.reshtehTitle}` : ""}`
      : `${exam.klassTitle}${exam.lessonTitle ? ` - ${exam.lessonTitle}` : ""}`;

  const activeSheetLesson =
    printLessonId && printLessonId !== "all"
      ? lessons.find((l) => l.id === printLessonId) ?? null
      : null;
  const sheetQuestions = activeSheetLesson
    ? activeSheetLesson.questions
    : questions;
  const sheetLessonTitle =
    activeSheetLesson?.title ||
    exam.lessonTitle ||
    (lessons.length === 1 ? lessons[0].title : "آزمون مجموعه‌ای");

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-2">
      <button
        type="button"
        onClick={() => window.history.back()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <ArrowRight size={16} />
        بازگشت
      </button>

      <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-violet-500 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20">
            <Printer size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold">چاپ برگه آزمون و پاسخ‌برگ</h1>
            <p className="mt-1 text-sm text-indigo-100">
              {exam.schoolTitle} • {exam.periodTitle} • {exam.payeTitle}
              {exam.reshtehTitle ? ` - ${exam.reshtehTitle}` : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <FileText size={24} />
          </div>
          <h2 className="mt-3 text-sm font-bold text-zinc-800">
            برگه آزمون A4
          </h2>
          <p className="mt-1 flex-1 text-xs leading-6 text-zinc-500">
            برگه سوالات با سربرگ نام مدرسه، نام درس، پایه، تاریخ و ساعت آزمون
            برای چاپ روی کاغذ A4.
          </p>
          <button
            type="button"
            onClick={() => setPrintLessonId("all")}
            disabled={questions.length === 0}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Printer size={14} />
            چاپ برگه آزمون
          </button>
          {lessons.length > 1 && (
            <div className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3">
              <div className="text-[11px] text-zinc-500">
                چاپ برگه هر درس به صورت جداگانه:
              </div>
              {lessons.map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setPrintLessonId(lesson.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] text-zinc-700 hover:border-indigo-300 hover:bg-indigo-50"
                >
                  <span className="truncate">{lesson.title}</span>
                  <span className="flex-none text-zinc-400">
                    {lesson.questions.length} سوال
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-fuchsia-50 text-fuchsia-600">
            <BookOpen size={24} />
          </div>
          <h2 className="mt-3 text-sm font-bold text-zinc-800">
            دفترچه آزمون A4
          </h2>
          <p className="mt-1 flex-1 text-xs leading-6 text-zinc-500">
            جلد رنگی دفترچه با مشخصات و راهنمای آزمون و سپس برگه سوالات هر درس
            به ترتیب تعیین‌شده در طراحی.
          </p>
          <button
            type="button"
            onClick={() => setBookletOpen(true)}
            disabled={questions.length === 0}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-fuchsia-600 px-4 py-2 text-xs font-medium text-white hover:bg-fuchsia-700 disabled:opacity-50"
          >
            <Printer size={14} />
            چاپ دفترچه آزمون
          </button>
        </div>

        <div className="flex flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Users size={24} />
          </div>
          <h2 className="mt-3 text-sm font-bold text-zinc-800">
            پاسخ‌برگ‌های A4
          </h2>
          <p className="mt-1 flex-1 text-xs leading-6 text-zinc-500">
            برای هر دانش‌آموز پاسخ‌برگ A4 با بارکد، اطلاعات آزمون و حباب‌های ۱ تا
            ۴ برای هر سوال چاپ می‌شود. ({students.length} دانش‌آموز •{" "}
            {questions.length} سوال)
          </p>
          <button
            type="button"
            onClick={() => setAnswersOpen(true)}
            disabled={students.length === 0 || questions.length === 0}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Printer size={14} />
            چاپ پاسخ‌برگ‌ها ({students.length})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
        <span className="flex items-center gap-2">
          <ScanLine size={16} />
          پس از برگزاری آزمون و تکمیل پاسخ‌برگ‌ها، تصاویر آن‌ها را در صفحه اسکن
          بارگذاری و به صورت خودکار تصحیح کنید.
        </span>
        <a
          href={scanHref ?? `/scan/${exam.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
        >
          <ScanLine size={14} />
          رفتن به اسکن پاسخ‌برگ‌ها
        </a>
      </div>

      {printLessonId && (
        <ExamSheetPrint
          onClose={() => setPrintLessonId(null)}
          schoolTitle={exam.schoolTitle}
          lessonTitle={sheetLessonTitle}
          gradeTitle={
            exam.mode === "SEPARATE" && exam.klassTitle
              ? `${gradeTitle} - ${exam.klassTitle}`
              : gradeTitle
          }
          startAt={exam.startAt}
          endAt={exam.endAt}
          durationMinutes={exam.durationMinutes}
          periodTitle={exam.periodTitle}
          questions={sheetQuestions}
        />
      )}

      {bookletOpen && (
        <ExamBookletPrint
          onClose={() => setBookletOpen(false)}
          schoolTitle={exam.schoolTitle}
          periodTitle={exam.periodTitle}
          payeTitle={exam.payeTitle}
          reshtehTitle={exam.reshtehTitle}
          startAt={exam.startAt}
          endAt={exam.endAt}
          durationMinutes={exam.durationMinutes}
          lessons={lessons.map((l) => ({
            id: l.id,
            title: l.title,
            questions: l.questions,
          }))}
        />
      )}

      {answersOpen && (
        <AnswerSheetsPrint
          onClose={() => setAnswersOpen(false)}
          examId={exam.id}
          examTitle={answerSheetExamTitle}
          schoolTitle={exam.schoolTitle}
          startAt={exam.startAt}
          endAt={exam.endAt}
          questionCount={questions.length}
          students={students}
        />
      )}
    </div>
  );
}
