// app/(panel)/dashboard/layout.tsx
import React, { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Header from "@/components/layout/header/Header";
import NewAside from "@/components/layout/aside/NewAside";
import { getCurrentContext } from "@/actions/authActions";

// صفحات پنل خصوصی هستند و نباید در نتایج جست‌وجو ایندکس شوند
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ManagerLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { user, context, isMaster, permissions } = await getCurrentContext();

  if (!user) {
    redirect("/login");
  }

  if (user.isActive === false) {
    redirect("/login?error=account_disabled");
  }

  if (!isMaster && !context) {
    redirect("/select-context");
  }

  // ⬅️ اگر معلم یا دانش‌آموز است، به پنل خودش برود
  if (context?.role === "TEACHER") {
    redirect("/teacher");
  }

  if (context?.role === "STUDENT") {
    redirect("/student");
  }

  return (
    <div className="flex h-screen">
      <NewAside
        user={user}
        role={context?.role ?? null}
        permissions={permissions}
      />

      <main className="flex-1 overflow-y-auto">
        <Header
          schoolName={isMaster ? "پنل مدیریت کل" : context!.school.title}
          year={isMaster ? "-" : context!.academicYear.title}
        />
        <div className="p-4">{children}</div>
      </main>
    </div>
  );
}
