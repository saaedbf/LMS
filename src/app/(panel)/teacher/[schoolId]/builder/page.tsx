import { notFound } from "next/navigation";
import TeacherExamBuilder from "./TeacherExamBuilder";

type Props = {
  params: Promise<{ schoolId: string }>;
};

export default async function TeacherExamBuilderPage({ params }: Props) {
  const { schoolId: schoolIdStr } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  return <TeacherExamBuilder schoolId={schoolId} />;
}
