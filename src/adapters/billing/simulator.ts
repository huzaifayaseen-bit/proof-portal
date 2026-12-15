import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { billingEvent, type BillingAdapter, type Checkout } from "./index";
export function simulator(secret: string, returnUrl: string) {
  if (process.env.NODE_ENV === "production" || !secret)
    throw new Error("Simulator disabled");
  const sign = (raw: string) =>
    createHmac("sha256", secret).update(raw).digest("hex");
  const adapter: BillingAdapter = {
    async checkout({ workspaceId, plan, interval }: Checkout) {
      return (
        returnUrl +
        "?" +
        new URLSearchParams({
          workspaceId,
          plan,
          interval,
          simulate: "checkout",
        })
      );
    },
    async portal(customerId) {
      return (
        returnUrl +
        "?" +
        new URLSearchParams({ customerId, simulate: "portal" })
      );
    },
    verify(raw, sig) {
      if (
        !/^[a-f0-9]{64}$/.test(sig) ||
        !timingSafeEqual(Buffer.from(sig), Buffer.from(sign(raw)))
      )
        throw new Error("Invalid signature");
      return billingEvent.parse(JSON.parse(raw));
    },
  };
  return {
    ...adapter,
    event(type: string, object: Record<string, unknown>) {
      const raw = JSON.stringify({
        id: "evt_" + randomUUID(),
        type,
        data: { object },
      });
      return { raw, signature: sign(raw) };
    },
  };
}
