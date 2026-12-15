import { parseEnv } from "@/lib/env";
import { simulator } from "./simulator";
import { stripeBilling } from "./stripe";
import { Forbidden } from "@/domain/errors";
export function priceIds(env: ReturnType<typeof parseEnv>) {
  return {
    solo: {
      monthly: env.STRIPE_PRICE_SOLO_MONTHLY!,
      annual: env.STRIPE_PRICE_SOLO_ANNUAL!,
    },
    studio: {
      monthly: env.STRIPE_PRICE_STUDIO_MONTHLY!,
      annual: env.STRIPE_PRICE_STUDIO_ANNUAL!,
    },
  };
}
export function localBilling() {
  const env = parseEnv();
  if (
    env.BILLING_PROVIDER !== "simulator" ||
    process.env.BILLING_PROVIDER !== "simulator" ||
    env.NODE_ENV === "production"
  )
    throw new Forbidden();
  return simulator(
    env.STRIPE_WEBHOOK_SECRET ?? "billing:" + env.TOKEN_SIGNING_SECRET,
    new URL("/settings/billing", env.APP_URL).href,
  );
}
export function provider() {
  const env = parseEnv();
  return env.BILLING_PROVIDER === "stripe"
    ? stripeBilling(
        env.STRIPE_SECRET_KEY!,
        env.STRIPE_WEBHOOK_SECRET!,
        priceIds(env),
        new URL("/settings/billing", env.APP_URL).href,
      )
    : localBilling();
}
