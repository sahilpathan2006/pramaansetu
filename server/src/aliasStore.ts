import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ShopAliasEntry } from '../../shared/types.js';
import { SEED_SHOP_ALIASES } from '../../shared/sampleDataset.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirCandidates = [
  path.resolve(__dirname, '../data'),
  path.resolve(__dirname, '../../../data'),
];
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'pramaansetu-data')
  : (dataDirCandidates.find((d) => fs.existsSync(d)) ?? path.resolve(__dirname, '../data'));
const ALIASES_FILE = path.join(DATA_DIR, 'aliases.json');
let memoryCache: ShopAliasEntry[] | null = null;

function persist(items: ShopAliasEntry[]) {
  memoryCache = items;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(ALIASES_FILE, JSON.stringify(items, null, 2), 'utf-8');
  } catch {
    // ignore read-only fs in serverless environments
  }
}

function ensureStore(): ShopAliasEntry[] {
  if (memoryCache && process.env.VERCEL) {
    return memoryCache;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(ALIASES_FILE)) {
      const seeded = memoryCache ? [...memoryCache] : [...SEED_SHOP_ALIASES];
      persist(seeded);
      return seeded;
    }
    const raw = fs.readFileSync(ALIASES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? (parsed as ShopAliasEntry[]) : [...SEED_SHOP_ALIASES];
    memoryCache = list;
    return list;
  } catch {
    if (!memoryCache) memoryCache = [...SEED_SHOP_ALIASES];
    return memoryCache;
  }
}

export function listAliases(): ShopAliasEntry[] {
  return [...ensureStore()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function addAlias(
  entry: Omit<ShopAliasEntry, 'alias_id' | 'created_at'>
): ShopAliasEntry {
  const existing = ensureStore();
  // Avoid duplicating an identical canonical pair
  const duplicate = existing.find(
    (a) =>
      a.canonical_alias.toLowerCase() === entry.canonical_alias.toLowerCase() &&
      a.canonical_upi.toLowerCase() === entry.canonical_upi.toLowerCase()
  );
  if (duplicate) return duplicate;

  const created: ShopAliasEntry = {
    ...entry,
    alias_id: `ALIAS_${Date.now()}`,
    created_at: new Date().toISOString(),
    is_seed: false,
  };
  const updated = [created, ...existing];
  persist(updated);
  return created;
}

export function deleteAlias(aliasId: string): ShopAliasEntry[] {
  const existing = ensureStore();
  const updated = existing.filter((a) => a.alias_id !== aliasId);
  persist(updated);
  return updated;
}
