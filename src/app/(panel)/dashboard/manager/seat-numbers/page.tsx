import { getExamSeatingSetup } from "@/actions/examSeatingActions";
import ExamSeatingComp from "./ExamSeatingComp";

export const dynamic = "force-dynamic";

export default async function ExamSeatingPage() {
  const setupRes = await getExamSeatingSetup();

  if (setupRes.status === "error") {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {setupRes.error}
        </div>
      </div>
    );
  }

  return <ExamSeatingComp setup={setupRes.data} />;
}
