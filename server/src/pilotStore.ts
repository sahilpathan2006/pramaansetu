import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PilotFeedbackEntry } from '../../shared/types.js';
import { SEED_PILOT_FEEDBACK } from '../../shared/sampleDataset.js';
import { isSupabaseConfigured, sbInsert, sbSelect } from './supabaseClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirCandidates = [
  path.resolve(__dirname, '../data'),
  path.resolve(__dirname, '../../../data'),
];
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'pramaansetu-data')
  : (dataDirCandidates.find((d) => fs.existsSync(d)) ?? path.resolve(__dirname, '../data'));
const FEEDBACK_FILE = path.join(DATA_DIR, 'pilot-feedback.json');
let memoryCache: PilotFeedbackEntry[] | null = null;

function persist(items: PilotFeedbackEntry[]) {
  memoryCache = items;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(items, null, 2), 'utf-8');
  } catch {
    // ignore read-only fs in serverless environments
  }
}

function ensureStore(): PilotFeedbackEntry[] {
  if (memoryCache && process.env.VERCEL) {
    return memoryCache;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(FEEDBACK_FILE)) {
      const seeded = memoryCache ? [...memoryCache] : [...SEED_PILOT_FEEDBACK];
      persist(seeded);
      return seeded;
    }
    const content = fs.readFileSync(FEEDBACK_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    const list = Array.isArray(parsed)
      ? (parsed as PilotFeedbackEntry[])
      : [...SEED_PILOT_FEEDBACK];
    memoryCache = list;
    return list;
  } catch {
    if (!memoryCache) memoryCache = [...SEED_PILOT_FEEDBACK];
    return memoryCache;
  }
}

function mergeWithSeed(liveRows: PilotFeedbackEntry[]): PilotFeedbackEntry[] {
  const seen = new Set<string>();
  const combined: PilotFeedbackEntry[] = [];
  for (const row of [...liveRows, ...SEED_PILOT_FEEDBACK]) {
    if (!row?.id || seen.has(row.id)) continue;
    seen.add(row.id);
    combined.push(row);
  }
  return combined.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listPilotFeedback(): Promise<PilotFeedbackEntry[]> {
  if (isSupabaseConfigured()) {
    const remote = await sbSelect<PilotFeedbackEntry>(
      'pilot_feedback',
      'select=*&order=created_at.desc&limit=50'
    );
    if (remote) {
      return mergeWithSeed(remote);
    }
  }
  return [...ensureStore()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function addPilotFeedback(
  entry: Omit<PilotFeedbackEntry, 'id' | 'created_at'>
): Promise<PilotFeedbackEntry> {
  const existing = ensureStore();
  const next: PilotFeedbackEntry = {
    ...entry,
    id: `PILOT_${Date.now()}_${String(existing.length + 1).padStart(2, '0')}`,
    created_at: new Date().toISOString(),
    is_seed: false,
  };
  const updated = [next, ...existing];
  persist(updated);

  if (isSupabaseConfigured()) {
    const inserted = await sbInsert<PilotFeedbackEntry>('pilot_feedback', {
      id: next.id,
      vendor_label: next.vendor_label,
      business_type: next.business_type,
      area: next.area,
      rating: next.rating,
      found_leak_or_udhaar: next.found_leak_or_udhaar,
      would_share_with_bank_or_buyer: next.would_share_with_bank_or_buyer,
      time_to_passport_sec: next.time_to_passport_sec,
      quote_original: next.quote_original,
      quote_english: next.quote_english,
      language: next.language,
      fix_shipped: next.fix_shipped ?? null,
      video_url: next.video_url ?? null,
      is_seed: false,
      created_at: next.created_at,
    });
    if (inserted) return inserted;
  }

  return next;
}
