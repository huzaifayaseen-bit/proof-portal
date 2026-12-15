import { Auth } from "@/components/studio/Auth";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const value = query.token;
  return (
    <Auth
      mode="reset-password"
      token={typeof value === "string" ? value : ""}
      plan={query.plan === "solo" || query.plan === "studio" ? query.plan : ""}
      interval={query.interval === "annual" ? "annual" : "monthly"}
    />
  );
}
