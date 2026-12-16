import type { Metadata, Viewport } from "next";

import "./globals.css";
import "./monta-rich-answer.css";
import { Providers } from "@/components/Providers";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | مدیریت هوشمند آموزشی`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "مدیریت مدارس",
    "نرم‌افزار مدیریت مدرسه",
    "سامانه آموزشی",
    "مدیریت دانش‌آموزان",
    "مدیریت معلمان",
    "ثبت نمرات",
    "حضور و غیاب",
    "امور مالی مدارس",
    "LMS",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    siteName: SITE_NAME,
    url: "/",
    title: `${SITE_NAME} | مدیریت هوشمند آموزشی`,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: SITE_NAME,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} | مدیریت هوشمند آموزشی`,
    description: SITE_DESCRIPTION,
    images: ["/og.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#312e81",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa-IR" dir="rtl">
      <body className="font-Iransans text-slate-800 bg-slate-100">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
