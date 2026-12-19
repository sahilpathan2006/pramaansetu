import { useState } from 'react';
import {
  Archive,
  CalendarDays,
  CheckCircle2,
  FolderOpen,
  Layers,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { SavedBusinessSnapshot } from '../../../shared/types.ts';

interface ReportVaultModalProps {
  sessions: SavedBusinessSnapshot[];
  onLoadSession: (snap: SavedBusinessSnapshot) => void;
  onMergeSessions: (selected: SavedBusinessSnapshot[]) => void;
  onDeleteSession: (snapshotId: string) => void;
  onClose: () => void;
}

export function ReportVaultModal({
  sessions,
  onLoadSession,
  onMergeSessions,
  onDeleteSession,
  onClose,
}: ReportVaultModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const totalDays = sessions.reduce((s, x) => s + (x.active_days || 0), 0);
  const totalInflow = sessions.reduce((s, x) => s + (x.verified_inflow_inr || 0), 0);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedSessions = sessions.filter(
    (s) =>
      selectedIds.includes(s.snapshot_id) &&
      (s.raw_transactions.length > 0 || s.transactions.length > 0)
  );

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[#FAF8F4] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-teal-900">
              <Archive className="h-3.5 w-3.5" />
              <span>Owner Report Vault · Device + Cloud Synced</span>
            </div>
            <h2 className="mt-1 text-lg font-extrabold text-teal-950">
              All Saved Khata Cycles &amp; Trust Passports
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close vault"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-3 gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-2.5">
            <p className="text-[10px] font-bold uppercase text-slate-500">Saved Reports</p>
            <p className="mt-0.5 font-mono text-lg font-extrabold text-teal-950 sm:text-xl">
              {sessions.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <CalendarDays className="h-3 w-3" /> Active Days
            </p>
            <p className="mt-0.5 font-mono text-lg font-extrabold text-emerald-800 sm:text-xl">
              {totalDays}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <TrendingUp className="h-3 w-3" /> Total Inflow
            </p>
            <p className="mt-0.5 font-mono text-base font-extrabold text-teal-900 sm:text-xl">
              ₹{totalInflow.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Saved Report Cards */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-200">
            <Layers className="mr-1 inline h-3.5 w-3.5 text-amber-700" />
            Uploading a new Khata never deletes old reports. Tick <strong>2 or more cycles</strong>{' '}
            below to merge them into one combined <strong>Monthly Trust Passport</strong>{' '}
            (overlapping UTRs &amp; orders are deduplicated automatically).
          </p>

          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              No saved reports yet. Reconcile a Khata page and it will appear here automatically.
            </div>
          ) : (
            sessions.map((snap) => {
              const hasRows =
                snap.raw_transactions.length > 0 || snap.transactions.length > 0;
              const checked = selectedIds.includes(snap.snapshot_id);
              const savedDate = new Date(snap.saved_at).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={snap.snapshot_id}
                  className={`rounded-2xl border bg-white p-4 shadow-2xs transition ${
                    checked ? 'border-teal-700 ring-1 ring-teal-700/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <input
                        type="checkbox"
                        disabled={!hasRows}
                        checked={checked}
                        onChange={() => toggleSelect(snap.snapshot_id)}
                        className="mt-1 h-4 w-4 shrink-0 accent-teal-800 disabled:opacity-40"
                        aria-label={`Select ${snap.label} for merging`}
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold text-teal-950">
                          {snap.label}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {snap.profile?.founder_name} · Saved {savedDate} ·{' '}
                          {snap.active_days} active day(s)
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-900">
                      Score {snap.forensic_score}/100
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg bg-emerald-50/70 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold text-emerald-900">Inflow</p>
                      <p className="font-mono font-extrabold text-emerald-950">
                        ₹{snap.verified_inflow_inr.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold text-slate-600">Expenses</p>
                      <p className="font-mono font-extrabold text-slate-900">
                        ₹{snap.operating_expenses_inr.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="rounded-lg bg-teal-50/70 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold text-teal-900">Net Surplus</p>
                      <p className="font-mono font-extrabold text-teal-950">
                        ₹{snap.net_surplus_inr.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="rounded-lg bg-rose-50/70 px-2.5 py-1.5">
                      <p className="text-[10px] font-semibold text-rose-900">Udhaar</p>
                      <p className="font-mono font-extrabold text-rose-950">
                        ₹{snap.pending_udhaar_inr.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {hasRows
                        ? `${snap.transactions.length || snap.raw_transactions.length} row(s) stored`
                        : 'Summary baseline (no itemized rows)'}
                    </span>
                    <div className="flex items-center gap-2">
                      {hasRows && (
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSession(snap);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-teal-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Open Passport</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds((prev) => prev.filter((id) => id !== snap.snapshot_id));
                          onDeleteSession(snap.snapshot_id);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        aria-label={`Delete ${snap.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Multi-Cycle Merge Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3.5">
          <div className="text-xs text-slate-600">
            {selectedSessions.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-bold text-teal-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {selectedSessions.length} cycle(s) selected for combining
              </span>
            ) : (
              <span>Select 2+ cycles to combine into 1 Monthly Trust Passport</span>
            )}
          </div>
          <button
            type="button"
            disabled={selectedSessions.length < 2}
            onClick={() => onMergeSessions(selectedSessions)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-teal-950 shadow-xs transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Layers className="h-4 w-4" />
            <span>
              Combine {selectedSessions.length >= 2 ? selectedSessions.length : ''} Reports →
              Monthly Passport
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
