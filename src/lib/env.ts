import { z } from "zod";
const required = z.string().min(1);
const config = z
  .object({
    APP_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
    DATABASE_URL: z
      .string()
      .regex(/^(pglite|postgresql?):\/\/.+/, "Provide a PostgreSQL connection URL"),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(10).default(3),
    TOKEN_SIGNING_SECRET: z.string().regex(/^(?:[a-fA-F0-9]{2}){32,}$/),
    VIDEO_MAX_SECONDS: z.coerce.number().int().min(1).max(3600).default(120),
    REALTIME_PROVIDER: z.enum(["memory", "supabase"]).default("memory"),
    SUPABASE_REALTIME_URL: z.url({ protocol: /^https$/ }).optional(),
    SUPABASE_REALTIME_SERVICE_ROLE_KEY: required.optional(),
    STORAGE_PROVIDER: z.enum(["local", "s3", "supabase"]).default("local"),
    SUPABASE_STORAGE_URL: z.url({ protocol: /^https$/ }).optional(),
    SUPABASE_STORAGE_SECRET_KEY: required.optional(),
    S3_BUCKET: required.optional(),
    S3_REGION: required.optional(),
    S3_ENDPOINT: z.url().optional(),
    S3_ACCESS_KEY_ID: required.optional(),
    S3_SECRET_ACCESS_KEY: required.optional(),
    EMAIL_PROVIDER: z.enum(["outbox", "resend"]).default("outbox"),
    RESEND_API_KEY: required.optional(),
    EMAIL_FROM: z.email().optional(),
    // Test checkout is opt-in, including on a local development server.
    BILLING_PROVIDER: z.enum(["simulator", "stripe"]).optional(),
    STRIPE_SECRET_KEY: required.optional(),
    STRIPE_PRICE_SOLO_MONTHLY: required.optional(),
    STRIPE_PRICE_SOLO_ANNUAL: required.optional(),
    STRIPE_PRICE_STUDIO_MONTHLY: required.optional(),
    STRIPE_PRICE_STUDIO_ANNUAL: required.optional(),
    STRIPE_WEBHOOK_SECRET: required.optional(),
    CRON_SECRET: z.string().min(16).optional(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
  })
  .superRefine((v, c) => {
    const check = (ok: unknown, message: string) => {
      if (!ok) c.addIssue({ code: "custom", message });
    };
    if (v.REALTIME_PROVIDER === "supabase")
      check(v.SUPABASE_REALTIME_URL && v.SUPABASE_REALTIME_SERVICE_ROLE_KEY, "Missing Supabase Realtime settings");
    if (v.STORAGE_PROVIDER === "s3")
      check(v.S3_BUCKET && v.S3_REGION, "Missing S3 settings");
    if (v.STORAGE_PROVIDER === "supabase")
      check(v.SUPABASE_STORAGE_URL && v.SUPABASE_STORAGE_SECRET_KEY?.startsWith("sb_secret_"), "Missing Supabase Storage settings");
    if (Boolean(v.S3_ACCESS_KEY_ID) !== Boolean(v.S3_SECRET_ACCESS_KEY))
      c.addIssue({
        code: "custom",
        message: "Provide both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY",
      });
    if (v.EMAIL_PROVIDER === "resend")
      check(v.EMAIL_FROM && v.RESEND_API_KEY, "Missing Resend settings");
    if (v.BILLING_PROVIDER === "stripe")
      check(
        v.STRIPE_SECRET_KEY && v.STRIPE_WEBHOOK_SECRET,
        "Missing Stripe settings",
      );
    else
      check(v.NODE_ENV !== "production", "Production billing requires Stripe");
  });
export const parseEnv = (input: unknown = process.env) => config.parse(input);
