export const DEFAULT_PREFIX = "V";
export const RESERVATION_TTL_MS = 10_000;

export interface TabTitleEntry {
  title: string | null;
}

export interface Reservation {
  number: number;
  expiresAt: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasExplicitTitle(title: string | null | undefined): boolean {
  return typeof title === "string" && title.trim().length > 0;
}

export function formatTabTitle(number: number, prefix: string = DEFAULT_PREFIX): string {
  return `${prefix}${number}`;
}

export function parseTabNumber(
  title: string | null | undefined,
  prefix: string = DEFAULT_PREFIX,
): number | null {
  if (typeof title !== "string") return null;
  const trimmed = title.trim();
  if (trimmed.length === 0) return null;
  const match = new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`, "i").exec(trimmed);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return parsed;
}

export function computeNextTabNumber(
  entries: readonly TabTitleEntry[],
  prefix: string = DEFAULT_PREFIX,
  activeReservations: readonly Reservation[] = [],
  now: number = Date.now(),
): number {
  const existingNumbers = new Set<number>();
  let maxNumber = 0;

  for (const entry of entries) {
    const parsed = parseTabNumber(entry.title, prefix);
    if (parsed !== null) {
      existingNumbers.add(parsed);
      if (parsed > maxNumber) maxNumber = parsed;
    }
  }

  let pendingCount = 0;
  for (const reservation of activeReservations) {
    if (reservation.expiresAt <= now) continue;
    if (reservation.number > maxNumber) maxNumber = reservation.number;
    if (!existingNumbers.has(reservation.number)) {
      pendingCount += 1;
    }
  }

  const totalCount = entries.length + pendingCount;
  return Math.max(totalCount, maxNumber) + 1;
}

export class WorkspaceTabAllocator {
  private readonly reservations = new Map<string, Reservation[]>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly prefix: string;
  private readonly ttlMs: number;

  constructor(prefix: string = DEFAULT_PREFIX, ttlMs: number = RESERVATION_TTL_MS) {
    this.prefix = prefix;
    this.ttlMs = ttlMs;
  }

  async allocate(
    workspaceId: string,
    loadEntries: () => Promise<readonly TabTitleEntry[]>,
    now: () => number = Date.now,
  ): Promise<{ number: number; title: string }> {
    const previous = this.queues.get(workspaceId) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(async () => {
        const entries = await loadEntries();
        const timestamp = now();
        const active = (this.reservations.get(workspaceId) ?? []).filter(
          (item) => item.expiresAt > timestamp,
        );
        const nextNumber = computeNextTabNumber(entries, this.prefix, active, timestamp);
        active.push({ number: nextNumber, expiresAt: timestamp + this.ttlMs });
        this.reservations.set(workspaceId, active);
        return { number: nextNumber, title: formatTabTitle(nextNumber, this.prefix) };
      });

    this.queues.set(workspaceId, run);
    try {
      return await run;
    } finally {
      if (this.queues.get(workspaceId) === run) {
        this.queues.delete(workspaceId);
      }
    }
  }

  clear(): void {
    this.reservations.clear();
    this.queues.clear();
  }
}
