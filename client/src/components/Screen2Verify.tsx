import { useState } from 'react';
import {
  AlertTriangle,
  BookUser,
  CheckCircle2,
  Edit3,
  Eye,
  GitMerge,
  ShieldCheck,
  Table2,
  Trash2,
  UserCheck,
  Volume2,
} from 'lucide-react';
import type {
  EvidenceArtifact,
  Language,
  PossibleMatchCandidate,
  ReconciledTransaction,
  ReconciliationEvent,
  ShopAliasEntry,
  TrustPassportMetrics,
} from '../../../shared/types.ts';
import { t } from '../../../shared/i18n.ts';
import { BoundingBoxViewer } from './BoundingBoxViewer.tsx';
import { speakVernacular } from '../utils/audio.ts';

interface Screen2VerifyProps {
  lang: Language;
  artifacts: EvidenceArtifact[];
  transactions: ReconciledTransaction[];
  events: ReconciliationEvent[];
  possibleMatches: PossibleMatchCandidate[];
  aliases: ShopAliasEntry[];
  metrics: TrustPassportMetrics;
  extractionMeta: { mode: string; model: string; notes?: string } | null;
  onConfirmTx: (txId: string) => void;
  onEditAmount: (txId: string, newAmount: number) => void;
  onDeleteTx: (txId: string) => void;
  onConfirmProxyMatch: (candidate: PossibleMatchCandidate) => void;
  onDismissProxyMatch: (candidateId: string) => void;
  onDeleteAlias: (aliasId: string) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Screen2Verify({
  lang,
  artifacts,
  transactions,
  events,
  possibleMatches,
  aliases,
  metrics,
  extractionMeta,
  onConfirmTx,
  onEditAmount,
  onDeleteTx,
  onConfirmProxyMatch,
  onDismissProxyMatch,
  onDeleteAlias,
  onBack,
  onNext,
}: Screen2VerifyProps) {
  const [viewMode, setViewMode] = useState<'founder' | 'auditor'>('founder');
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [draftAmount, setDraftAmount] = useState('');
  const [showAliasBook, setShowAliasBook] = useState(false);

  const artifactById = new Map(artifacts.map((a) => [a.source_id, a]));
  const activeTxs = transactions.filter((tx) => tx.reconciliation_status === 'ACTIVE');
  const reviewQueue = activeTxs.filter((tx) => tx.needs_review && !tx.user_confirmed);
  const autoVerifiedCount = activeTxs.length - reviewQueue.length;

  const saveEdit = (txId: string) => {
    const val = Math.round(Number(draftAmount));
    if (val > 0) {
      onEditAmount(txId, val);
    }
    setEditingTxId(null);
    setDraftAmount('');
  };

  const tierBadge = (tier: ReconciledTransaction['proof_tier']) => {
    if (tier === 'TIER_1_CORROBORATED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
          <ShieldCheck className="h-3 w-3" /> Tier 1 · Digital/Corroborated
        </span>
      );
    }
    if (tier === 'TIER_2_ORDER_BACKED') {
      return (
        <span className="inline-flex items-center rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-900">
          Tier 2 · Order-Backed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
        Tier 3 · Self-Declared
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Before vs After Deterministic Reconciliation Banner */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-amber-50 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-700 p-2.5 text-white">
              <GitMerge className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-teal-950">
                Neuro-Symbolic Reconciliation Complete
                {extractionMeta?.mode ? ` · ${extractionMeta.mode}` : ''}
              </h2>
              <p className="text-xs text-slate-700">
                Before Dedup:{' '}
                <span className="font-mono line-through text-slate-500">
                  ₹{metrics.raw_inflow_before_dedup_inr.toLocaleString('en-IN')}
                </span>{' '}
                → Verified Observed Inflow:{' '}
                <span className="font-mono text-sm font-extrabold text-emerald-800">
                  ₹{metrics.verified_inflow_inr.toLocaleString('en-IN')}
                </span>{' '}
                (Prevented{' '}
                <strong>₹{metrics.duplicate_prevented_inr.toLocaleString('en-IN')}</strong>{' '}
                double-counting · <strong>{metrics.corroborated_match_count}</strong> Khata↔UPI
                corroborated · Cleared <strong>{metrics.settled_udhaar_count}</strong> settled
                udhaar)
              </p>
            </div>
          </div>

          {/* Dual-Mode UX Switcher: Founder Mode vs Auditor Mode */}
          <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 text-xs font-bold shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode('founder')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                viewMode === 'founder'
                  ? 'bg-teal-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{t(lang, 'founderMode')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('auditor')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                viewMode === 'auditor'
                  ? 'bg-teal-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'auditorMode')}</span>
            </button>
          </div>
        </div>
        {extractionMeta?.notes && (
          <p className="mt-2 overflow-hidden break-words rounded-lg bg-amber-100/70 px-3 py-1.5 text-[11px] font-medium text-amber-950">
            {extractionMeta.notes}
          </p>
        )}
      </section>

      {/* FOUNDER MODE: Zero Tables — Simple Card Triage for Low-Literacy Mobile UX */}
      {viewMode === 'founder' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-white px-4 py-3.5 shadow-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  {lang === 'mr'
                    ? `${autoVerifiedCount} नोंदी आपोआप तपासल्या आहेत ✓`
                    : lang === 'hi'
                      ? `${autoVerifiedCount} एंट्री अपने आप सत्यापित हो गई हैं ✓`
                      : lang === 'kn'
                        ? `${autoVerifiedCount} ದಾಖಲೆಗಳು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ದೃಢೀಕರಿಸಲ್ಪಟ್ಟಿವೆ ✓`
                        : `${autoVerifiedCount} entries auto-verified with high confidence`}
                </p>
                <p className="text-xs text-slate-600">
                  {reviewQueue.length > 0
                    ? lang === 'mr'
                      ? `फक्त ${reviewQueue.length} अस्पष्ट नोंद खाली तपासा — बाकी सर्व तयार आहे.`
                      : lang === 'hi'
                        ? `नीचे केवल ${reviewQueue.length} धुंधली एंट्री जांचें — बाकी सब तैयार है।`
                        : lang === 'kn'
                          ? `ಕೆಳಗೆ ಕೇವಲ ${reviewQueue.length} ಅಸ್ಪಷ್ಟ ದಾಖಲೆ(ಗಳನ್ನು) ಪರಿಶೀಲಿಸಿ.`
                          : `Only ${reviewQueue.length} item(s) need your quick confirmation below.`
                    : 'All items confirmed! You are ready to lock your Trust Passport.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAliasBook((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-teal-800/20 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100"
            >
              <BookUser className="h-3.5 w-3.5" />
              <span>Alias Book ({aliases.length})</span>
            </button>
          </div>

          {/* Persistent Shop Alias Book (Nickname / Family Proxy Memory) */}
          {showAliasBook && (
            <div className="rounded-2xl border border-teal-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-950">
                    Learned Shop Alias Book ({aliases.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Nicknames, relational notes (&ldquo;Vimla ki bahu&rdquo;) &amp; family proxy
                    UPIs remembered across future uploads
                  </p>
                </div>
              </div>
              {aliases.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No saved aliases yet. Confirm any proxy/nickname card below to save it
                  automatically.
                </p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {aliases.map((al) => (
                    <div
                      key={al.alias_id}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-bold text-slate-900">{al.khata_alias}</span>
                      <span className="text-teal-700">↔</span>
                      <span className="font-bold text-emerald-900">{al.upi_name}</span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                        {al.relation_type.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteAlias(al.alias_id)}
                        className="text-slate-400 hover:text-rose-600"
                        title="Remove alias"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Possible Nickname / Family-Proxy / Bundled / Partial Udhaar Cards */}
          {possibleMatches.map((pm) => {
            const pmText =
              lang === 'mr'
                ? pm.reason_mr
                : lang === 'hi'
                  ? pm.reason_hi
                  : lang === 'kn'
                    ? pm.reason_kn
                    : pm.reason_en;
            return (
              <div
                key={pm.candidate_id}
                className="rounded-2xl border-2 border-teal-600 bg-gradient-to-br from-teal-50/70 via-white to-amber-50/40 p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="rounded-lg bg-teal-900 p-1.5 text-amber-300">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-extrabold uppercase tracking-wide text-teal-950">
                      {pm.match_kind === 'UDHAAR_PARTIAL_PROXY'
                        ? 'Partial Payment Match'
                        : pm.match_kind === 'UDHAAR_BUNDLED_PROXY'
                          ? 'Bundled Udhaar + Proxy Match'
                          : pm.match_kind === 'CORROBORATION_PROXY'
                            ? 'Possible Nickname / Alias Match'
                            : pm.match_kind === 'AMBIGUOUS_NAME'
                              ? 'Same-Name Disambiguation'
                              : 'Possible Family / Proxy Payer'}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                      {pm.suggested_relation.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakVernacular(pmText, lang)}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-950 hover:bg-amber-200"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'listen')}</span>
                  </button>
                </div>

                <p className="mt-2.5 text-sm font-semibold leading-relaxed text-slate-800">
                  {pmText}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-white p-2.5 text-xs ring-1 ring-slate-200">
                  <span className="rounded bg-amber-50 px-2 py-1 font-bold text-amber-950">
                    Diary / Chat: {pm.khata_counterparty} (₹{pm.khata_amount_inr})
                  </span>
                  <span className="font-bold text-teal-800">↔</span>
                  <span className="rounded bg-emerald-50 px-2 py-1 font-bold text-emerald-950">
                    UPI Receipt: {pm.upi_counterparty} (₹{pm.upi_amount_inr})
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onConfirmProxyMatch(pm)}
                    className="rounded-xl bg-teal-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-teal-800"
                  >
                    {pm.match_kind === 'UDHAAR_PARTIAL_PROXY'
                      ? `Yes — Reduce Udhaar to ₹${pm.remaining_udhaar_after_inr} ✓`
                      : pm.match_kind === 'AMBIGUOUS_NAME'
                        ? 'Yes — Link This Entry ✓'
                        : 'Yes — Link & Remember Forever ✓'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissProxyMatch(pm.candidate_id)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    No — Different Customers
                  </button>
                </div>
              </div>
            );
          })}

          {/* Blurry / Low-Confidence Exception Cards with Cropped Photo Zoom! */}
          {reviewQueue.map((tx) => {
            const art = artifactById.get(tx.source_id);
            const isEditing = editingTxId === tx.tx_id;
            const voicePrompt =
              lang === 'mr'
                ? `${tx.counterparty_masked} यांची नोंद ₹${tx.amount_inr} आहे का? अक्षर थोडं अस्पष्ट आहे, कृपया तपासा.`
                : lang === 'hi'
                  ? `क्या ${tx.counterparty_masked} की एंट्री ₹${tx.amount_inr} है? लिखावट थोड़ी धुंधली है, कृपया जांचें।`
                  : lang === 'kn'
                    ? `${tx.counterparty_masked} ಅವರ ದಾಖಲೆ ₹${tx.amount_inr} ಸರಿಯೇ? ಕೈಬರಹ ಸ್ವಲ್ಪ ಅಸ್ಪಷ್ಟವಾಗಿದೆ, ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.`
                    : `Please confirm: is the entry for ${tx.counterparty_masked} equal to ₹${tx.amount_inr}?`;

            return (
              <div
                key={tx.tx_id}
                className="rounded-2xl border-2 border-amber-400 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                    <span className="text-sm font-extrabold text-amber-950">
                      {lang === 'mr'
                        ? 'अस्पष्ट अक्षर तपासणी'
                        : lang === 'hi'
                          ? 'धुंधली लिखावट जांच'
                          : lang === 'kn'
                            ? 'ಅಸ್ಪಷ್ಟ ಕೈಬರಹ ಪರಿಶೀಲನೆ'
                            : 'Quick Handwriting Check'}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      Confidence {Math.round(tx.confidence * 100)}%
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakVernacular(voicePrompt, lang)}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950 hover:bg-amber-200"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'listen')}</span>
                  </button>
                </div>

                {/* Cropped Photo Zoom right onto the exact handwritten line */}
                <BoundingBoxViewer
                  artifact={art}
                  box2d={tx.box_2d}
                  excerpt={tx.source_excerpt}
                  zoomToBox
                />

                <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-3.5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      {tx.date} · {tx.category.replace('_', ' ')}
                    </p>
                    <p className="text-base font-extrabold text-slate-900">
                      {tx.counterparty_masked} —{' '}
                      <span className="text-teal-900">₹{tx.amount_inr.toLocaleString('en-IN')}</span>
                    </p>
                    {tx.review_reason && (
                      <p className="text-xs text-amber-800">{tx.review_reason}</p>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={draftAmount}
                        onChange={(e) => setDraftAmount(e.target.value)}
                        className="w-28 rounded-xl border border-teal-700 bg-white px-3 py-2 text-sm font-bold"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => saveEdit(tx.tx_id)}
                        className="rounded-xl bg-teal-900 px-4 py-2 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onConfirmTx(tx.tx_id)}
                        className="rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-800"
                      >
                        {t(lang, 'confirmCard')} (₹{tx.amount_inr})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTxId(tx.tx_id);
                          setDraftAmount(String(tx.amount_inr));
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'editAmount')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTx(tx.tx_id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        title="Discard accidental or crossed-out row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Discard</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Cross-Channel Reconciliation Story Cards */}
          {events.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Smart Proof Reconciliation Catches ({events.length})
              </h3>
              {events.map((ev) => (
                <div
                  key={ev.event_id}
                  className="flex items-start gap-3 rounded-2xl border border-teal-200 bg-white p-4 shadow-xs"
                >
                  <div
                    className={`mt-0.5 rounded-lg p-2 ${
                      ev.type === 'CORROBORATED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-teal-100 text-teal-800'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                        {ev.type === 'CORROBORATED'
                          ? 'TIER-1 CORROBORATED UPGRADE'
                          : ev.type === 'UDHAAR_SETTLED'
                            ? 'UDHAAR AUTO-CLEARED'
                            : 'UTR DUPLICATE REMOVED'}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-600">
                        ₹{ev.amount_inr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-800">
                      {lang === 'mr'
                        ? ev.summary_mr
                        : lang === 'hi'
                          ? ev.summary_hi
                          : lang === 'kn'
                            ? ev.summary_kn
                            : ev.summary_en}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* AUDITOR MODE: Complete Transparent Multi-Source Ledger Table */
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase text-slate-600">
                <tr>
                  <th className="px-3.5 py-3">Date & ID</th>
                  <th className="px-3.5 py-3">Counterparty (Masked)</th>
                  <th className="px-3.5 py-3">Item / UTR Proof</th>
                  <th className="px-3.5 py-3">Class</th>
                  <th className="px-3.5 py-3">Proof Tier & Sources</th>
                  <th className="px-3.5 py-3 text-right">Amount (₹)</th>
                  <th className="px-3.5 py-3 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => {
                  const inactive = tx.reconciliation_status !== 'ACTIVE';
                  const isEditing = editingTxId === tx.tx_id;
                  return (
                    <tr
                      key={tx.tx_id}
                      className={inactive ? 'bg-slate-50/80 text-slate-400' : 'hover:bg-teal-50/30'}
                    >
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono">
                        <div>{tx.date}</div>
                        <div className="text-[10px] text-slate-400">{tx.tx_id}</div>
                      </td>
                      <td className="px-3.5 py-3 font-bold text-slate-900">
                        <div className={inactive ? 'line-through text-slate-400' : ''}>
                          {tx.counterparty_masked}
                        </div>
                        <div className="text-[10px] font-normal text-slate-500">
                          Canonical: {tx.canonical_latin_name}
                        </div>
                      </td>
                      <td className="max-w-xs px-3.5 py-3">
                        <div className="truncate font-medium text-slate-700">{tx.raw_item_note}</div>
                        {tx.upi_utr && (
                          <div className="font-mono text-[10px] font-bold text-emerald-700">
                            UTR #{tx.upi_utr}
                          </div>
                        )}
                        {tx.reconciliation_note && (
                          <div className="text-[10px] text-teal-800">{tx.reconciliation_note}</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            tx.category === 'INFLOW_SETTLED'
                              ? 'bg-emerald-50 text-emerald-800'
                              : tx.category === 'OPERATING_EXPENSE'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-rose-50 text-rose-800'
                          }`}
                        >
                          {tx.category}
                        </span>
                        {inactive && (
                          <div className="mt-1 text-[10px] font-bold text-amber-700">
                            {tx.reconciliation_status}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <div>{tierBadge(tx.proof_tier)}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {tx.linked_source_ids.map((sid) => (
                            <span
                              key={sid}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                            >
                              {sid}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right font-mono text-sm font-extrabold">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1">
                            <input
                              type="number"
                              value={draftAmount}
                              onChange={(e) => setDraftAmount(e.target.value)}
                              className="w-20 rounded border border-teal-700 px-1.5 py-1 text-right text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => saveEdit(tx.tx_id)}
                              className="rounded bg-teal-900 px-2 py-1 text-[10px] text-white"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <span className={inactive ? 'line-through' : 'text-slate-900'}>
                            ₹{tx.amount_inr.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right">
                        {!inactive && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTxId(tx.tx_id);
                                setDraftAmount(String(tx.amount_inr));
                              }}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTx(tx.tx_id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
                              title="Discard crossed-out or accidental entry"
                              aria-label={`Discard ${tx.tx_id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        {tx.edit_history.length > 0 && (
                          <div className="mt-1 text-[10px] font-semibold text-amber-700">
                            Edited ({tx.edit_history.length})
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          {t(lang, 'back')}
        </button>
        <button
          type="button"
          onClick={onNext}
          className="rounded-xl bg-teal-900 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-teal-800"
        >
          {t(lang, 'nextToPassport')}
        </button>
      </div>
    </div>
  );
}
