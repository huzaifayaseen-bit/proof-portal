export class AppError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500,
    readonly code: string,
    publicMessage: string,
    readonly details: Record<string, string> = {},
  ) {
    super(publicMessage);
  }
}
export class InvalidInput extends AppError {
  constructor() {
    super(400, "INVALID_INPUT", "Check the submitted fields.");
  }
}
export class Unauthorized extends AppError {
  constructor() {
    super(401, "UNAUTHORIZED", "Sign in or request a fresh link.");
  }
}
export class Forbidden extends AppError {
  constructor() {
    super(403, "FORBIDDEN", "Access denied.");
  }
}
export class NotFound extends AppError {
  constructor() {
    super(404, "NOT_FOUND", "Resource unavailable.");
  }
}
export class Conflict extends AppError {
  constructor() {
    super(409, "CONFLICT", "Refresh and try again.");
  }
}
export class TooLarge extends AppError {
  constructor() {
    super(413, "TOO_LARGE", "Size limit exceeded.");
  }
}
export class InternalError extends AppError {
  constructor() {
    super(500, "INTERNAL_ERROR", "Try again later.");
  }
}
