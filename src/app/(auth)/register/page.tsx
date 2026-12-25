import { Auth } from "@/components/studio/Auth";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const value = query.invite;
  return (
    <Auth
      mode="register"
      token={typeof value === "string" ? value : ""}
      plan={
        query.plan === "free" ||
        query.plan === "solo" ||
        query.plan === "studio"
          ? query.plan
          : ""
      }
      interval={query.interval === "annual" ? "annual" : "monthly"}
    />
  );
}
