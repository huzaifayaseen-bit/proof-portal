import { Auth } from "@/components/studio/Auth";
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <Auth mode="invite" token={(await params).token} />;
}
