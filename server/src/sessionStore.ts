import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SavedBusinessSnapshot } from '../../shared/types.js';
import { SAMPLE_PROFILE } from '../../shared/sampleDataset.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirCandidates = [
  path.resolve(__dirname, '../data'),
  path.resolve(__dirname, '../../../data'),
];
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'pramaansetu-data')
  : (dataDirCandidates.find((d) => fs.existsSync(d)) ?? path.resolve(__dirname, '../data'));
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
let memoryCache: SavedBusinessSnapshot[] | null = null;

const SEED_PRIOR_WEEK_SNAPSHOT: SavedBusinessSnapshot = {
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

function persist(items: SavedBusinessSnapshot[]) {
  memoryCache = items;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(items, null, 2), 'utf-8');
  } catch {
    // ignore read-only fs in serverless environments
  }
}

function ensureStore(): SavedBusinessSnapshot[] {
  if (memoryCache && process.env.VERCEL) {
    return memoryCache;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(SESSIONS_FILE)) {
      const seeded = memoryCache ? [...memoryCache] : [SEED_PRIOR_WEEK_SNAPSHOT];
      persist(seeded);
      return seeded;
    }
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const list =
      Array.isArray(parsed) && parsed.length > 0
        ? (parsed as SavedBusinessSnapshot[])
        : [SEED_PRIOR_WEEK_SNAPSHOT];
    memoryCache = list;
    return list;
  } catch {
    if (!memoryCache) memoryCache = [SEED_PRIOR_WEEK_SNAPSHOT];
    return memoryCache;
  }
}

export function listSessions(): SavedBusinessSnapshot[] {
  return [...ensureStore()].sort((a, b) => b.saved_at.localeCompare(a.saved_at));
}

export function saveSession(
  input: Omit<SavedBusinessSnapshot, 'snapshot_id' | 'saved_at'>
): SavedBusinessSnapshot {
  const existing = ensureStore();
  const created: SavedBusinessSnapshot = {
    ...input,
    snapshot_id: `SNAP_${Date.now()}`,
    saved_at: new Date().toISOString(),
  };
  const updated = [created, ...existing].slice(0, 20);
  persist(updated);
  return created;
}
