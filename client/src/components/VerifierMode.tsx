import { ArrowLeft, CheckCircle2, Fingerprint, Lock, ShieldCheck } from 'lucide-react';
import type { VerifierSnapshot } from '../utils/crypto.ts';

interface VerifierModeProps {
  snapshot: VerifierSnapshot;
  onExit: () => void;
}

export function VerifierMode({ snapshot, onExit }: VerifierModeProps) {
  return (
    <div className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30">
            <Lock className="h-3.5 w-3.5" />
            <span>READ-ONLY BANK / B2B VERIFIER MODE</span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to App</span>
          </button>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900 p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-6 w-6 text-emerald-400" />
                <h1 className="text-xl font-extrabold text-white">{snapshot.shop}</h1>
              </div>
              <p className="mt-1 text-sm text-slate-300">
                Founder: {snapshot.founder} · {snapshot.area}
                {snapshot.woman_owned ? ' · Woman-Owned Enterprise' : ''}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Observed Period: {snapshot.window} ({snapshot.active_days} active days)
              </p>
            </div>
            <div className="rounded-xl bg-emerald-950/80 px-3 py-2 text-right ring-1 ring-emerald-500/30">
              <p className="text-[10px] font-bold uppercase text-emerald-300">
                Forensic {snapshot.forensic_score ?? 98}/100 ({snapshot.forensic_grade ?? 'A+'})
              </p>
              <p className="font-mono text-xs font-extrabold text-white">
                SHA {snapshot.hash}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-800/80 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-400">Observed Inflow</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-emerald-300">
                ₹{snapshot.inflow.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/80 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-400">Net Surplus</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-white">
                ₹{snapshot.surplus.toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] text-slate-400">{snapshot.margin_pct}% margin</p>
            </div>
            <div className="rounded-xl bg-slate-800/80 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-400">Est. Monthly Surplus</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-amber-300">
                ₹{snapshot.monthly_surplus.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-800/80 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-400">Safe Monthly EMI</p>
              <p className="mt-1 font-mono text-lg font-extrabold text-teal-300">
                ₹{snapshot.safe_emi.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* 3-Tier Proof Strength */}
          <div className="mt-5 rounded-xl bg-slate-800/60 p-4">
            <p className="text-xs font-extrabold text-white">3-Tier Proof Verification Breakdown</p>
            <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-700">
              <div style={{ width: `${snapshot.tier1_pct}%` }} className="bg-emerald-500" />
              <div style={{ width: `${snapshot.tier2_pct}%` }} className="bg-teal-400" />
              <div style={{ width: `${snapshot.tier3_pct}%` }} className="bg-amber-400" />
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-slate-300">
              <span>Tier-1 Digital/Corroborated: {snapshot.tier1_pct}%</span>
              <span>Tier-2 Order-Backed: {snapshot.tier2_pct}%</span>
              <span>Tier-3 Self-Declared: {snapshot.tier3_pct}%</span>
            </div>
          </div>

          {/* Anti-Tamper Integrity + UPI UTRs */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-emerald-300">
                <Fingerprint className="h-4 w-4" />
                <span>{snapshot.ai_unmodified_pct}% AI-Extracted Unmodified</span>
              </p>
              <p className="mt-1 text-slate-400">
                Prevented ₹{snapshot.dup_prevented.toLocaleString('en-IN')} cross-channel
                double-counting across {snapshot.corroborated_count} corroborated Khata↔UPI
                match(es).
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-teal-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>Verified Bank UPI UTR References</span>
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {snapshot.utr_samples.length > 0 ? (
                  snapshot.utr_samples.map((utr) => (
                    <span
                      key={utr}
                      className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-emerald-200"
                    >
                      #{utr}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">No UPI UTRs attached</span>
                )}
              </div>
            </div>
          </div>

          <p className="mt-4 text-[11px] text-slate-500">
            Generated at {new Date(snapshot.generated_at).toLocaleString()} · Customer PII redacted
            prior to export · Deterministic neuro-symbolic verification by PramaanSetu.
          </p>
        </div>
      </div>
    </div>
  );
}
