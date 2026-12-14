import { notFound } from "next/navigation";
import TeacherExamGrader from "./TeacherExamGrader";

type Props = {
  params: Promise<{ schoolId: string; examId: string }>;
};

export default async function TeacherExamGradingPage({ params }: Props) {
  const { schoolId: schoolIdStr, examId } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  return <TeacherExamGrader schoolId={schoolId} examId={examId} />;
}
