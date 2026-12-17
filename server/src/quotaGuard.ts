import crypto from 'node:crypto';
import type { BusinessProfile, ExtractedTransaction } from '../../shared/types.js';

let roundRobinCursor = 0;

function readConfiguredServerKeys(): string[] {
  const poolRaw = process.env.GEMINI_API_KEYS || '';
  const singleRaw = process.env.GEMINI_API_KEY || '';
  const keys = [...poolRaw.split(','), singleRaw]
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
  return Array.from(new Set(keys));
}

export function getServerKeyCount(): number {
  return readConfiguredServerKeys().length;
}

/**
 * Returns an ordered list of API keys to try for a request.
 * Rotates server keys round-robin across requests so team quota is evenly spread,
 * and prioritizes an optional session BYOK key if provided via `x-gemini-api-key`.
 */
export function getApiKeyPool(overrideKey?: string): string[] {
  const serverKeys = readConfiguredServerKeys();
  const rotated: string[] = [];

  if (serverKeys.length > 0) {
    const start = roundRobinCursor % serverKeys.length;
    roundRobinCursor = (roundRobinCursor + 1) % serverKeys.length;
    for (let i = 0; i < serverKeys.length; i++) {
      rotated.push(serverKeys[(start + i) % serverKeys.length]);
    }
  }

  const trimmedOverride = overrideKey?.trim();
  if (trimmedOverride) {
    return [trimmedOverride, ...rotated.filter((k) => k !== trimmedOverride)];
  }
  return rotated;
}

// --- SHA-256 Extraction Cache (prevents duplicate Gemini quota usage on repeat uploads) ---
interface CachedExtractionEntry {
  model: string;
  transactions: ExtractedTransaction[];
  createdAt: number;
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 40;
const extractionCache = new Map<string, CachedExtractionEntry>();
let cacheHits = 0;

export function computeBundleHash(
  artifacts: Array<{
    source_id: string;
    source_type: string;
    mime_type: string;
    base64_data?: string;
    text_content?: string;
  }>,
  profile: BusinessProfile
): string {
  const hash = crypto.createHash('sha256');
  hash.update(
    JSON.stringify({
      category: profile.category,
      shop: profile.shop_name,
      founder: profile.founder_name,
      artifacts: artifacts.map((a) => ({
        id: a.source_id,
        type: a.source_type,
        mime: a.mime_type,
        text: a.text_content || '',
        mediaLen: a.base64_data?.length || 0,
        mediaSample: a.base64_data ? a.base64_data.slice(0, 4096) + a.base64_data.slice(-2048) : '',
      })),
    })
  );
  return hash.digest('hex');
}

export function getCachedExtraction(hash: string): CachedExtractionEntry | null {
  const entry = extractionCache.get(hash);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
    extractionCache.delete(hash);
    return null;
  }
  cacheHits += 1;
  return entry;
}

export function setCachedExtraction(
  hash: string,
  model: string,
  transactions: ExtractedTransaction[]
): void {
  if (extractionCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = extractionCache.keys().next().value;
    if (oldestKey) extractionCache.delete(oldestKey);
  }
  extractionCache.set(hash, { model, transactions, createdAt: Date.now() });
}

export function getCacheStats(): { size: number; hits: number; ttl_minutes: number } {
  return { size: extractionCache.size, hits: cacheHits, ttl_minutes: CACHE_TTL_MS / 60000 };
}

// --- Per-IP Sliding-Window Rate Limiter ---
const HOUR_MS = 60 * 60 * 1000;
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  bucket: string,
  ip: string,
  limitPerHour: number
): { allowed: boolean; remaining: number; resetInMin: number } {
  const now = Date.now();
  const key = `${bucket}:${ip || 'unknown'}`;
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < HOUR_MS);

  if (recent.length >= limitPerHour) {
    const oldest = recent[0] ?? now;
    const resetInMin = Math.max(1, Math.ceil((HOUR_MS - (now - oldest)) / 60000));
    rateBuckets.set(key, recent);
    return { allowed: false, remaining: 0, resetInMin };
  }

  recent.push(now);
  rateBuckets.set(key, recent);
  return {
    allowed: true,
    remaining: Math.max(0, limitPerHour - recent.length),
    resetInMin: 60,
  };
}
