import DelegationManager from "./DelegationManager";

type Props = {
  params: Promise<{ periodId: string }>;
};

export default async function DelegationPage({ params }: Props) {
  const { periodId } = await params;

  return <DelegationManager gradePeriodId={periodId} />;
}
