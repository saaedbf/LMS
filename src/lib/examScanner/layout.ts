/**
 * چیدمان مشترک برگه پاسخ A4 بین چاپ و اسکنر سمت کلاینت.
 * تمام مختصات بر حسب میلی‌متر از گوشه بالا-چپ برگه A4 (۲۱۰×۲۹۷) است.
 */

export const ANSWER_SHEET_PAGE = {
  width: 210,
  height: 297,
};

export const ANSWER_SHEET_FIDUCIALS = [
  { key: "TL" as const, cx: 12, cy: 12, size: 8 },
  { key: "TR" as const, cx: 198, cy: 12, size: 8 },
  { key: "BL" as const, cx: 12, cy: 281, size: 8 },
  { key: "BR" as const, cx: 198, cy: 281, size: 8 },
];

/** جایگاه QR شناسایی در بالای صفحه A4 (میلی‌متر). */
export const ANSWER_SHEET_QR = {
  x: 166,
  y: 7.5,
  width: 24,
  height: 24,
  padding: 1,
};

/** جایگاه بارکد خطی نسخه‌های قبلی؛ فقط برای خواندن برگه‌های قدیمی نگه داشته شده است. */
export const ANSWER_SHEET_BARCODE = {
  x: 24,
  y: 8,
  width: 162,
  height: 15,
};

export const ANSWER_SHEET_GRID = {
  columns: 4,
  rows: 25,
  perPage: 100,
  firstColumnX: 13,
  columnGap: 46,
  firstRowY: 62,
  rowHeight: 8.5,
  questionNumberOffset: 1.5,
  firstBubbleOffset: 9,
  optionGap: 6.3,
  bubbleRadius: 2.1,
};

export type BubbleTarget = {
  globalIndex: number; // 0-based index در کل آزمون
  questionNumber: number; // 1-based
  optionIndex: number; // 0..3
  x: number;
  y: number;
  r: number;
};

export type AnswerSheetLayout = {
  page: number; // 0-based
  pageCount: number;
  totalQuestions: number;
  bubbles: BubbleTarget[];
  questionLabels: { questionNumber: number; x: number; y: number }[];
};

export function getAnswerSheetPageCount(questionCount: number) {
  return Math.max(
    1,
    Math.ceil(Math.max(1, questionCount) / ANSWER_SHEET_GRID.perPage),
  );
}

export function buildAnswerSheetLayout(
  questionCount: number,
  pageIndex: number,
): AnswerSheetLayout {
  const perPage = ANSWER_SHEET_GRID.perPage;
  const pageCount = getAnswerSheetPageCount(questionCount);
  const safePage = Math.max(0, Math.min(pageIndex, pageCount - 1));
  const start = safePage * perPage;
  const end = Math.min(questionCount, start + perPage);

  const bubbles: BubbleTarget[] = [];
  const questionLabels: { questionNumber: number; x: number; y: number }[] =
    [];

  for (let globalIndex = start; globalIndex < end; globalIndex++) {
    const local = globalIndex - start;
    const column = Math.floor(local / ANSWER_SHEET_GRID.rows);
    const row = local % ANSWER_SHEET_GRID.rows;
    const colX =
      ANSWER_SHEET_GRID.firstColumnX +
      column * ANSWER_SHEET_GRID.columnGap;
    const y =
      ANSWER_SHEET_GRID.firstRowY + row * ANSWER_SHEET_GRID.rowHeight;

    questionLabels.push({
      questionNumber: globalIndex + 1,
      x: colX + ANSWER_SHEET_GRID.questionNumberOffset,
      y: y + 1,
    });

    for (let opt = 0; opt < 4; opt++) {
      bubbles.push({
        globalIndex,
        questionNumber: globalIndex + 1,
        optionIndex: opt,
        x: colX + ANSWER_SHEET_GRID.firstBubbleOffset + opt * ANSWER_SHEET_GRID.optionGap,
        y,
        r: ANSWER_SHEET_GRID.bubbleRadius,
      });
    }
  }

  return {
    page: safePage,
    pageCount,
    totalQuestions: questionCount,
    bubbles,
    questionLabels,
  };
}
