import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import sharp from "sharp";
import type { z } from "zod";
import { database, type Tx, type DB } from "@/db/runtime";
import { watermarkPresets as presets, projects, workspaces } from "@/db/schema";
import {
  plans,
  type Tier,
  assertWorkspaceWriteActive,
} from "@/domain/billing/entitlements";
import type { Studio } from "@/domain/auth/session";
import {
  renderSettings,
  fallback,
  type RenderSettings,
  type presetInput,
  type selection,
  type WatermarkLibrary,
} from "@/domain/validation/watermark";
import { requireWorkspaceRole } from "@/domain/rbac/permissions";
import { AppError, Conflict } from "@/domain/errors";
import { found } from "@/lib/route";
import { readLogo, storage } from "@/adapters/storage/provider";
import { overlay, type Mark } from "@/adapters/media/overlay";
import { lockWrite, subscription } from "./subscription-repo";
import { projectWhere } from "./project-repo";

function branding(tier: Tier) {
  if (!plans[tier].customWatermark)
    throw new AppError(
      403,
      "PLAN_LIMIT",
      "Custom watermark presets require Studio.",
    );
}
function manager(s: Studio) {
  requireWorkspaceRole(s.role, "editWorkspace");
}
const logoLocation = (workspaceId: string, id: string) => ({
  area: "logos" as const,
  workspaceId,
  projectId: id,
  file: "logo.png",
});
const where = (workspaceId: string, id: string) =>
  and(eq(presets.workspaceId, workspaceId), eq(presets.id, id));
async function readPreset(db: DB | Tx, workspaceId: string, id: string) {
  return renderSettings.parse(
    found((await db.select().from(presets).where(where(workspaceId, id)))[0])
      .settings,
  );
}
export async function effectiveMark(
  tx: Tx,
  p: typeof projects.$inferSelect,
  tier: Tier,
) {
  const w = found(
    (
      await tx.select().from(workspaces).where(eq(workspaces.id, p.workspaceId))
    )[0],
  );
  if (!plans[tier].customWatermark) return fallback(w.name.slice(0, 60));
  const id = p.watermarkPresetId ?? w.defaultPresetId;
  return id
    ? readPreset(tx, p.workspaceId, id)
    : fallback(p.watermarkText ?? w.defaultWatermarkText);
}
export async function loadMark(
  workspaceId: string,
  settings: RenderSettings,
): Promise<Mark> {
  if (settings.style !== "logo") return { settings };
  return {
    settings,
    logo: Buffer.from(
      await readLogo(logoLocation(workspaceId, settings.logoId)),
    ),
  };
}
export async function library(s: Studio): Promise<WatermarkLibrary> {
  const db = await database(),
    enabled =
      plans[(await subscription(s.workspaceId)).planTier].customWatermark;
  const w = found(
    (
      await db.select().from(workspaces).where(eq(workspaces.id, s.workspaceId))
    )[0],
  );
  const rows = enabled
    ? await db
        .select()
        .from(presets)
        .where(eq(presets.workspaceId, s.workspaceId))
        .orderBy(asc(presets.name))
    : [];
  return {
    enabled,
    canManage: s.role !== "member",
    label: enabled ? w.defaultWatermarkText : w.name.slice(0, 60),
    defaultId: enabled ? w.defaultPresetId : null,
    presets: rows.map((r) => ({
      name: r.name,
      id: r.id,
      settings: renderSettings.parse(r.settings),
    })),
  };
}
export async function choosePreset(
  s: Studio,
  { presetId, projectId }: z.infer<typeof selection>,
) {
  manager(s);
  const { workspaceId } = s;
  return (await database()).transaction(async (tx) => {
    branding(await lockWrite(tx, workspaceId));
    if (presetId) await readPreset(tx, workspaceId, presetId);
    if (projectId) {
      const scope = projectWhere({ workspaceId, projectId });
      const p = found(
        (await tx.select().from(projects).where(scope).for("update"))[0],
      );
      if (["approved", "archived"].includes(p.status)) throw new Conflict();
      await tx
        .update(projects)
        .set({ watermarkPresetId: presetId })
        .where(scope);
    } else
      await tx
        .update(workspaces)
        .set({ defaultPresetId: presetId })
        .where(eq(workspaces.id, workspaceId));
    return { presetId };
  });
}
async function normalizeLogo(file: File) {
  try {
    if (file.size > 2 * 1024 ** 2) throw Error();
    const image = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 8000000,
    });
    if ((await image.metadata()).format !== "png") throw Error();
    const png = await image
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .ensureAlpha()
      .png()
      .toBuffer();
    if (!(await sharp(png).stats()).channels[3]?.max) throw Error();
    return png;
  } catch {
    throw new AppError(
      400,
      "LOGO",
      "Choose a visible PNG logo under 2 MB and 8 megapixels.",
    );
  }
}
export async function editPreset(
  s: Studio,
  input: z.infer<typeof presetInput>,
  file: File | null,
  sample: boolean,
) {
  manager(s);
  const { workspaceId } = s;
  const billing = await subscription(workspaceId);
  branding(billing.planTier);
  assertWorkspaceWriteActive(billing);
  const db = await database();
  const previous = input.id
    ? await readPreset(db, workspaceId, input.id)
    : null;
  const logo =
    input.settings.style === "logo" && file ? await normalizeLogo(file) : null;
  const settings: RenderSettings =
    input.settings.style === "logo"
      ? {
          ...input.settings,
          logoId: logo
            ? randomUUID()
            : found(previous?.style === "logo" ? previous.logoId : null),
        }
      : input.settings;
  if (sample) {
    const bytes = await overlay(
      960,
      600,
      logo ? { settings, logo } : await loadMark(workspaceId, settings),
    );
    return { image: bytes.toString("base64") };
  }
  const location =
    logo && settings.style === "logo"
      ? logoLocation(workspaceId, settings.logoId)
      : null;
  if (location && logo) await storage().put(location, logo, "image/png");
  try {
    return await db.transaction(async (tx) => {
      branding(await lockWrite(tx, workspaceId));
      const values = { name: input.name, settings, workspaceId };
      const rows = input.id
        ? await tx
            .update(presets)
            .set(values)
            .where(where(workspaceId, input.id))
            .returning()
        : await tx.insert(presets).values(values).returning();
      return { id: found(rows[0]).id };
    });
  } catch (e) {
    if (location) await storage().delete(location);
    throw e;
  }
}
