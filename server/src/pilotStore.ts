import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PilotFeedbackEntry } from '../../shared/types.js';
import { SEED_PILOT_FEEDBACK } from '../../shared/sampleDataset.js';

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

export function listPilotFeedback(): PilotFeedbackEntry[] {
  return [...ensureStore()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function addPilotFeedback(
  entry: Omit<PilotFeedbackEntry, 'id' | 'created_at'>
): PilotFeedbackEntry {
  const existing = ensureStore();
  const next: PilotFeedbackEntry = {
    ...entry,
    id: `PILOT_${String(existing.length + 1).padStart(2, '0')}`,
    created_at: new Date().toISOString(),
    is_seed: false,
  };
  const updated = [next, ...existing];
  persist(updated);
  return next;
}
