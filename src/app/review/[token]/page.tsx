import { ReviewRoom } from "@/components/review/ReviewRoom";
import { ErrorBoundary } from "@/components/ui";
export const metadata = {
  title: "Client review | Proof Portal",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <main className="portal">
      <strong className="brand">Proof Portal</strong>
      <ErrorBoundary>
        <ReviewRoom key={token} token={token} />
      </ErrorBoundary>
    </main>
  );
}
