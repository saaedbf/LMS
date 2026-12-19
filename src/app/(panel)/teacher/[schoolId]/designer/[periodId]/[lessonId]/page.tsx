import { notFound } from "next/navigation";
import TeacherExamDesignEditor from "./TeacherExamDesignEditor";

type Props = {
  params: Promise<{ schoolId: string; periodId: string; lessonId: string }>;
};

export default async function TeacherExamDesignEditPage({ params }: Props) {
  const { schoolId: schoolIdStr, periodId, lessonId } = await params;
  const schoolId = Number(schoolIdStr);
  if (isNaN(schoolId)) notFound();

  return (
    <TeacherExamDesignEditor
      schoolId={schoolId}
      periodId={periodId}
      lessonId={lessonId}
    />
  );
}
