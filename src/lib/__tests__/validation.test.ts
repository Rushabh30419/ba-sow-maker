import { describe, it, expect } from "vitest";
import {
  registerSchema,
  createProjectSchema,
  generateSchema,
  sendMessageSchema,
} from "../validation";

describe("registerSchema", () => {
  it("accepts valid input", () => {
    const r = registerSchema.safeParse({ email: "a@b.com", password: "Long-Enough-9", name: "Sam" });
    expect(r.success).toBe(true);
  });
  it("rejects bad email", () => {
    const r = registerSchema.safeParse({ email: "nope", password: "Long-Enough-9" });
    expect(r.success).toBe(false);
  });
  it("rejects short password", () => {
    const r = registerSchema.safeParse({ email: "a@b.com", password: "short" });
    expect(r.success).toBe(false);
  });
});

describe("createProjectSchema", () => {
  it("requires a name", () => {
    const r = createProjectSchema.safeParse({});
    expect(r.success).toBe(false);
  });
  it("accepts minimal input", () => {
    const r = createProjectSchema.safeParse({ name: "My project" });
    expect(r.success).toBe(true);
  });
});

describe("generateSchema", () => {
  it("requires stepKey", () => {
    const r = generateSchema.safeParse({});
    expect(r.success).toBe(false);
  });
  it("caps milestoneCount to 20", () => {
    const r = generateSchema.safeParse({ stepKey: "milestones", milestoneCount: 25 });
    expect(r.success).toBe(false);
  });
});

describe("sendMessageSchema", () => {
  it("trims and requires content", () => {
    const r = sendMessageSchema.safeParse({ content: "   " });
    expect(r.success).toBe(false);
  });
  it("accepts non-empty", () => {
    const r = sendMessageSchema.safeParse({ content: "hello" });
    expect(r.success).toBe(true);
  });
});
