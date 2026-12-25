import { uploadResponse } from "@/lib/proof-upload";
import { route, id, json } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { upload } from "@/domain/validation/asset";
import { InvalidInput, TooLarge } from "@/domain/errors";
import { publish, recoverPreview } from "@/repositories/asset-repo";
import { parseEnv } from "@/lib/env";
import { SUPABASE_OBJECT_BYTES } from "@/adapters/storage";
export const POST = route(async (req, p) => {
  const { workspaceId, userId } = await studioSession(req);
  const projectId = id(p.projectId);
  const maxBytes = parseEnv().STORAGE_PROVIDER === "supabase" ? SUPABASE_OBJECT_BYTES : 250 * 1024 ** 2;
  if (Number(req.headers.get("content-length")) > maxBytes + 1024 ** 2)
    throw new TooLarge();
  let received = 0;
  const stream = req.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.length;
      if (received > maxBytes + 1024 ** 2) throw new TooLarge();
      controller.enqueue(chunk);
    },
  }));
  const form = await new Response(stream, { headers: req.headers }).formData().catch((error) => {
    if (error instanceof TooLarge) throw error;
    throw new InvalidInput();
  });
  const retry = form.get("retry");
  const result = retry
    ? await recoverPreview({ workspaceId, projectId }, userId, id(retry), false)
    : await publish(
        { workspaceId, projectId },
        userId,
        upload.parse(Object.fromEntries(form)),
      );
  if (!result) throw new InvalidInput();
  return uploadResponse({ workspaceId, projectId }, result);
});
export const DELETE = route(async (req, p) => {
  const { workspaceId, userId } = await studioSession(req);
  await recoverPreview(
    { workspaceId, projectId: id(p.projectId) },
    userId,
    id(new URL(req.url).searchParams.get("discard")),
    true,
  );
  return json({ discarded: true });
});
