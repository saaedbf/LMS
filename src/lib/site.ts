const FALLBACK_SITE_URL = "https://sch7.ir";

function resolveSiteUrl(): string {
  const raw = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BETTER_AUTH_URL ||
    ""
  ).trim();

  if (!raw) return FALLBACK_SITE_URL;

  const normalized = raw.replace(/\/+$/, "");

  // در پروداکشن هرگز آدرس لوکال را در متادیتا و سایت‌مپ منتشر نکن
  if (
    process.env.NODE_ENV === "production" &&
    /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(normalized)
  ) {
    return FALLBACK_SITE_URL;
  }

  return normalized;
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "سامانه مدیریت مدارس";
export const SITE_DESCRIPTION =
  "سامانه جامع مدیریت مدارس، دانش‌آموزان، معلمان، کلاس‌ها، نمرات، حضور و غیاب، امور انضباطی و مالی";
