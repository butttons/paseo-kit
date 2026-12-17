export function formatTokens(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${trimDecimals(value / 1_000_000)}M`;
  if (abs >= 1_000) return `${trimDecimals(value / 1_000)}k`;
  return String(Math.round(value));
}

export function formatExactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value);
  if (value < 100 && rounded >= 100) return "99";
  return String(Math.max(0, rounded));
}

function trimDecimals(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export interface WindowLike {
  id: string;
  label: string;
  shortLabel?: string | null;
}

export function shortWindowLabel(
  providerId: string,
  displayName: string,
  window: WindowLike,
): string {
  const base = (window.shortLabel?.trim() || window.label.trim() || window.id).trim();
  const provider = `${providerId} ${displayName}`.toLowerCase();
  if (provider.includes("antigravity")) {
    return base.replace(/Claude and GPT/gi, "3p").replace(/\s+/g, " ").trim();
  }
  if (provider.includes("claude")) {
    const cleaned = base.replace(/^claude\s+/i, "").trim() || base;
    return `Claude ${cleaned}`;
  }
  return base;
}

export function providerQuotaLabel(providerId: string, displayName: string): string {
  const provider = `${providerId} ${displayName}`.toLowerCase();
  if (provider.includes("antigravity")) return "Antigravity";
  if (provider.includes("claude")) return "Claude";
  return displayName || providerId;
}
