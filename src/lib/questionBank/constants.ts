export const QUESTION_DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;
export type QuestionDifficultyValue = (typeof QUESTION_DIFFICULTIES)[number];

export const DIFFICULTY_LABELS: Record<QuestionDifficultyValue, string> = {
  EASY: "آسان",
  MEDIUM: "متوسط",
  HARD: "سخت",
};

export const DIFFICULTY_BADGE_CLASSES: Record<QuestionDifficultyValue, string> = {
  EASY: "bg-emerald-100 text-emerald-700",
  MEDIUM: "bg-amber-100 text-amber-700",
  HARD: "bg-rose-100 text-rose-700",
};

export const QUESTION_TYPE_LABELS = {
  MULTIPLE_CHOICE: "چند گزینه‌ای",
  FILL_BLANK: "جای خالی",
  DESCRIPTIVE: "تشریحی",
  PHOTO: "آپلود عکس",
} as const;

export type QuestionTypeValue = keyof typeof QUESTION_TYPE_LABELS;

export function difficultyFromLabel(value: string | null | undefined) {
  const v = (value ?? "").trim().toLowerCase();
  if (!v) return "MEDIUM" as QuestionDifficultyValue;
  if (v === "easy" || v.includes("آسان") || v.includes("ساده")) return "EASY";
  if (
    v === "hard" ||
    v.includes("سخت") ||
    v.includes("دشوار") ||
    v.includes("very hard")
  ) {
    return "HARD";
  }
  return "MEDIUM";
}

export function questionTypeFromLabel(value: string | null | undefined) {
  const v = (value ?? "").trim().toLowerCase();
  if (v.includes("جای") || v === "fill_blank" || v.includes("blank")) {
    return "FILL_BLANK" as QuestionTypeValue;
  }
  if (v.includes("تشریح") || v === "descriptive") {
    return "DESCRIPTIVE" as QuestionTypeValue;
  }
  if (v.includes("عکس") || v.includes("تصویر") || v === "photo") {
    return "PHOTO" as QuestionTypeValue;
  }
  return "MULTIPLE_CHOICE" as QuestionTypeValue;
}
