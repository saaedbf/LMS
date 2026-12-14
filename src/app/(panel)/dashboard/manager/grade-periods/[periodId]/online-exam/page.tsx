import OnlineExamDesigner from "./OnlineExamDesigner";

type Props = {
  params: Promise<{ periodId: string }>;
};

export default async function OnlineExamDesignPage({ params }: Props) {
  const { periodId } = await params;

  return <OnlineExamDesigner gradePeriodId={periodId} />;
}
