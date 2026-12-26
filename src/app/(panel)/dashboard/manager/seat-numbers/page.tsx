import {
  getExamRooms,
  getExamSeatingSetup,
} from "@/actions/examSeatingActions";
import ExamSeatingComp from "./ExamSeatingComp";

export const dynamic = "force-dynamic";

export default async function ExamSeatingPage() {
  const [setupRes, roomsRes] = await Promise.all([
    getExamSeatingSetup(),
    getExamRooms(),
  ]);

  if (setupRes.status === "error") {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {setupRes.error}
        </div>
      </div>
    );
  }

  if (roomsRes.status === "error") {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
          {roomsRes.error}
        </div>
      </div>
    );
  }

  return (
    <ExamSeatingComp setup={setupRes.data} initialRooms={roomsRes.data} />
  );
}
