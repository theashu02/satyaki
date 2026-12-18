export function isPositiveInteger(value: number | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function resolvePositiveEnvInt(
  rawValue: string | undefined,
  fallback: number,
): number {
  const parsed = Number(rawValue);
  return isPositiveInteger(parsed) ? parsed : fallback;
}
