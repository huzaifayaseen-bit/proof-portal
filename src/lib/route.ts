import { z } from "zod";
import { errorResponse } from "./http";
import { AppError, Forbidden, InvalidInput, NotFound } from "@/domain/errors";
import { parseEnv } from "./env";
export type Params = Record<string, string>;
export const id = (v: unknown) => z.uuid().parse(v);
export function found<T>(value: T | undefined | null): T {
  if (!value) throw new NotFound();
  return value;
}
export const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function body<T extends z.ZodType>(req: Request, schema: T) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new InvalidInput();
  const data = await req.json().catch(() => {
    throw new InvalidInput();
  });
  return schema.parse(data);
}
export function route(handler: (req: Request, p: Params) => Promise<Response>) {
  return async (req: Request, context: { params: Promise<Params> }) => {
    try {
      const origin = req.headers.get("origin");
      if (
        req.method !== "GET" &&
        origin &&
        origin !== new URL(parseEnv().APP_URL).origin
      )
        throw new Forbidden();
      return await handler(req, await context.params);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const issue = error.issues[0];
        return errorResponse(
          new AppError(
            400,
            "INVALID_INPUT",
            issue?.path.length
              ? "Check " + issue.path.join(".") + "."
              : "Check the submitted fields.",
          ),
        );
      }
      if (
        error instanceof Error &&
        error.cause &&
        typeof error.cause === "object" &&
        "code" in error.cause &&
        error.cause.code === "23505"
      )
        return errorResponse(
          new AppError(409, "DUPLICATE", "That record already exists."),
        );
      return errorResponse(error);
    }
  };
}
