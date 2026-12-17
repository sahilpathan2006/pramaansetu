import { AlertTriangle, CheckCircle2, Cpu, ShieldCheck, X } from 'lucide-react';
import type {
  ExtractedTransaction,
  ReconciledTransaction,
  TrustPassportMetrics,
} from '../../../shared/types.ts';

interface NeuroSymbolicInspectorProps {
  rawTransactions: ExtractedTransaction[];
  reconciledTransactions: ReconciledTransaction[];
  metrics: TrustPassportMetrics | null;
  extractionMeta: { mode: string; model: string; notes?: string } | null;
  onClose: () => void;
}

export function NeuroSymbolicInspector({
  rawTransactions,
  reconciledTransactions,
  metrics,
  extractionMeta,
  onClose,
}: NeuroSymbolicInspectorProps) {
  const rawInflowNaive = rawTransactions
    .filter((t) => t.category === 'INFLOW_SETTLED')
    .reduce((s, t) => s + t.amount_inr, 0);
  const rawUdhaarNaive = rawTransactions
    .filter((t) => t.category === 'PENDING_UDHAAR')
    .reduce((s, t) => s + t.amount_inr, 0);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-slate-950 text-slate-100 shadow-2xl ring-1 ring-white/15">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-teal-500/20 p-2 text-teal-300">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                Technical Judge Engineering Proof
              </span>
              <h2 className="text-base font-extrabold text-white">
                Neuro-Symbolic Inspector: Raw LLM Perception vs. Deterministic Truth
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {/* Hallucination & Double-Counting Prevention Comparison */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-rose-300">
                <AlertTriangle className="h-4 w-4" />
                <span>Naive / Unguarded LLM Prompting (What Other Teams Ship)</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-400">Naive Summed Inflow</p>
                  <p className="font-mono text-xl font-extrabold text-rose-300">
                    ₹{rawInflowNaive.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-rose-200/80">
                    Inflated by cross-channel Khata + UPI double-counting
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Naive Pending Udhaar</p>
                  <p className="font-mono text-xl font-extrabold text-rose-300">
                    ₹{rawUdhaarNaive.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-rose-200/80">
                    Fails to clear udhaar settled via later UPI screenshot
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                <span>PramaanSetu Neuro-Symbolic Engine (Zero LLM Math)</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-slate-400">Deterministic Verified Inflow</p>
                  <p className="font-mono text-xl font-extrabold text-emerald-300">
                    ₹{(metrics?.verified_inflow_inr ?? rawInflowNaive).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-emerald-200/80">
                    Prevented ₹{(metrics?.duplicate_prevented_inr ?? 0).toLocaleString('en-IN')}{' '}
                    double-count &amp; upgraded to Tier-1
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">True Pending Udhaar</p>
                  <p className="font-mono text-xl font-extrabold text-emerald-300">
                    ₹{(metrics?.pending_udhaar_inr ?? rawUdhaarNaive).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-emerald-200/80">
                    Auto-cleared {metrics?.settled_udhaar_count ?? 0} settled udhaar · Forensic{' '}
                    {metrics?.forensic_report.score ?? 100}/100
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Pipeline Architecture & Guardrail Contract */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-teal-300">
                Active Pipeline: {extractionMeta?.model || 'sunita-tai-benchmark-v1'} (
                {extractionMeta?.mode || 'sample_dataset'})
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Pre-LLM Regex PII Scrubbing Active
              </span>
            </div>
            <div className="mt-2.5 grid gap-2 text-[11px] text-slate-300 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-800/70 p-2.5">
                <strong className="text-white">1. Perception</strong>
                <p>Gemini 2.5 Flash extracts atomic rows + box_2d + canonical Latin names.</p>
              </div>
              <div className="rounded-lg bg-slate-800/70 p-2.5">
                <strong className="text-white">2. Corroboration</strong>
                <p>Matches Devanagari Khata ↔ UPI UTR within ±24h &amp; elevates to Tier-1.</p>
              </div>
              <div className="rounded-lg bg-slate-800/70 p-2.5">
                <strong className="text-white">3. Forensic Audit</strong>
                <p>Scores UTR integrity, organic amounts, cost realism &amp; edit tampering.</p>
              </div>
              <div className="rounded-lg bg-slate-800/70 p-2.5">
                <strong className="text-white">4. Proof Binding</strong>
                <p>SHA-256 Trust Hash + QR Verifier View + KPI→tx_id→box_2d drilldown.</p>
              </div>
            </div>
          </div>

          {/* Live Side-by-Side JSON Contract Diff */}
          {rawTransactions.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1.5 text-[11px] font-extrabold uppercase text-slate-400">
                  Raw Extracted JSON ({rawTransactions.length} rows — before deterministic engine)
                </p>
                <pre className="max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-900 p-3 font-mono text-[10px] text-amber-200">
                  {JSON.stringify(rawTransactions.slice(0, 4), null, 2)}
                </pre>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-extrabold uppercase text-slate-400">
                  Reconciled Canonical JSON (Proof Tiers, Linked Boxes &amp; Status)
                </p>
                <pre className="max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-900 p-3 font-mono text-[10px] text-emerald-300">
                  {JSON.stringify(
                    reconciledTransactions.slice(0, 4).map((t) => ({
                      tx_id: t.tx_id,
                      amount_inr: t.amount_inr,
                      proof_tier: t.proof_tier,
                      reconciliation_status: t.reconciliation_status,
                      linked_source_ids: t.linked_source_ids,
                      upi_utr: t.upi_utr,
                      box_2d: t.box_2d,
                    })),
                    null,
                    2
                  )}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
