import { z } from "zod";
import { email } from "./workspace";
const passphraseField = z.string().trim().min(4).max(72);
export const link = z.strictObject({
  label: z.string().trim().min(1).max(100).default("Client review"),
  expiresInDays: z.int().min(1).max(365).default(7),
  passphrase: passphraseField.optional(),
});
export const change = z
  .strictObject({
    revoked: z.literal(true).optional(),
    downloadsLocked: z.boolean().optional(),
    passphrase: z.union([passphraseField, z.null()]).optional(),
  })
  .refine(
    (v) =>
      v.revoked ||
      v.downloadsLocked !== undefined ||
      v.passphrase !== undefined,
  );
export const unlockInput = z.strictObject({
  passphrase: z.string().min(1).max(72),
});
const coordinate = z.number().min(0).max(1).optional();
const unit = z.number().min(0).max(1);
export const markupDataSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rect"),
    x: unit,
    y: unit,
    w: z.number().gt(0).max(1),
    h: z.number().gt(0).max(1),
  }),
  z.strictObject({
    kind: z.literal("arrow"),
    x1: unit,
    y1: unit,
    x2: unit,
    y2: unit,
  }),
  z.strictObject({
    kind: z.literal("freehand"),
    points: z.array(z.strictObject({ x: unit, y: unit })).min(2).max(250),
  }),
]);
export type MarkupData = z.infer<typeof markupDataSchema>;
const authorName = z.string().trim().min(1).max(80);
const body = z.string().trim().min(1).max(2000);
export const reply = z.strictObject({ authorName, body });
export const studioReply = z.strictObject({ body });
const position = {
  operation: z.uuid().optional(),
  assetVersionId: z.uuid(),
  xPercent: coordinate,
  yPercent: coordinate,
  timestampMs: z.int().min(0).max(2147483647).optional(),
  pageNumber: z.int().min(1).max(50).default(1),
  viewport: z.enum(["desktop", "tablet", "mobile"]).optional(),
  markupKind: z.enum(["pin", "rect", "arrow", "freehand"]).default("pin"),
  markupData: markupDataSchema.optional(),
};
const valid = (v: {
  xPercent?: number | undefined;
  yPercent?: number | undefined;
  timestampMs?: number | undefined;
  markupKind?: "pin" | "rect" | "arrow" | "freehand" | undefined;
  markupData?: MarkupData | undefined;
}) => {
  const spatialOrTime =
    (v.xPercent === undefined) === (v.yPercent === undefined) &&
    (v.timestampMs !== undefined || v.xPercent !== undefined);
  if (!spatialOrTime) return false;
  const kind = v.markupKind ?? "pin";
  if (kind === "pin") return v.markupData === undefined;
  return v.markupData?.kind === kind && v.xPercent !== undefined;
};
export const pin = reply
  .extend({ ...position, authorEmail: email.optional() })
  .refine(valid);
export const studioPin = studioReply
  .extend({
    ...position,
    visibility: z.enum(["public", "internal"]).default("public"),
  })
  .refine(valid);
export const resolution = z
  .strictObject({
    status: z.enum(["open", "resolved"]).optional(),
    assigneeUserId: z.union([z.uuid(), z.null()]).optional(),
    dueDate: z
      .union([z.iso.date(), z.iso.datetime({ offset: true }), z.null()])
      .optional(),
  })
  .refine(
    (v) =>
      v.status !== undefined ||
      v.assigneeUserId !== undefined ||
      v.dueDate !== undefined,
  );
