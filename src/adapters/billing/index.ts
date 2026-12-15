import { z } from "zod";
export type Checkout = {
  workspaceId: string;
  plan: "solo" | "studio";
  interval: "monthly" | "annual";
  customerId?: string;
};
export const billingEvent = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  data: z.object({ object: z.record(z.string(), z.unknown()) }),
});
export interface BillingAdapter {
  checkout(input: Checkout): Promise<string>;
  portal(customerId: string): Promise<string>;
  verify(raw: string, signature: string): z.infer<typeof billingEvent>;
}
