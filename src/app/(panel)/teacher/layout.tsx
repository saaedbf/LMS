// app/(panel)/teacher/layout.tsx
import React, { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentContext } from "@/actions/authActions";
import { getTeacherDesignAssignments } from "@/actions/examDesignActions";
import { getTeacherOnlineExams } from "@/actions/onlineExamActions";
import TeacherHeader from "./TeacherHeader";

// صفحات پنل معلم خصوصی هستند و نباید در نتایج جست‌وجو ایندکس شوند
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function TeacherLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { user, context } = await getCurrentContext();

  if (!user) {
    redirect("/login");
  }

  if (user.isActive === false) {
    redirect("/login?error=account_disabled");
  }

  // ⬅️ اگر معلم به هر دلیلی نقش دیگری داشت، به پنل خودش برود
  if (context && context.role !== "TEACHER") {
    if (context.role === "MANAGER" || context.role === "DEPUTY")
      redirect("/dashboard");
    if (context.role === "STUDENT") redirect("/student");
  }

  // ⬅️ نکته مهم: اگر context وجود نداشت (معلم هنوز مدرسه انتخاب نکرده)،
  // به select-context ریدایرکت نمی‌کنیم تا خودش از لیست انتخاب کند.

  let hasDelegatedDesign = false;
  let hasGradingExams = false;
  if (context) {
    const [designRes, examsRes] = await Promise.all([
      getTeacherDesignAssignments(context.schoolId),
      getTeacherOnlineExams(context.schoolId),
    ]);
    hasDelegatedDesign =
      designRes.status === "success" && designRes.data.items.length > 0;
    hasGradingExams =
      examsRes.status === "success" && examsRes.data.items.length > 0;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* هدر فقط اگر مدرسه انتخاب شده باشد نمایش داده می‌شود */}
      {context && (
        <TeacherHeader
          schoolId={context.schoolId}
          schoolName={context.school.title}
          year={context.academicYear.title}
          userName={
            user.name || `${user.firstName || ""} ${user.lastName || ""}`.trim()
          }
          hasDelegatedDesign={hasDelegatedDesign}
          hasGradingExams={hasGradingExams}
        />
      )}
      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
