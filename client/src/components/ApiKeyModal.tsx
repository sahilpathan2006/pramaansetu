import { useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, ShieldCheck, X } from 'lucide-react';
import {
  fetchHealthApi,
  getSessionByokKey,
  setSessionByokKey,
  type ServerHealthStatus,
} from '../utils/api.ts';

interface ApiKeyModalProps {
  onClose: () => void;
  onKeyChange: (active: boolean) => void;
}

export function ApiKeyModal({ onClose, onKeyChange }: ApiKeyModalProps) {
  const [health, setHealth] = useState<ServerHealthStatus | null>(null);
  const [keyInput, setKeyInput] = useState(() => getSessionByokKey());
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchHealthApi().then(setHealth);
  }, []);

  const handleSave = () => {
    setSessionByokKey(keyInput);
    const active = Boolean(keyInput.trim());
    onKeyChange(active);
    setSavedNotice(
      active
        ? 'Backup Gemini key saved for this browser session (never stored on server).'
        : 'Cleared session backup key — using server pool.'
    );
  };

  const handleClear = () => {
    setKeyInput('');
    setSessionByokKey('');
    onKeyChange(false);
    setSavedNotice('Cleared session backup key — using server key pool.');
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-teal-900 p-2 text-amber-300">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-teal-950">
                API Quota Guard &amp; Optional Backup Key
              </h2>
              <p className="text-[11px] text-slate-500">
                Protects public deployments from quota exhaustion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Server Quota Protection Status */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-extrabold text-emerald-950">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>Live Server Quota Protection</span>
            </div>
            {health ? (
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-700">
                <div>
                  <span className="font-bold text-slate-900">Team Key Pool:</span>{' '}
                  {health.server_key_count} active key(s)
                </div>
                <div>
                  <span className="font-bold text-slate-900">Primary Model:</span> {health.model}
                </div>
                <div className="flex items-center gap-1">
                  <Database className="h-3 w-3 text-teal-700" />
                  <span>
                    <strong>SHA-256 Cache:</strong> {health.cache?.hits ?? 0} saved hit(s)
                  </span>
                </div>
                <div>
                  <span className="font-bold text-slate-900">Public Limit:</span>{' '}
                  {health.rate_limit_extract_per_hour ?? 10} scans/hr/IP
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-600">
                Backend API unreachable — 1-Click Sample Mode &amp; Deterministic Q&amp;A remain
                100% functional offline.
              </p>
            )}
          </div>

          {/* Optional Session BYOK Override */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-slate-800">
              Optional Backup Gemini API Key (BYOK — Session Only)
            </label>
            <p className="text-[11px] text-slate-500">
              If public server quota is ever exhausted during a live demo, paste a backup Google AI
              Studio key here. It stays in your browser&apos;s{' '}
              <code className="font-mono">sessionStorage</code> and bypasses the public IP limit.
            </p>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIzaSy... (optional)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-xs focus:border-teal-700 focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 rounded-xl bg-teal-900 py-2 font-extrabold text-white hover:bg-teal-800"
              >
                Save for This Session
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="rounded-xl border border-slate-300 px-3.5 py-2 font-bold text-slate-700 hover:bg-slate-50"
              >
                Clear
              </button>
            </div>
            {savedNotice && (
              <p className="flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-2 text-[11px] font-semibold text-teal-900">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{savedNotice}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
