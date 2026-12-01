/** Thrown when Launch Library or another upstream returns HTTP 429. */
export class RateLimitError extends Error {
  readonly status = 429;

  constructor(url: string) {
    super(`Upstream 429 for ${url}`);
    this.name = "RateLimitError";
  }
}

export function isRateLimit(error: unknown): boolean {
  return error instanceof RateLimitError || (error instanceof Error && /\b429\b|rate limit/i.test(error.message));
}

export function mergeById<T extends { id: string }>(base: T[], updates: T[]): T[] {
  const map = new Map(base.map((item) => [item.id, item]));
  for (const item of updates) map.set(item.id, item);
  return [...map.values()];
}
