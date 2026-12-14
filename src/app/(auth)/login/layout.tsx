import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ورود به سامانه",
  description:
    "ورود مدیران، معلمان و دانش‌آموزان به سامانه مدیریت مدارس.",
  alternates: {
    canonical: "/login",
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
