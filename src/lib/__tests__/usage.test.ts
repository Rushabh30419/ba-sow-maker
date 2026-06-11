import { describe, it, expect } from "vitest";
import { Decimal } from "@prisma/client/runtime/library";

// Mirror the formula from usage.ts without Prisma so we can unit test the math.
function computeCost(
  pricing: { inputPerMtok: Decimal | number; outputPerMtok: Decimal | number },
  usage: { inputTokens: number; outputTokens: number }
): Decimal {
  const ic = new Decimal(usage.inputTokens).div(1_000_000).mul(pricing.inputPerMtok as Decimal);
  const oc = new Decimal(usage.outputTokens).div(1_000_000).mul(pricing.outputPerMtok as Decimal);
  return ic.plus(oc);
}

describe("cost calculation", () => {
  it("matches anthropic sonnet 4.6 at 1M input + 200K output", () => {
    const cost = computeCost(
      { inputPerMtok: 3.0, outputPerMtok: 15.0 },
      { inputTokens: 1_000_000, outputTokens: 200_000 }
    );
    // 1M * 3/1M = 3.00; 200K * 15/1M = 3.00; total 6.00
    expect(Number(cost)).toBeCloseTo(6.0, 4);
  });

  it("handles zero usage", () => {
    const cost = computeCost(
      { inputPerMtok: 1.0, outputPerMtok: 5.0 },
      { inputTokens: 0, outputTokens: 0 }
    );
    expect(Number(cost)).toBe(0);
  });

  it("uses small decimals precisely", () => {
    const cost = computeCost(
      { inputPerMtok: 0.27, outputPerMtok: 1.1 },
      { inputTokens: 1000, outputTokens: 500 }
    );
    // 1000 * 0.27 / 1_000_000 = 0.00027; 500 * 1.1 / 1_000_000 = 0.00055; total 0.00082
    expect(Number(cost)).toBeCloseTo(0.00082, 8);
  });
});
