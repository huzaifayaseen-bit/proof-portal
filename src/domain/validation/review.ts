import { z } from "zod";
import { email } from "./workspace";
export const link = z.strictObject({
  label: z.string().trim().min(1).max(100).default("Client review"),
  expiresInDays: z.int().min(1).max(365).default(7),
});
export const change = z
  .strictObject({
    revoked: z.literal(true).optional(),
    downloadsLocked: z.boolean().optional(),
  })
  .refine((v) => v.revoked || v.downloadsLocked !== undefined);
const coordinate = z.number().min(0).max(1).optional();
const authorName = z.string().trim().min(1).max(80);
const body = z.string().trim().min(1).max(2000);
export const reply = z.strictObject({ authorName, body });
export const studioReply = z.strictObject({ body });
const position = {
  assetVersionId: z.uuid(),
  xPercent: coordinate,
  yPercent: coordinate,
  timestampMs: z.int().min(0).max(2147483647).optional(),
};
const valid = (v: {
  xPercent?: number | undefined;
  yPercent?: number | undefined;
  timestampMs?: number | undefined;
}) =>
  (v.xPercent === undefined) === (v.yPercent === undefined) &&
  (v.timestampMs !== undefined || v.xPercent !== undefined);
export const pin = reply
  .extend({ ...position, authorEmail: email.optional() })
  .refine(valid);
export const studioPin = studioReply.extend(position).refine(valid);
export const resolution = z.strictObject({
  status: z.enum(["open", "resolved"]),
});
