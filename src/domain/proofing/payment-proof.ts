import { createHash } from "node:crypto";
import sharp from "sharp";
import { storage } from "@/adapters/storage/provider";
import { ExistingObject, MissingObject } from "@/adapters/storage";
import { AppError, TooLarge } from "@/domain/errors";
import type { Scope } from "@/repositories/project-repo";

export function proofLocation({ workspaceId, projectId }: Scope) {
  return { area: "masters" as const, workspaceId, projectId, file: "payment-proof.jpg" };
}

export function awaitingProof(p: { status: string; paymentRequired: boolean; paymentStatus: string }) {
  return p.status === "approved" && p.paymentRequired && p.paymentStatus === "pending";
}

async function loadProof(s: Scope, statusOnly: boolean) {
  const store = storage();
  const location = proofLocation(s);
  try {
    if (statusOnly && store.open) {
      const response = await store.open(location, "bytes=0-0");
      await response.body?.cancel();
      return new Uint8Array();
    }
    return await store.read(location);
  } catch (error) {
    if (error instanceof MissingObject || (error instanceof Error && error.name === "NoSuchKey")) return null;
    throw error;
  }
}

export async function hasProof(s: Scope) {
  return (await loadProof(s, true)) !== null;
}

export async function readProof(s: Scope) {
  const bytes = await loadProof(s, false);
  return bytes && { bytes, digest: createHash("sha256").update(bytes).digest("hex") };
}

export async function requireProof(s: Scope, digest?: string) {
  const proof = await readProof(s);
  if (!proof || proof.digest !== digest)
    throw new AppError(409, "PROOF_REQUIRED", "Refresh and review the current payment screenshot first.");
  return proof.bytes;
}

export async function screenshot(req: Request) {
  const max = 5 * 1024 * 1024;
  const invalid = new AppError(400, "INVALID_SCREENSHOT", "Choose a valid PNG, JPEG or WebP screenshot up to 5 MB.");
  if (!req.body) throw invalid;
  if (Number(req.headers.get("content-length")) > max) throw new TooLarge();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new TooLarge();
    }
    chunks.push(value);
  }
  try {
    const image = sharp(Buffer.concat(chunks), { limitInputPixels: 16000000 });
    const meta = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1) throw invalid;
    return await image.rotate().resize({ width: 2400, height: 3200, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" }).jpeg({ quality: 90 }).toBuffer();
  } catch {
    throw invalid;
  }
}

export async function saveProof(s: Scope, bytes: Buffer) {
  try {
    await storage().put(proofLocation(s), bytes, "image/jpeg");
  } catch (error) {
    if (error instanceof ExistingObject)
      throw new AppError(409, "PROOF_PENDING", "A screenshot is already waiting for review.");
    throw error;
  }
}
