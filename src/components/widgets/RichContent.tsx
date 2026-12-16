import MathText from "./MathText";

/**
 * نمایش محتوای غنی (صورت سوال، گزینه یا پاسخ).
 * اگر HTML اصلی مونتا موجود باشد با همان استایل مونتا رندر می‌شود؛
 * در غیر این صورت متن ساده با MathText نمایش داده می‌شود.
 */
export default function RichContent({
  html,
  text,
  className,
  as: Tag = "div",
}: {
  html?: string | null;
  text?: string | null;
  className?: string;
  as?: "div" | "span";
}) {
  if (html && html.trim()) {
    return (
      <Tag
        dir="rtl"
        className={`monta-answer monta-rich ${className ?? ""}`.trim()}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <Tag className={className}>
      <MathText text={text ?? ""} />
    </Tag>
  );
}
