import { z } from "zod";
const required = z.string().min(1);
const config = z
  .object({
    APP_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
    DATABASE_URL: z
      .string()
      .regex(/^(pglite|postgresql?):\/\/.+/)
      .default("pglite://.data/pg"),
    TOKEN_SIGNING_SECRET: z.string().regex(/^(?:[a-fA-F0-9]{2}){32,}$/),
    STORAGE_PROVIDER: z.enum(["local", "s3"]).default("local"),
    S3_BUCKET: required.optional(),
    S3_REGION: required.optional(),
    S3_ENDPOINT: z.url().optional(),
    EMAIL_PROVIDER: z.enum(["outbox", "resend"]).default("outbox"),
    RESEND_API_KEY: required.optional(),
    EMAIL_FROM: z.email().optional(),
    BILLING_PROVIDER: z.enum(["simulator", "stripe"]).default("simulator"),
    STRIPE_SECRET_KEY: required.optional(),
    STRIPE_PRICE_SOLO_MONTHLY: required.optional(),
    STRIPE_PRICE_SOLO_ANNUAL: required.optional(),
    STRIPE_PRICE_STUDIO_MONTHLY: required.optional(),
    STRIPE_PRICE_STUDIO_ANNUAL: required.optional(),
    STRIPE_WEBHOOK_SECRET: required.optional(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  })
  .superRefine((v, c) => {
    const check = (ok: unknown, message: string) => {
      if (!ok) c.addIssue({ code: "custom", message });
    };
    if (v.STORAGE_PROVIDER === "s3")
      check(v.S3_BUCKET && v.S3_REGION, "Missing S3 settings");
    if (v.EMAIL_PROVIDER === "resend")
      check(v.EMAIL_FROM && v.RESEND_API_KEY, "Missing Resend settings");
    if (v.BILLING_PROVIDER === "stripe")
      check(
        v.STRIPE_SECRET_KEY && v.STRIPE_WEBHOOK_SECRET,
        "Missing Stripe settings",
      );
    else check(v.NODE_ENV !== "production", "Simulator is development only");
  });
export const parseEnv = (input: unknown = process.env) => config.parse(input);
