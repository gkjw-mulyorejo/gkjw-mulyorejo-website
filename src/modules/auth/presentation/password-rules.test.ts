import { describe, expect, it } from "vitest";
import { evaluatePasswordRules, isPasswordValid } from "./password-rules";

describe("password rules", () => {
  it("accepts a password that meets every rule", () => {
    const rules = evaluatePasswordRules("rahasia-panjang-1", "rahasia-panjang-1");

    expect(rules).toEqual({
      minLength: true,
      maxLength: true,
      hasLetter: true,
      hasNumber: true,
      matches: true,
    });
    expect(isPasswordValid(rules)).toBe(true);
  });

  it("rejects short, digit-only, or mismatched passwords", () => {
    expect(isPasswordValid(evaluatePasswordRules("pendek1", "pendek1"))).toBe(false);
    expect(isPasswordValid(evaluatePasswordRules("123456789012", "123456789012"))).toBe(false);
    expect(isPasswordValid(evaluatePasswordRules("rahasia-panjang-1", "rahasia-panjang-2"))).toBe(false);
    expect(isPasswordValid(evaluatePasswordRules("a".repeat(129), "a".repeat(129)))).toBe(false);
  });

  it("requires a non-empty password to count as matching", () => {
    expect(evaluatePasswordRules("", "").matches).toBe(false);
  });
});
