// ─────────────────────────────────────────────────────────────────────────────
//  Typed application errors.
//
//  Every error carries the HTTP status and a stable machine-readable `code` so
//  clients can branch on the code instead of string-matching messages. Anything
//  thrown from a route that is NOT an AppError is treated as a 500 and its
//  message is withheld from the response body.
// ─────────────────────────────────────────────────────────────────────────────

export type ErrorCode =
  | "bad_request"
  | "validation_failed"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "payload_too_large"
  | "payment_required"
  | "upstream_error"
  | "internal_error";

export interface ErrorDetail {
  path: string;
  message: string;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: ErrorDetail[];
  /** Extra headers the response must carry (e.g. Retry-After). */
  readonly headers?: Record<string, string>;
  /** When false the message is replaced by a generic one in responses. */
  readonly expose: boolean;

  constructor(
    message: string,
    opts: {
      status: number;
      code: ErrorCode;
      details?: ErrorDetail[];
      headers?: Record<string, string>;
      expose?: boolean;
      cause?: unknown;
    }
  ) {
    super(message);
    this.name = new.target.name;
    this.status = opts.status;
    this.code = opts.code;
    this.details = opts.details;
    this.headers = opts.headers;
    this.expose = opts.expose ?? opts.status < 500;
    if (opts.cause !== undefined) (this as { cause?: unknown }).cause = opts.cause;
    Error.captureStackTrace?.(this, new.target);
  }

  toJSON() {
    return {
      error: this.expose ? this.message : "Internal server error",
      code: this.code,
      ...(this.details?.length ? { details: this.details } : {}),
    };
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request.", details?: ErrorDetail[]) {
    super(message, { status: 400, code: "bad_request", details });
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed.", details?: ErrorDetail[]) {
    super(message, { status: 400, code: "validation_failed", details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized") {
    super(message, { status: 401, code: "unauthorized" });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden") {
    super(message, { status: 403, code: "forbidden" });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super(message, { status: 404, code: "not_found" });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflict.") {
    super(message, { status: 409, code: "conflict" });
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = "Payload too large.") {
    super(message, { status: 413, code: "payload_too_large" });
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfterSeconds: number, message = "Too many requests.") {
    super(message, {
      status: 429,
      code: "rate_limited",
      headers: { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) },
    });
  }
}

export class PaymentRequiredError extends AppError {
  constructor(message = "Spending limit reached.") {
    super(message, { status: 402, code: "payment_required", expose: true });
  }
}

export class UpstreamError extends AppError {
  constructor(message = "Upstream service failed.", cause?: unknown) {
    super(message, { status: 502, code: "upstream_error", cause, expose: true });
  }
}

export class InternalError extends AppError {
  constructor(message = "Internal server error", cause?: unknown) {
    super(message, { status: 500, code: "internal_error", cause, expose: false });
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}

/** Normalise anything thrown into an AppError. */
export function toAppError(e: unknown): AppError {
  if (isAppError(e)) return e;
  if (e instanceof Error) return new InternalError(e.message, e);
  return new InternalError("Internal server error", e);
}
