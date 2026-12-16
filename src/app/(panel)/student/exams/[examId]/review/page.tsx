import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileQuestion,
  ImageIcon,
  XCircle,
} from "lucide-react";
import { getStudentExamReview } from "@/actions/onlineExamActions";
import MathText from "@/components/widgets/MathText";
import RichAnswer from "@/components/widgets/RichAnswer";
import RichContent from "@/components/widgets/RichContent";
import { convertGregorianToJalali } from "@/lib/dateUtils";
import {
  QUESTION_TYPE_LABELS,
  type QuestionTypeValue,
} from "@/lib/questionBank/constants";

type Props = {
  params: Promise<{ examId: string }>;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${convertGregorianToJalali(d)} - ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

export default async function StudentExamReviewPage({ params }: Props) {
  const { examId } = await params;
  const res = await getStudentExamReview(examId);

  return (
    <div className="space-y-4">
      <Link
        href="/student/exams"
        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
      >
        <ArrowRight size={14} />
        بازگشت به آزمون‌ها
      </Link>

      {res.status === "error" ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error}
        </div>
      ) : (
        <>
          <div className="rounded-xl bg-gradient-to-l from-indigo-600 to-indigo-500 p-5 text-white shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold">{res.data.exam.title}</h1>
                <p className="mt-1 text-sm text-indigo-100">
                  {res.data.exam.groupTitle}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-indigo-100">
                  <span className="inline-flex items-center gap-1">
                    <Clock size={13} />
                    پایان آزمون: {formatDateTime(res.data.attempt.submittedAt)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileQuestion size={13} />
                    {res.data.questions.length} سوال
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-white/15 px-4 py-2 text-center">
                <div className="text-[11px] text-indigo-100">نمره شما</div>
                <div className="text-xl font-bold">
                  {res.data.attempt.totalScore !== null
                    ? res.data.attempt.totalScore
                    : "در انتظار تصحیح"}
                </div>
                <div className="text-[10px] text-indigo-100">
                  از {res.data.exam.totalScore}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {res.data.questions.map((q, index) => {
              const answer = q.answer;
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-600">
                        {q.lessonTitle}
                      </span>
                      <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[10px] text-fuchsia-700">
                        {QUESTION_TYPE_LABELS[q.type as QuestionTypeValue] ??
                          q.type}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-600">
                        بارم: {q.score}
                      </span>
                    </div>
                    {answer && answer.isGraded ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        نمره: {answer.score ?? 0} از {q.score}
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                        در انتظار تصحیح
                      </span>
                    )}
                  </div>

                  <RichContent
                    html={q.textHtml}
                    text={q.text}
                    className="whitespace-pre-wrap text-sm leading-7 text-zinc-800"
                  />

                  {q.imageData && !q.textHtml && (
                    <div
                      className="mt-2 inline-flex flex-col items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1"
                      title="تصویر سوال"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={q.imageData}
                        alt="تصویر سوال"
                        draggable={false}
                        className="pointer-events-none h-28 w-auto max-w-[240px] select-none object-contain"
                      />
                      <span className="inline-flex items-center gap-1 text-[9px] text-zinc-500">
                        <ImageIcon size={10} />
                        تصویر سوال
                      </span>
                    </div>
                  )}

                  {q.type === "MULTIPLE_CHOICE" && q.options.length > 0 && (
                    <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, optIndex) => {
                        const isCorrect = q.correctOption === optIndex;
                        const isChosen = answer?.selectedOption === optIndex;
                        const isWrongChoice = isChosen && !isCorrect;
                        return (
                          <div
                            key={optIndex}
                            className={`flex items-center gap-2 rounded-lg border p-2 text-xs ${
                              isCorrect
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : isWrongChoice
                                  ? "border-rose-300 bg-rose-50 text-rose-800"
                                  : isChosen
                                    ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                                    : "border-zinc-200 text-zinc-700"
                            }`}
                          >
                            <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full border border-current text-[10px]">
                              {optIndex + 1}
                            </span>
                            <RichContent
                              as="span"
                              html={q.optionsHtml?.[optIndex]}
                              text={opt}
                              className="flex-1"
                            />
                            {isCorrect && (
                              <CheckCircle2 size={14} className="flex-none" />
                            )}
                            {isWrongChoice && (
                              <XCircle size={14} className="flex-none" />
                            )}
                            {isChosen && (
                              <span className="flex-none text-[9px] font-bold">
                                پاسخ شما
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.type !== "MULTIPLE_CHOICE" && (
                    <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                      <div className="mb-1 text-[11px] font-medium text-zinc-500">
                        پاسخ شما
                      </div>
                      {answer?.textAnswer ? (
                        <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-800">
                          <MathText text={answer.textAnswer} />
                        </p>
                      ) : answer?.imageData ? (
                        <div className="inline-flex flex-col items-center gap-1">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={answer.imageData}
                            alt="پاسخ ارسالی"
                            draggable={false}
                            className="pointer-events-none h-32 w-auto max-w-[260px] select-none rounded border border-zinc-200 object-contain"
                          />
                          <span className="inline-flex items-center gap-1 text-[9px] text-zinc-500">
                            <ImageIcon size={10} />
                            تصویر پاسخ شما
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-400">
                          پاسخی ثبت نشده است.
                        </span>
                      )}
                    </div>
                  )}

                  {(q.answerText || q.answerHtml) && (
                    <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                      <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <BookOpen size={12} />
                        پاسخ تشریحی
                      </div>
                      <RichAnswer
                        html={q.answerHtml}
                        text={q.answerText}
                        className="text-sm text-zinc-800"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
