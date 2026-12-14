import StudentExamRunner from "./StudentExamRunner";

type Props = {
  params: Promise<{ examId: string }>;
};

export default async function StudentExamPage({ params }: Props) {
  const { examId } = await params;

  return <StudentExamRunner examId={examId} />;
}
