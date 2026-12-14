import { getQuestionBankMeta } from "@/actions/questionBankActions";
import QuestionBankComp from "./QuestionBankComp";
import type { QuestionBankMeta } from "./types";

export default async function QuestionBankPage() {
  const res = await getQuestionBankMeta();

  if (res.status === "error") {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {res.error}
        </div>
      </div>
    );
  }

  return <QuestionBankComp meta={res.data as QuestionBankMeta} />;
}
