/**
 * Zero-dependency Supabase REST & Storage client using native Node fetch.
 * Gracefully returns null/false when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are unset
 * so local/demo deployments keep working seamlessly without external dependencies.
 */

function getConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getConfig() !== null;
}

function buildHeaders(key: string, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function sbSelect<T>(table: string, query = 'select=*'): Promise<T[] | null> {
  const cfg = getConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${encodeURIComponent(table)}?${query}`, {
      headers: buildHeaders(cfg.key),
    });
    if (!res.ok) {
      console.warn(`Supabase select ${table} failed: ${res.status}`);
      return null;
    }
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : null;
  } catch (err) {
    console.warn(`Supabase select ${table} error:`, err instanceof Error ? err.message : err);
    return null;
  }
}

export async function sbInsert<T>(
  table: string,
  row: Record<string, unknown>
): Promise<T | null> {
  const cfg = getConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${encodeURIComponent(table)}`, {
      method: 'POST',
      headers: buildHeaders(cfg.key, {
        Prefer: 'return=representation,resolution=merge-duplicates',
      }),
      body: JSON.stringify(row),
    });
    if (!res.ok) {
      console.warn(`Supabase insert ${table} failed: ${res.status}`);
      return null;
    }
    const data = await res.json();
    if (Array.isArray(data) && data[0]) return data[0] as T;
    return null;
  } catch (err) {
    console.warn(`Supabase insert ${table} error:`, err instanceof Error ? err.message : err);
    return null;
  }
}

export async function sbDelete(table: string, filterQuery: string): Promise<boolean> {
  const cfg = getConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${encodeURIComponent(table)}?${filterQuery}`, {
      method: 'DELETE',
      headers: buildHeaders(cfg.key),
    });
    if (!res.ok) {
      console.warn(`Supabase delete ${table} failed: ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`Supabase delete ${table} error:`, err instanceof Error ? err.message : err);
    return false;
  }
}

const ALLOWED_VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v']);

export async function sbCreateSignedVideoUploadUrl(
  fileName: string,
  _contentType = 'video/mp4'
): Promise<{ signedUrl: string; publicUrl: string; path: string } | null> {
  const cfg = getConfig();
  if (!cfg) return null;

  const rawExt = (fileName.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = ALLOWED_VIDEO_EXTS.has(rawExt) ? rawExt : 'mp4';
  const rand = Math.random().toString(36).slice(2, 8);
  const objectPath = `feedback/${Date.now()}_${rand}.${ext}`;

  try {
    const res = await fetch(
      `${cfg.url}/storage/v1/object/upload/sign/pilot-videos/${objectPath}`,
      {
        method: 'POST',
        headers: buildHeaders(cfg.key),
        body: JSON.stringify({}),
      }
    );
    if (!res.ok) {
      console.warn(`Supabase sign upload failed: ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { url?: string };
    if (!data?.url) return null;

    const signedUrl = data.url.startsWith('http')
      ? data.url
      : data.url.startsWith('/storage/v1/')
        ? `${cfg.url}${data.url}`
        : `${cfg.url}/storage/v1${data.url.startsWith('/') ? '' : '/'}${data.url}`;

    const publicUrl = `${cfg.url}/storage/v1/object/public/pilot-videos/${objectPath}`;
    return { signedUrl, publicUrl, path: objectPath };
  } catch (err) {
    console.warn('Supabase sign upload error:', err instanceof Error ? err.message : err);
    return null;
  }
}
