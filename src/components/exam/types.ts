export type PrintQuestionType =
  | "MULTIPLE_CHOICE"
  | "FILL_BLANK"
  | "DESCRIPTIVE"
  | "PHOTO";

export type PrintQuestion = {
  id?: string;
  darsPayeReshtehId?: string;
  lessonTitle?: string;
  type: PrintQuestionType;
  text: string;
  textHtml?: string | null;
  options: string[];
  optionsHtml?: string[] | null;
  imageData?: string | null;
  answerText?: string | null;
  answerHtml?: string | null;
  score: number;
  order?: number;
};
