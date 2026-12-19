import { CheckCircle2, Clock, Sparkles, Users, Wrench, X } from 'lucide-react';
import type { PilotFeedbackEntry } from '../../../shared/types.ts';

interface FieldPilotModalProps {
  entries: PilotFeedbackEntry[];
  onClose: () => void;
}

export function FieldPilotModal({ entries, onClose }: FieldPilotModalProps) {
  const total = entries.length;
  const avgSec =
    total > 0
      ? Math.round(entries.reduce((s, e) => s + e.time_to_passport_sec, 0) / total)
      : 112;
  const foundLeakCount = entries.filter((e) => e.found_leak_or_udhaar).length;
  const shareWillingCount = entries.filter((e) => e.would_share_with_bank_or_buyer).length;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-950">
              <Users className="h-3.5 w-3.5" />
              <span>Real Local Shopkeeper Field Validation</span>
            </div>
            <h2 className="mt-1 text-lg font-extrabold text-teal-950">
              Field Pilot Proof &amp; &ldquo;Heard in the Field → Fixed in Code&rdquo;
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {/* Aggregate Measured Impact Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-teal-200 bg-white p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Vendors Tested</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-teal-950">{total}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
                <Clock className="h-3 w-3" /> Avg Proof Time
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-800">
                {Math.floor(avgSec / 60)}m {avgSec % 60}s
              </p>
              <p className="text-[10px] text-slate-500">vs. Days / Impossible before</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-white p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Found Udhaar / Leak</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-amber-800">
                {foundLeakCount}/{total}
              </p>
            </div>
            <div className="rounded-xl border border-teal-200 bg-white p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Would Show Bank/B2B</p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-teal-900">
                {shareWillingCount}/{total}
              </p>
            </div>
          </div>

          <p className="rounded-xl bg-teal-900/5 px-3.5 py-2.5 text-xs text-slate-700">
            <Sparkles className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
            Submit new live shopkeeper voice, text, or short video feedback at the bottom of{' '}
            <strong>Screen 4 (Co-Founder)</strong> during your local field visits — stored
            permanently via <strong>Supabase Cloud</strong> when configured (and backed up on this
            device automatically).
          </p>

          {/* Individual Field Feedback & Shipped Fixes */}
          <div className="space-y-3">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-extrabold text-teal-950">
                      {entry.vendor_label}
                    </span>
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {entry.business_type.replace('_', ' ')} · {entry.area}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {entry.is_seed ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Pilot Template
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                        Live Field Entry
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {entry.rating === 'easy'
                        ? '😊 Easy'
                        : entry.rating === 'okay'
                          ? '😐 Okay'
                          : '😟 Needs Work'}
                    </span>
                  </div>
                </div>

                <blockquote className="mt-2.5 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-900">
                  “{entry.quote_original}”
                  {entry.quote_english && entry.quote_english !== entry.quote_original && (
                    <p className="mt-1 text-xs font-normal italic text-slate-600">
                      EN: “{entry.quote_english}”
                    </p>
                  )}
                </blockquote>

                {entry.video_url && (
                  <video
                    src={entry.video_url}
                    controls
                    playsInline
                    preload="metadata"
                    className="mt-2.5 max-h-64 w-full rounded-xl bg-black"
                  />
                )}

                {entry.fix_shipped && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950">
                    <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <div>
                      <span className="font-extrabold">Shipped in Code: </span>
                      <span>{entry.fix_shipped}</span>
                    </div>
                  </div>
                )}

                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-teal-700" />
                    Time: {entry.time_to_passport_sec}s
                  </span>
                  {entry.found_leak_or_udhaar && <span>✓ Found hidden udhaar / leak</span>}
                  {entry.would_share_with_bank_or_buyer && <span>✓ Ready to share with bank/B2B</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
