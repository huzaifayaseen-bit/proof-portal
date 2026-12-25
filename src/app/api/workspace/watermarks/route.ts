import { body, json, route } from "@/lib/route";
import { studioSession } from "@/domain/auth/session";
import { InvalidInput, TooLarge } from "@/domain/errors";
import { presetInput, selection } from "@/domain/validation/watermark";
import {
  library,
  choosePreset,
  editPreset,
} from "@/repositories/watermark-repo";

export const GET = route(async (req) =>
  json(await library(await studioSession(req))),
);
export const PATCH = route(async (req) =>
  json(
    await choosePreset(await studioSession(req), await body(req, selection)),
  ),
);
export const POST = route(async (req) => {
  const s = await studioSession(req);
  if (Number(req.headers.get("content-length")) > 3 * 1024 ** 2)
    throw new TooLarge();
  const data = await req.formData().catch(() => {
    throw new InvalidInput();
  });
  const logo = data.get("logo");
  let input: unknown;
  try {
    input = JSON.parse(String(data.get("preset")));
  } catch {
    throw new InvalidInput();
  }
  return json(
    await editPreset(
      s,
      presetInput.parse(input),
      logo instanceof File ? logo : null,
      data.get("sample") === "true",
    ),
  );
});
