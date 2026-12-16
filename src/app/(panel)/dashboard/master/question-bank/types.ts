export type BankPaye = {
  id: number;
  title: string;
};

export type BankLesson = {
  id: string;
  title: string;
  payeId: number;
  payeTitle: string;
  reshtehTahsiliId: number;
  reshtehTitle: string;
};

export type QuestionBankMeta = {
  payes: BankPaye[];
  lessons: BankLesson[];
};

export type BankItem = {
  id: string;
  text: string;
  textHtml: string | null;
  options: string[];
  optionsHtml: string[];
  correctOption: number | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  type: "MULTIPLE_CHOICE" | "FILL_BLANK" | "DESCRIPTIVE" | "PHOTO";
  chapter: string | null;
  subtitle: string | null;
  sourceLessonTitle: string | null;
  imageData: string | null;
  answerText: string | null;
  answerHtml: string | null;
  source: string;
  createdAt: string;
  lessonId: string;
  lessonTitle: string;
  payeTitle: string;
  reshtehTitle: string;
};
