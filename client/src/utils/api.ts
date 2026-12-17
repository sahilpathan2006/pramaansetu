import type {
  BusinessProfile,
  EvidenceArtifact,
  ExtractedTransaction,
  Language,
  PilotFeedbackEntry,
  ReconciledTransaction,
  ReconciliationResult,
  SavedBusinessSnapshot,
  ShopAliasEntry,
  TrustPassportMetrics,
} from '../../../shared/types.ts';
import {
  answerCoFounderQuestionDeterministically,
  reconcileTransactions,
  scrubPiiText,
} from '../../../shared/reconcileEngine.ts';
import {
  SAMPLE_EXTRACTED_TRANSACTIONS,
  SAMPLE_PROFILE,
  SEED_PILOT_FEEDBACK,
  SEED_SHOP_ALIASES,
} from '../../../shared/sampleDataset.ts';

export async function compressImageToDataUrl(file: File, maxDim = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function stripDataUrlPrefix(dataUrl: string): { mime: string; base64: string } {
  const match = dataUrl.match(/^data:([^;,]+)(?:;[^,]+)*;base64,(.+)$/);
  if (match) {
    return { mime: match[1], base64: match[2] };
  }
  return { mime: 'application/octet-stream', base64: dataUrl };
}

export function getSessionByokKey(): string {
  try {
    return sessionStorage.getItem('pramaansetu_byok_key') || '';
  } catch {
    return '';
  }
}

export function setSessionByokKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      sessionStorage.setItem('pramaansetu_byok_key', trimmed);
    } else {
      sessionStorage.removeItem('pramaansetu_byok_key');
    }
  } catch {
    // ignore
  }
}

function buildApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const byok = getSessionByokKey();
  if (byok) {
    headers['x-gemini-api-key'] = byok;
  }
  return headers;
}

export interface ServerHealthStatus {
  ok: boolean;
  gemini_configured: boolean;
  server_key_count: number;
  model: string;
  cache?: { size: number; hits: number; ttl_minutes: number };
  rate_limit_extract_per_hour?: number;
}

export async function fetchHealthApi(): Promise<ServerHealthStatus | null> {
  try {
    const res = await fetch('/api/health');
    if (res.ok) return (await res.json()) as ServerHealthStatus;
  } catch {
    // ignore
  }
  return null;
}

export async function extractAndReconcile(
  artifacts: EvidenceArtifact[],
  profile: BusinessProfile,
  useSample: boolean
): Promise<{
  mode: string;
  model: string;
  notes?: string;
  raw_transactions: ExtractedTransaction[];
  reconciled: ReconciliationResult;
}> {
  if (useSample) {
    try {
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile, useSample: true }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Fall back seamlessly to local deterministic engine if backend is offline
    }
    return {
      mode: 'sample_dataset',
      model: 'sunita-tai-benchmark-v1',
      raw_transactions: SAMPLE_EXTRACTED_TRANSACTIONS,
      reconciled: reconcileTransactions(SAMPLE_EXTRACTED_TRANSACTIONS, profile, SEED_SHOP_ALIASES),
    };
  }

  // Client-side pre-LLM PII scrubbing for all text artifacts BEFORE leaving the browser!
  const payloadArtifacts = artifacts.map((art) => {
    const out: Record<string, unknown> = {
      source_id: art.source_id,
      source_type: art.source_type,
      label: art.label,
      mime_type: art.mime_type,
    };
    if (art.raw_text) {
      out.text_content = scrubPiiText(art.raw_text).masked;
    }
    if (art.preview_url && art.preview_url.startsWith('data:') && !art.preview_url.includes('image/svg+xml')) {
      const { mime, base64 } = stripDataUrlPrefix(art.preview_url);
      out.mime_type = mime;
      out.base64_data = base64;
    }
    return out;
  });

  const res = await fetch('/api/extract', {
    method: 'POST',
    headers: buildApiHeaders(),
    body: JSON.stringify({ artifacts: payloadArtifacts, profile, useSample: false }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Extraction request failed' }));
    throw new Error(err.error || 'Extraction request failed');
  }
  return await res.json();
}

export async function askCoFounderApi(params: {
  question?: string;
  base64Audio?: string;
  mimeType?: string;
  profile: BusinessProfile;
  metrics: TrustPassportMetrics;
  transactions: ReconciledTransaction[];
  language: Language;
}): Promise<{
  transcript: string;
  answer: string;
  cited_tx_ids: string[];
  mode: 'gemini_live' | 'deterministic_grounded';
}> {
  try {
    const res = await fetch('/api/cofounder/chat', {
      method: 'POST',
      headers: buildApiHeaders(),
      body: JSON.stringify(params),
    });
    if (res.ok) return await res.json();
  } catch {
    // Fallback to deterministic grounded Q&A
  }
  const fallbackQ = params.question?.trim() || 'Business summary';
  const det = answerCoFounderQuestionDeterministically(
    fallbackQ,
    params.profile,
    params.metrics,
    params.transactions,
    params.language
  );
  return {
    transcript: fallbackQ,
    answer: det.answer,
    cited_tx_ids: det.cited_tx_ids,
    mode: 'deterministic_grounded',
  };
}

const DEFAULT_PRIOR_WEEK_SNAPSHOT: SavedBusinessSnapshot = {
  snapshot_id: 'SNAP_PREV_WEEK_01',
  saved_at: '2026-12-09T20:30:00Z',
  label: "Sunita Tai — Prior Week (Dec 3–9)",
  profile: SAMPLE_PROFILE,
  verified_inflow_inr: 11800,
  operating_expenses_inr: 7300,
  net_surplus_inr: 4500,
  pending_udhaar_inr: 900,
  forensic_score: 94,
  active_days: 6,
  expense_ratio_pct: 62,
  transactions: [],
  events: [],
  raw_transactions: [],
};

export async function fetchSessionsApi(): Promise<SavedBusinessSnapshot[]> {
  try {
    const res = await fetch('/api/sessions');
    if (res.ok) {
      const data = (await res.json()) as { sessions?: SavedBusinessSnapshot[] };
      if (Array.isArray(data.sessions)) return data.sessions;
    }
  } catch {
    // Fallback to localStorage
  }
  try {
    const raw = localStorage.getItem('pramaansetu_sessions');
    if (raw) {
      const parsed = JSON.parse(raw) as SavedBusinessSnapshot[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [DEFAULT_PRIOR_WEEK_SNAPSHOT];
}

export async function saveSessionApi(
  snapshot: Omit<SavedBusinessSnapshot, 'snapshot_id' | 'saved_at'>
): Promise<SavedBusinessSnapshot> {
  try {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (res.ok) {
      const data = (await res.json()) as { session: SavedBusinessSnapshot };
      return data.session;
    }
  } catch {
    // Fallback to localStorage
  }
  const created: SavedBusinessSnapshot = {
    ...snapshot,
    snapshot_id: `SNAP_LOCAL_${Date.now()}`,
    saved_at: new Date().toISOString(),
  };
  try {
    const prev = JSON.parse(localStorage.getItem('pramaansetu_sessions') || '[]') as SavedBusinessSnapshot[];
    localStorage.setItem('pramaansetu_sessions', JSON.stringify([created, ...prev]));
  } catch {
    // ignore
  }
  return created;
}

export async function transcribeVoiceFeedbackApi(
  base64Audio: string,
  mimeType: string,
  language: Language
): Promise<{ original: string; english: string; mode: string }> {
  try {
    const res = await fetch('/api/feedback/voice', {
      method: 'POST',
      headers: buildApiHeaders(),
      body: JSON.stringify({ base64Audio, mimeType, language }),
    });
    if (res.ok) return await res.json();
  } catch {
    // Fallback
  }
  return {
    mode: 'offline_fallback',
    original: 'Voice review recorded locally.',
    english: 'Voice review recorded locally.',
  };
}

export async function fetchPilotFeedbackApi(): Promise<PilotFeedbackEntry[]> {
  try {
    const res = await fetch('/api/pilot-feedback');
    if (res.ok) {
      const data = (await res.json()) as { entries?: PilotFeedbackEntry[] };
      if (Array.isArray(data.entries)) return data.entries;
    }
  } catch {
    // Fallback to localStorage + seed
  }
  try {
    const local = localStorage.getItem('pramaansetu_pilot_feedback');
    if (local) {
      const parsed = JSON.parse(local) as PilotFeedbackEntry[];
      return [...parsed, ...SEED_PILOT_FEEDBACK];
    }
  } catch {
    // ignore
  }
  return SEED_PILOT_FEEDBACK;
}

export async function submitPilotFeedbackApi(
  entry: Omit<PilotFeedbackEntry, 'id' | 'created_at'>
): Promise<PilotFeedbackEntry> {
  try {
    const res = await fetch('/api/pilot-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    if (res.ok) {
      const data = (await res.json()) as { entry: PilotFeedbackEntry };
      return data.entry;
    }
  } catch {
    // Persist locally if backend is unreachable
  }
  const fallback: PilotFeedbackEntry = {
    ...entry,
    id: `PILOT_LOCAL_${Date.now()}`,
    created_at: new Date().toISOString(),
    is_seed: false,
  };
  try {
    const prev = JSON.parse(localStorage.getItem('pramaansetu_pilot_feedback') || '[]') as PilotFeedbackEntry[];
    localStorage.setItem('pramaansetu_pilot_feedback', JSON.stringify([fallback, ...prev]));
  } catch {
    // ignore
  }
  return fallback;
}

export async function fetchAliasesApi(): Promise<ShopAliasEntry[]> {
  try {
    const res = await fetch('/api/aliases');
    if (res.ok) {
      const data = (await res.json()) as { aliases?: ShopAliasEntry[] };
      if (Array.isArray(data.aliases)) return data.aliases;
    }
  } catch {
    // Fallback to localStorage
  }
  try {
    const local = localStorage.getItem('pramaansetu_aliases');
    if (local) return JSON.parse(local) as ShopAliasEntry[];
  } catch {
    // ignore
  }
  return SEED_SHOP_ALIASES;
}

export async function saveAliasApi(
  entry: Omit<ShopAliasEntry, 'alias_id' | 'created_at'>
): Promise<ShopAliasEntry> {
  try {
    const res = await fetch('/api/aliases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    if (res.ok) {
      const data = (await res.json()) as { alias: ShopAliasEntry };
      return data.alias;
    }
  } catch {
    // Fallback to localStorage
  }
  const created: ShopAliasEntry = {
    ...entry,
    alias_id: `ALIAS_LOCAL_${Date.now()}`,
    created_at: new Date().toISOString(),
    is_seed: false,
  };
  try {
    const prev = JSON.parse(localStorage.getItem('pramaansetu_aliases') || '[]') as ShopAliasEntry[];
    localStorage.setItem('pramaansetu_aliases', JSON.stringify([created, ...prev]));
  } catch {
    // ignore
  }
  return created;
}

export async function deleteAliasApi(aliasId: string): Promise<ShopAliasEntry[]> {
  try {
    const res = await fetch(`/api/aliases/${encodeURIComponent(aliasId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = (await res.json()) as { aliases?: ShopAliasEntry[] };
      if (Array.isArray(data.aliases)) return data.aliases;
    }
  } catch {
    // Fallback to localStorage
  }
  try {
    const prev = JSON.parse(localStorage.getItem('pramaansetu_aliases') || '[]') as ShopAliasEntry[];
    const next = prev.filter((a) => a.alias_id !== aliasId);
    localStorage.setItem('pramaansetu_aliases', JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
