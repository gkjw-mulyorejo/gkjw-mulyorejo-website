export type DevFixturesConfigResult =
  | { enabled: false; reason: "production" | "disabled" }
  | { enabled: true };

export function resolveDevFixturesConfig(
  source: Partial<Record<string, string>>,
  nodeEnv: string,
): DevFixturesConfigResult {
  if (nodeEnv === "production") {
    return { enabled: false, reason: "production" };
  }

  if ((source.SEED_DEV_FIXTURES ?? "").trim().toLowerCase() !== "true") {
    return { enabled: false, reason: "disabled" };
  }

  return { enabled: true };
}
