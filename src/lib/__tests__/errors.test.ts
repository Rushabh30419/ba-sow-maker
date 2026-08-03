import { describe, it, expect } from "vitest";
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  RateLimitError,
  UnauthorizedError,
  UpstreamError,
  ValidationError,
  isAppError,
  toAppError,
} from "../errors";

describe("typed application errors", () => {
  it("maps each error class to its HTTP status and code", () => {
    expect([new BadRequestError().status, new BadRequestError().code]).toEqual([400, "bad_request"]);
    expect([new ValidationError().status, new ValidationError().code]).toEqual([
      400,
      "validation_failed",
    ]);
    expect([new UnauthorizedError().status, new UnauthorizedError().code]).toEqual([
      401,
      "unauthorized",
    ]);
    expect([new ForbiddenError().status, new ForbiddenError().code]).toEqual([403, "forbidden"]);
    expect([new NotFoundError().status, new NotFoundError().code]).toEqual([404, "not_found"]);
    expect([new ConflictError().status, new ConflictError().code]).toEqual([409, "conflict"]);
    expect([new UpstreamError().status, new UpstreamError().code]).toEqual([502, "upstream_error"]);
    expect([new InternalError().status, new InternalError().code]).toEqual([500, "internal_error"]);
  });

  it("exposes 4xx messages but withholds 5xx messages", () => {
    expect(new NotFoundError("Project abc not found.").toJSON().error).toBe(
      "Project abc not found."
    );
    // A 500 must never leak an internal message to the client.
    expect(new InternalError("connection string is postgres://user:pw@host").toJSON().error).toBe(
      "Internal server error"
    );
  });

  it("includes validation details in the serialised body", () => {
    const err = new ValidationError("Name is required.", [
      { path: "name", message: "Name is required." },
    ]);
    expect(err.toJSON()).toEqual({
      error: "Name is required.",
      code: "validation_failed",
      details: [{ path: "name", message: "Name is required." }],
    });
  });

  it("omits the details key when there are none", () => {
    expect(new NotFoundError().toJSON()).not.toHaveProperty("details");
  });

  it("puts a rounded-up Retry-After header on rate limit errors", () => {
    expect(new RateLimitError(12.2).headers).toEqual({ "Retry-After": "13" });
    // Never advertise a zero-second retry: clients would hot-loop.
    expect(new RateLimitError(0).headers).toEqual({ "Retry-After": "1" });
  });

  it("recognises and normalises thrown values", () => {
    const app = new ForbiddenError();
    expect(isAppError(app)).toBe(true);
    expect(toAppError(app)).toBe(app);

    const fromError = toAppError(new TypeError("boom"));
    expect(fromError.status).toBe(500);
    expect(fromError.message).toBe("boom");
    expect(fromError.toJSON().error).toBe("Internal server error");

    const fromString = toAppError("plain string throw");
    expect(fromString.status).toBe(500);
    expect(fromString.code).toBe("internal_error");
  });

  it("allows the expose flag to be forced on a custom error", () => {
    const err = new AppError("Provider quota exhausted.", {
      status: 500,
      code: "upstream_error",
      expose: true,
    });
    expect(err.toJSON().error).toBe("Provider quota exhausted.");
  });
});
