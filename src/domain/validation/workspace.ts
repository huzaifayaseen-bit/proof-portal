import { z } from "zod";
export const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().min(8).max(256);
const studioName = z.string().trim().min(2).max(100);
const defaultWatermarkText = z.string().trim().min(2).max(60);
const title = z.string().trim().min(2).max(140);
const clientName = z.string().trim().min(1).max(120);
export const login = z.strictObject({ email, password });
export const register = login.extend({
  name: z.string().trim().min(1).max(120),
  selectedPlan: z.enum(["solo", "studio"]).optional(),
  interval: z.enum(["monthly", "annual"]).optional(),
});
export const forgot = z.strictObject({ email });
export const token = z.strictObject({ token: z.string().min(1).max(2048) });
export const reset = token.extend({ newPassword: password });
export const onboarding = z
  .strictObject({
    studioName,
    defaultWatermarkText: defaultWatermarkText.optional(),
    initialProjectTitle: title.optional(),
    clientName: clientName.optional(),
  })
  .refine((v) => !!v.initialProjectTitle === !!v.clientName);
export const profile = z
  .strictObject({ name: studioName, defaultWatermarkText })
  .partial()
  .refine((v) => !!Object.keys(v).length);
export const role = z.strictObject({ role: z.enum(["admin", "member"]) });
export const invite = role.extend({ email });
export const project = z.strictObject({
  title,
  clientName,
  clientEmail: email.nullable().optional(),
  revisionLimit: z.int().positive().max(2147483647).optional(),
  watermarkText: defaultWatermarkText.optional(),
});
export const update = project
  .partial()
  .extend({
    downloadsLocked: z.boolean().optional(),
    status: z.enum(["archived", "draft"]).optional(),
  })
  .refine((v) => !!Object.keys(v).length);
export const filters = z.strictObject({
  status: z
    .enum([
      "draft",
      "in_review",
      "changes_requested",
      "revision_limit_reached",
      "approved",
      "archived",
    ])
    .optional(),
  search: z.string().max(140).optional(),
});
export const switchTo = z.strictObject({ workspaceId: z.uuid() });
