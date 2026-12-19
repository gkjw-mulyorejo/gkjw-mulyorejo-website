export type PasswordRuleState = {
  minLength: boolean;
  maxLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  matches: boolean;
};

export function evaluatePasswordRules(
  password: string,
  confirmation: string,
): PasswordRuleState {
  return {
    minLength: password.length >= 12,
    maxLength: password.length <= 128,
    hasLetter: /[A-Za-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    matches: password.length > 0 && password === confirmation,
  };
}

export function isPasswordValid(rules: PasswordRuleState): boolean {
  return (
    rules.minLength &&
    rules.maxLength &&
    rules.hasLetter &&
    rules.hasNumber &&
    rules.matches
  );
}
