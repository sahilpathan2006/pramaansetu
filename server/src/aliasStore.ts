import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ShopAliasEntry } from '../../shared/types.js';
import { SEED_SHOP_ALIASES } from '../../shared/sampleDataset.js';
import { isSupabaseConfigured, sbDelete, sbInsert, sbSelect } from './supabaseClient.js';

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

export async function listAliases(): Promise<ShopAliasEntry[]> {
  if (isSupabaseConfigured()) {
    const remote = await sbSelect<ShopAliasEntry>(
      'shop_aliases',
      'select=*&order=created_at.desc&limit=100'
    );
    if (remote) {
      if (remote.length === 0) return [...SEED_SHOP_ALIASES];
      return remote;
    }
  }
  return [...ensureStore()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function addAlias(
  entry: Omit<ShopAliasEntry, 'alias_id' | 'created_at'>
): Promise<ShopAliasEntry> {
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

  if (isSupabaseConfigured()) {
    const inserted = await sbInsert<ShopAliasEntry>('shop_aliases', {
      alias_id: created.alias_id,
      khata_alias: created.khata_alias,
      canonical_alias: created.canonical_alias,
      upi_name: created.upi_name,
      canonical_upi: created.canonical_upi,
      relation_type: created.relation_type,
      is_seed: false,
      created_at: created.created_at,
    });
    if (inserted) return inserted;
  }

  return created;
}

export async function deleteAlias(aliasId: string): Promise<ShopAliasEntry[]> {
  const existing = ensureStore();
  const updated = existing.filter((a) => a.alias_id !== aliasId);
  persist(updated);

  if (isSupabaseConfigured()) {
    await sbDelete('shop_aliases', `alias_id=eq.${encodeURIComponent(aliasId)}`);
  }

  return listAliases();
}
