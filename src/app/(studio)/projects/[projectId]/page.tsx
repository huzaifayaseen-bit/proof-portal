import { ReviewRoom } from "@/components/review/ReviewRoom";
export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <ReviewRoom key={projectId} projectId={projectId} />;
}
