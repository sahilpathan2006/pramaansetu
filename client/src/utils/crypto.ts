import type { BusinessProfile, TrustPassportMetrics } from '../../../shared/types.ts';

export async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  // Fallback deterministic fingerprint if crypto.subtle unavailable (e.g., non-HTTPS LAN test)
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return `PS-${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export interface VerifierSnapshot {
  v: 1;
  hash: string;
  generated_at: string;
  shop: string;
  founder: string;
  area: string;
  category: string;
  woman_owned: boolean;
  window: string;
  active_days: number;
  inflow: number;
  expenses: number;
  surplus: number;
  margin_pct: number;
  monthly_inflow: number;
  monthly_surplus: number;
  safe_emi: number;
  dup_prevented: number;
  tier1_pct: number;
  tier2_pct: number;
  tier3_pct: number;
  repeat_pct: number;
  ai_unmodified_pct: number;
  corroborated_count: number;
  forensic_score: number;
  forensic_grade: string;
  utr_samples: string[];
}

export function buildVerifierSnapshot(
  profile: BusinessProfile,
  metrics: TrustPassportMetrics,
  hash: string,
  utrSamples: string[]
): VerifierSnapshot {
  return {
    v: 1,
    hash: hash.slice(0, 16),
    generated_at: new Date().toISOString(),
    shop: profile.shop_name,
    founder: profile.founder_name,
    area: profile.city_area,
    category: profile.category,
    woman_owned: profile.is_woman_owned,
    window: `${metrics.observed_start_date} to ${metrics.observed_end_date}`,
    active_days: metrics.active_operating_days,
    inflow: metrics.verified_inflow_inr,
    expenses: metrics.operating_expenses_inr,
    surplus: metrics.net_surplus_inr,
    margin_pct: metrics.profit_margin_pct,
    monthly_inflow: metrics.projected_monthly_inflow_inr,
    monthly_surplus: metrics.projected_monthly_surplus_inr,
    safe_emi: metrics.safe_monthly_emi_inr,
    dup_prevented: metrics.duplicate_prevented_inr,
    tier1_pct: metrics.tier_1_pct,
    tier2_pct: metrics.tier_2_pct,
    tier3_pct: metrics.tier_3_pct,
    repeat_pct: metrics.repeat_customer_ratio_pct,
    ai_unmodified_pct: metrics.ai_unmodified_inflow_pct,
    corroborated_count: metrics.corroborated_match_count,
    forensic_score: metrics.forensic_report.score,
    forensic_grade: metrics.forensic_report.grade,
    utr_samples: utrSamples.slice(0, 5),
  };
}

export function encodeVerifierUrl(snapshot: VerifierSnapshot): string {
  const json = JSON.stringify(snapshot);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://pramaansetu.app/';
  return `${base}#verify=${encodeURIComponent(encoded)}`;
}

export function decodeVerifierFromHash(hashString: string): VerifierSnapshot | null {
  if (!hashString.startsWith('#verify=')) return null;
  try {
    const raw = decodeURIComponent(hashString.slice('#verify='.length));
    const json = decodeURIComponent(escape(atob(raw)));
    const parsed = JSON.parse(json) as VerifierSnapshot;
    if (parsed && parsed.v === 1 && parsed.hash && parsed.shop) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
