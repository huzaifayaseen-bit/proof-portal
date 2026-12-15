import { ZodError } from "zod";
import { AppError, InvalidInput, InternalError } from "@/domain/errors";
export function errorResponse(cause: unknown) {
  const { status, code, message, details } =
    cause instanceof ZodError
      ? new InvalidInput()
      : cause instanceof AppError && cause.status !== 500
        ? cause
        : new InternalError();
  return Response.json({ error: { code, message, details } }, { status });
}
