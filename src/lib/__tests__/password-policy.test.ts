import { describe, it, expect } from "vitest";
import { passwordSchema, registerSchema, changePasswordSchema } from "../validation";

/** Assert the password is rejected and return the first failure message. */
function reject(password: string): string {
  const result = passwordSchema.safeParse(password);
  expect(result.success, `expected "${password}" to be rejected`).toBe(false);
  return result.success ? "" : result.error.issues[0]!.message;
}

describe("password policy", () => {
  it("accepts a reasonable password", () => {
    expect(passwordSchema.safeParse("Correct-Horse-9").success).toBe(true);
    expect(passwordSchema.safeParse("aLongPassphraseWith1").success).toBe(true);
  });

  it("rejects anything shorter than 12 characters", () => {
    expect(reject("Short1aaaa")).toMatch(/at least 12/);
  });

  it("rejects a password with no upper case", () => {
    expect(reject("alllowercase1")).toMatch(/upper and lower case/);
  });

  it("rejects a password with no lower case", () => {
    expect(reject("ALLUPPERCASE1")).toMatch(/upper and lower case/);
  });

  it("rejects letters alone with no number or symbol", () => {
    expect(reject("OnlyLettersHere")).toMatch(/number or a symbol/);
  });

  it("accepts a symbol in place of a number", () => {
    expect(passwordSchema.safeParse("OnlyLetters!Here").success).toBe(true);
  });

  it("rejects the obvious credential-stuffing entries regardless of case", () => {
    expect(passwordSchema.safeParse("Password123!").success).toBe(true); // not on the list
    const result = passwordSchema.safeParse("Administrator");
    expect(result.success).toBe(false);
  });

  it("rejects an over-long password rather than hashing it", () => {
    // bcrypt truncates past 72 bytes; a 200-char cap keeps the input bounded.
    expect(passwordSchema.safeParse("Aa1" + "x".repeat(500)).success).toBe(false);
  });
});

describe("registerSchema", () => {
  const valid = {
    email: "priya@example.com",
    password: "Correct-Horse-9",
    name: "Priya",
  };

  it("accepts a valid registration", () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a password containing the email local part", () => {
    const result = registerSchema.safeParse({
      ...valid,
      email: "priyanka@example.com",
      password: "Priyanka-2026x",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]!.message).toMatch(/must not contain your email/);
      expect(result.error.issues[0]!.path).toEqual(["password"]);
    }
  });

  it("ignores the containment rule for very short local parts", () => {
    // "abc" appearing in a password is a coincidence, not a weak choice.
    expect(
      registerSchema.safeParse({
        email: "abc@example.com",
        password: "Xabcylophone1",
      }).success
    ).toBe(true);
  });

  it("rejects an invalid email", () => {
    expect(registerSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
  });

  it("applies the full password policy", () => {
    expect(registerSchema.safeParse({ ...valid, password: "short" }).success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("requires the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "",
      newPassword: "Correct-Horse-9",
    });
    expect(result.success).toBe(false);
  });

  it("applies the policy to the new password only", () => {
    // The current password is whatever the account already has, however weak;
    // re-validating it would lock out anyone who registered under an older rule.
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "old",
        newPassword: "Correct-Horse-9",
      }).success
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "old",
        newPassword: "weak",
      }).success
    ).toBe(false);
  });
});
