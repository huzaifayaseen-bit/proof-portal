import Stripe from "stripe";
import { billingEvent, type Checkout, type BillingAdapter } from "./index";
type Prices = Record<Checkout["plan"], Record<Checkout["interval"], string>>;
export function stripeBilling(
  key: string,
  secret: string,
  prices: Prices,
  returnUrl: string,
): BillingAdapter {
  const stripe = new Stripe(key);
  return {
    async checkout({ workspaceId, plan, interval, customerId }) {
      if (!prices[plan][interval]) throw new Error("Missing Stripe price");
      const metadata = {
        workspaceId,
        planTier: plan,
        billingInterval: interval,
      };
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        ...(customerId ? { customer: customerId } : {}),
        metadata,
        subscription_data: { metadata },
        line_items: [{ price: prices[plan][interval], quantity: 1 }],
        success_url: returnUrl,
        cancel_url: returnUrl,
      });
      if (!session.url) throw new Error("Checkout unavailable");
      return session.url;
    },
    async portal(customer) {
      return (
        await stripe.billingPortal.sessions.create({
          customer,
          return_url: returnUrl,
        })
      ).url;
    },
    verify(raw, sig) {
      return billingEvent.parse(
        stripe.webhooks.constructEvent(raw, sig, secret),
      );
    },
  };
}
