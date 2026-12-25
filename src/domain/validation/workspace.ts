import { z } from "zod";
import { isSafePublicHttpsUrl } from "./url";
export const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().min(8).max(256);
const studioName = z.string().trim().min(2).max(100);
const defaultWatermarkText = z.string().trim().min(2).max(60);
const title = z.string().trim().min(2).max(140);
const clientName = z.string().trim().min(1).max(120);
const optionalLongText = z.string().trim().max(4000).nullable().optional();
const dueDate = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .nullable()
  .optional();
export const login = z.strictObject({ email, password });
export const register = login.extend({
  name: z.string().trim().min(1).max(120),
  selectedPlan: z.enum(["free", "solo", "studio"]).optional(),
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
    paymentRequired: z.boolean().optional(),
    clientName: clientName.optional(),
    planTier: z.enum(["free", "trial"]).optional(),
  })
  .refine((v) => !!v.initialProjectTitle === !!v.clientName);
export const profile = z
  .strictObject({
    name: studioName,
    defaultWatermarkText,
    brandAccentColor: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, "Enter a hex color like #0F1115.")
      .nullable(),
    hidePoweredByBadge: z.boolean(),
  })
  .partial()
  .refine((v) => !!Object.keys(v).length);
export const role = z.strictObject({ role: z.enum(["admin", "member"]) });
export const invite = role.extend({ email });
const paymentUrl = z
  .string()
  .trim()
  .max(2000)
  .refine(isSafePublicHttpsUrl, "Enter a public https:// payment URL.")
  .nullable()
  .optional();
const paymentAmountLabel = z.string().trim().max(80).nullable().optional();
const paymentInstructions = z.string().trim().max(1000).nullable().optional();
export const project = z.strictObject({
  title,
  clientName,
  clientEmail: email.nullable().optional(),
  brief: optionalLongText,
  agreedDeliverables: optionalLongText,
  dueDate,
  revisionLimit: z.int().positive().max(2147483647).optional(),
  watermarkText: defaultWatermarkText.optional(),
  releaseMode: z.enum(["auto", "manual"]).optional(),
  paymentRequired: z.boolean().optional(),
  paymentUrl,
  paymentAmountLabel,
  paymentInstructions,
});
export const update = project
  .partial()
  .extend({
    downloadsLocked: z.boolean().optional(),
    status: z.enum(["archived", "draft"]).optional(),
    reminderEnabled: z.boolean().optional(),
    reminderIntervalDays: z.int().min(1).max(30).optional(),
    reminderMaxCount: z.int().min(1).max(10).optional(),
    reminderRecipientEmail: email.nullable().optional(),
  })
  .refine((v) => !!Object.keys(v).length);
export const paymentRecord = z.strictObject({
  proofDigest: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  note: z.string().trim().max(500).optional(),
});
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
