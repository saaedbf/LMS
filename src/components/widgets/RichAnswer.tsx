import MathText from "./MathText";

/**
 * نمایش پاسخ تشریحی: اگر HTML غنی (ایمپورت مونتا) موجود باشد آن را با
 * تصاویر، جدول‌ها و کسرهای واقعی نمایش می‌دهد؛ در غیر این صورت متن ساده
 * را با MathText رندر می‌کند.
 */
export default function RichAnswer({
  html,
  text,
  className,
}: {
  html?: string | null;
  text?: string | null;
  className?: string;
}) {
  if (html && html.trim()) {
    return (
      <div
        dir="rtl"
        className={`monta-answer ${className ?? ""}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  if (!text) return null;

  return (
    <div className={`whitespace-pre-wrap leading-7 ${className ?? ""}`}>
      <MathText text={text} />
    </div>
  );
}
