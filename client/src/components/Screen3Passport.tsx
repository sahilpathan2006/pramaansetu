import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Archive,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Fingerprint,
  Landmark,
  SearchCheck,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  BusinessProfile,
  EvidenceArtifact,
  Language,
  ReconciledTransaction,
  SavedBusinessSnapshot,
  TrustPassportMetrics,
} from '../../../shared/types.ts';
import { t } from '../../../shared/i18n.ts';
import { formatBusinessCategoryLabel } from '../../../shared/reconcileEngine.ts';
import {
  buildVerifierSnapshot,
  computeSha256Hex,
  encodeVerifierUrl,
  type VerifierSnapshot,
} from '../utils/crypto.ts';
import { BoundingBoxViewer } from './BoundingBoxViewer.tsx';
import { CashFlowChart } from './CashFlowChart.tsx';
import { downloadLedgerCsv } from '../utils/printReport.ts';

interface Screen3PassportProps {
  lang: Language;
  profile: BusinessProfile;
  artifacts: EvidenceArtifact[];
  transactions: ReconciledTransaction[];
  metrics: TrustPassportMetrics;
  savedSessions: SavedBusinessSnapshot[];
  onSaveSnapshot: () => Promise<void>;
  onOpenVault: () => void;
  onOpenVerifierPreview: (snapshot: VerifierSnapshot) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Screen3Passport({
  lang,
  profile,
  artifacts,
  transactions,
  metrics,
  savedSessions,
  onSaveSnapshot,
  onOpenVault,
  onOpenVerifierPreview,
  onBack,
  onNext,
}: Screen3PassportProps) {
  const [passportMode, setPassportMode] = useState<'bank' | 'b2b'>('bank');
  const [reportLang, setReportLang] = useState<Language>(lang);
  const [trustHash, setTrustHash] = useState('COMPUTING...');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [verifierSnapshot, setVerifierSnapshot] = useState<VerifierSnapshot | null>(null);
  const [auditKpiKey, setAuditKpiKey] = useState<string | null>(null);
  const [selectedAuditTxId, setSelectedAuditTxId] = useState<string | null>(null);
  const [forensicExpanded, setForensicExpanded] = useState(false);
  const [snapshotSaved, setSnapshotSaved] = useState(false);

  useEffect(() => {
    setReportLang(lang);
  }, [lang]);

  const currentExpenseRatio =
    metrics.verified_inflow_inr > 0
      ? Math.round((metrics.operating_expenses_inr / metrics.verified_inflow_inr) * 100)
      : 0;
  const previousSnapshot = savedSessions[0];
  const expenseSpikePct = previousSnapshot
    ? currentExpenseRatio - previousSnapshot.expense_ratio_pct
    : 0;

  const artifactById = new Map(artifacts.map((a) => [a.source_id, a]));
  const txById = new Map(transactions.map((tx) => [tx.tx_id, tx]));

  useEffect(() => {
    let active = true;
    const utrs = transactions
      .filter((tx) => tx.reconciliation_status === 'ACTIVE' && tx.upi_utr)
      .map((tx) => String(tx.upi_utr));

    const canonicalPayload = JSON.stringify({
      shop: profile.shop_name,
      founder: profile.founder_name,
      inflow: metrics.verified_inflow_inr,
      expenses: metrics.operating_expenses_inr,
      udhaar: metrics.pending_udhaar_inr,
      utrs,
      ai_unmodified_pct: metrics.ai_unmodified_inflow_pct,
    });

    computeSha256Hex(canonicalPayload).then(async (hash) => {
      if (!active) return;
      setTrustHash(hash);
      const snap = buildVerifierSnapshot(profile, metrics, hash, utrs);
      setVerifierSnapshot(snap);
      const url = encodeVerifierUrl(snap);
      try {
        const dataUrl = await QRCode.toDataURL(url, {
          width: 140,
          margin: 1,
          color: { dark: '#0F3D3E', light: '#FFFFFF' },
        });
        if (active) setQrDataUrl(dataUrl);
      } catch {
        // ignore QR failure
      }
    });

    return () => {
      active = false;
    };
  }, [profile, metrics, transactions]);

  const openAuditDrawer = (kpiKey: string) => {
    setAuditKpiKey(kpiKey);
    const ids = metrics.kpi_evidence_map[kpiKey] || [];
    setSelectedAuditTxId(ids[0] ?? null);
  };

  const auditTxIds = auditKpiKey ? metrics.kpi_evidence_map[auditKpiKey] || [] : [];
  const selectedTx = selectedAuditTxId ? txById.get(selectedAuditTxId) : undefined;

  return (
    <div className="space-y-5">
      {/* Top Action Bar (Hidden in PDF Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 text-xs font-bold shadow-xs">
            <button
              type="button"
              onClick={() => setPassportMode('bank')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 transition ${
                passportMode === 'bank'
                  ? 'bg-teal-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>{t(lang, 'bankMode')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPassportMode('b2b')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 transition ${
                passportMode === 'b2b'
                  ? 'bg-teal-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'b2bMode')}</span>
            </button>
          </div>

          {lang !== 'en' && (
            <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 text-xs font-bold shadow-xs">
              <button
                type="button"
                onClick={() => setReportLang(lang)}
                className={`rounded-lg px-2.5 py-2 transition ${
                  reportLang === lang
                    ? 'bg-teal-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t(lang, 'reportLangSelected')}
              </button>
              <button
                type="button"
                onClick={() => setReportLang('en')}
                className={`rounded-lg px-2.5 py-2 transition ${
                  reportLang === 'en'
                    ? 'bg-teal-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t(lang, 'reportLangEnglish')}
              </button>
            </div>
          )}
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <button
            type="button"
            disabled={snapshotSaved}
            onClick={async () => {
              await onSaveSnapshot();
              setSnapshotSaved(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-70"
          >
            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {snapshotSaved ? 'Saved ✓' : 'Save Cycle'}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-800/30 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-950 hover:bg-teal-100"
          >
            <Archive className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">My Reports ({savedSessions.length})</span>
          </button>
          {verifierSnapshot && (
            <button
              type="button"
              onClick={() => onOpenVerifierPreview(verifierSnapshot)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-800/30 bg-white px-3.5 py-2 text-xs font-bold text-teal-900 hover:bg-teal-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t(lang, 'previewVerifier')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadLedgerCsv(profile, transactions)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Download Ledger CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-teal-950 shadow-xs hover:bg-amber-300"
          >
            <FileDown className="h-4 w-4" />
            <span>{t(lang, 'exportPdf')}</span>
          </button>
        </div>
      </div>

      {/* THE 1-PAGE PRINTABLE MICRO-FOUNDER TRUST PASSPORT */}
      <article className="print-passport rounded-2xl border-2 border-teal-900/20 bg-white p-5 shadow-md sm:p-7 print:p-3">
        {/* Passport Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start print:flex-row print:items-start print:gap-2 print:pb-2.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-900 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-amber-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t(reportLang, 'passportTitle')}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {passportMode === 'bank' ? 'Lender / PM Mudra Dossier' : 'B2B Institutional Buyer Proof'}
              </span>
              {profile.is_woman_owned && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                  Woman-Owned Micro-Enterprise
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold text-teal-950">{profile.shop_name}</h1>
            <p className="text-sm font-medium text-slate-600">
              {t(reportLang, 'passportFounderPrefix')}{' '}
              <strong className="text-slate-900">{profile.founder_name}</strong> ·{' '}
              {profile.city_area} · {formatBusinessCategoryLabel(profile)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>
                {t(reportLang, 'passportObservedWindow')}{' '}
                <strong className="text-slate-900">
                  {metrics.observed_start_date} → {metrics.observed_end_date} (
                  {metrics.active_operating_days} {t(reportLang, 'passportActiveDays')})
                </strong>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  metrics.data_coverage_level === 'HIGH'
                    ? 'bg-emerald-100 text-emerald-900'
                    : metrics.data_coverage_level === 'MEDIUM'
                      ? 'bg-teal-100 text-teal-900'
                      : 'bg-amber-100 text-amber-900'
                }`}
              >
                Coverage: {metrics.data_coverage_level}
              </span>
            </div>
          </div>

          {/* Tamper-Evident QR Code Block */}
          <div className="flex shrink-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="Scan to open read-only verifier view"
                className="h-24 w-24 rounded-lg bg-white p-1"
              />
            )}
            <div className="max-w-[155px] text-[10px] leading-snug text-slate-600">
              <p className="font-extrabold text-teal-950">Scan to Verify</p>
              <p className="mt-0.5">Opens read-only Bank/Buyer Proof View</p>
              <p className="mt-1.5 font-mono text-[9px] text-slate-500">
                SHA-256: {trustHash.slice(0, 14)}…
              </p>
            </div>
          </div>
        </div>

        {/* Click-to-Verify Hint */}
        <p className="no-print mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950">
          <SearchCheck className="h-4 w-4 text-amber-700" />
          <span>
            Anti-Hallucination Audit Trail: Click any highlighted KPI card below to inspect exact
            bounding-box diary lines & matching UPI UTR screenshots.
          </span>
        </p>

        {/* Primary KPI Grid (Adapts cleanly to Bank Loan Mode vs B2B Buyer Mode!) */}
        {passportMode === 'bank' ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:mt-2.5 print:grid-cols-4 print:gap-2">
            <button
              type="button"
              onClick={() => openAuditDrawer('verified_inflow')}
              className="group rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-left transition hover:border-emerald-500 hover:shadow-xs print:p-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                <span>{t(reportLang, 'observedInflow')}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-emerald-800 shadow-2xs">
                  {metrics.kpi_evidence_map.verified_inflow?.length ?? 0} proofs ↗
                </span>
              </div>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-950">
                ₹{metrics.verified_inflow_inr.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-emerald-800">
                {t(reportLang, 'estMonthlyRunRate')} ~₹{metrics.projected_monthly_inflow_inr.toLocaleString('en-IN')}
              </p>
            </button>

            <button
              type="button"
              onClick={() => openAuditDrawer('operating_expenses')}
              className="group rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-teal-600 hover:shadow-xs print:p-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                <span>{t(reportLang, 'operatingExpenses')}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-700 shadow-2xs">
                  {metrics.kpi_evidence_map.operating_expenses?.length ?? 0} proofs ↗
                </span>
              </div>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900">
                ₹{metrics.operating_expenses_inr.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                Strict arithmetic from verified bills & diary
              </p>
            </button>

            <button
              type="button"
              onClick={() => openAuditDrawer('net_surplus')}
              className="group rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-left transition hover:border-teal-600 hover:shadow-xs print:p-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-teal-900">
                <span>{t(reportLang, 'netSurplus')}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-teal-800 shadow-2xs">
                  {metrics.profit_margin_pct}% margin ↗
                </span>
              </div>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-teal-950">
                ₹{metrics.net_surplus_inr.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-teal-800">
                {t(reportLang, 'safeMonthlyEmi')} <strong>₹{metrics.safe_monthly_emi_inr.toLocaleString('en-IN')}/mo</strong>
              </p>
            </button>

            <button
              type="button"
              onClick={() => openAuditDrawer('pending_udhaar')}
              className="group rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-left transition hover:border-rose-500 hover:shadow-xs print:p-2.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-900">
                <span>{t(reportLang, 'pendingUdhaar')}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-rose-800 shadow-2xs">
                  {metrics.kpi_evidence_map.pending_udhaar?.length ?? 0} proofs ↗
                </span>
              </div>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-rose-950">
                ₹{metrics.pending_udhaar_inr.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-rose-800">
                {t(reportLang, 'realizationRate')} {metrics.payment_realization_pct}% settled
              </p>
            </button>
          </div>
        ) : (
          /* B2B BUYER VIEW: Protects founder profit margins while proving fulfillment reliability! */
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:mt-2.5 print:grid-cols-4 print:gap-2">
            <button
              type="button"
              onClick={() => openAuditDrawer('verified_inflow')}
              className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-left transition hover:border-emerald-500 print:p-2.5"
            >
              <p className="text-[11px] font-bold text-emerald-900">{t(reportLang, 'dailyCapacity')}</p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-950">
                ~{metrics.daily_order_capacity_estimate} units/day
              </p>
              <p className="mt-1 text-[11px] text-emerald-800">
                Proven from verified daily orders ↗
              </p>
            </button>

            <button
              type="button"
              onClick={() => openAuditDrawer('repeat_customers')}
              className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-left transition hover:border-teal-600 print:p-2.5"
            >
              <p className="text-[11px] font-bold text-teal-900">{t(reportLang, 'repeatRetention')}</p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-teal-950">
                {metrics.repeat_customer_ratio_pct}%
              </p>
              <p className="mt-1 text-[11px] text-teal-800">
                {metrics.repeat_customer_count} returning buyers of {metrics.total_unique_customers} ↗
              </p>
            </button>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 print:p-2.5">
              <p className="text-[11px] font-bold text-slate-700">{t(reportLang, 'operationalConsistency')}</p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-slate-900">
                {metrics.active_operating_days} / {metrics.observed_span_days} days
              </p>
              <p className="mt-1 text-[11px] text-slate-600">Continuous fulfillment log verified</p>
            </div>

            <button
              type="button"
              onClick={() => openAuditDrawer('tier_1_proof')}
              className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-left transition hover:border-amber-500 print:p-2.5"
            >
              <p className="text-[11px] font-bold text-amber-950">{t(reportLang, 'digitalReadiness')}</p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-amber-950">
                {metrics.tier_1_pct}% UPI UTR
              </p>
              <p className="mt-1 text-[11px] text-amber-900">
                Profit margins masked for B2B privacy ↗
              </p>
            </button>
          </div>
        )}

        {/* 3-Tier Evidence Proof Strength Bar */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 print:mt-2.5 print:p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-950">
              {t(reportLang, 'proofPyramidTitle')}
            </h3>
            <button
              type="button"
              onClick={() => openAuditDrawer('tier_1_proof')}
              className="no-print text-xs font-bold text-teal-800 underline hover:text-teal-950"
            >
              Inspect Tier-1 UTR Proofs →
            </button>
          </div>
          <div
            className="mt-2.5 flex h-4 w-full overflow-hidden rounded-full bg-slate-200 print:mt-1.5 print:h-3"
            style={{ backgroundColor: '#e2e8f0' }}
          >
            <div
              style={{ width: `${metrics.tier_1_pct}%`, backgroundColor: '#059669' }}
              className="bg-emerald-600 transition-all"
              title={`Tier 1 Digital/Corroborated: ${metrics.tier_1_pct}%`}
            />
            <div
              style={{ width: `${metrics.tier_2_pct}%`, backgroundColor: '#14b8a6' }}
              className="bg-teal-500 transition-all"
              title={`Tier 2 Order-Backed: ${metrics.tier_2_pct}%`}
            />
            <div
              style={{ width: `${metrics.tier_3_pct}%`, backgroundColor: '#fbbf24' }}
              className="bg-amber-400 transition-all"
              title={`Tier 3 Self-Declared: ${metrics.tier_3_pct}%`}
            />
          </div>
          <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-3 print:mt-1.5 print:grid-cols-3">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600"
                style={{ backgroundColor: '#059669' }}
              />
              <span>
                <strong>{metrics.tier_1_pct}%</strong> {t(reportLang, 'tier1Label')} (₹
                {metrics.tier_1_inflow_inr.toLocaleString('en-IN')})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal-500"
                style={{ backgroundColor: '#14b8a6' }}
              />
              <span>
                <strong>{metrics.tier_2_pct}%</strong> {t(reportLang, 'tier2Label')} (₹
                {metrics.tier_2_inflow_inr.toLocaleString('en-IN')})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400"
                style={{ backgroundColor: '#fbbf24' }}
              />
              <span>
                <strong>{metrics.tier_3_pct}%</strong> {t(reportLang, 'tier3Label')} (₹
                {metrics.tier_3_inflow_inr.toLocaleString('en-IN')})
              </span>
            </div>
          </div>
        </div>

        {/* Week-over-Week Cost Spike Alert from Multi-Day Memory */}
        {previousSnapshot && expenseSpikePct >= 5 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <strong>Week-over-Week Cost Spike Alert:</strong> Operating cost ratio rose from{' '}
              <strong>{previousSnapshot.expense_ratio_pct}%</strong> ({previousSnapshot.label}) to{' '}
              <strong>{currentExpenseRatio}%</strong> (+{expenseSpikePct} pts). Check the Margin
              Leak &amp; Co-Founder screen next to recover surplus.
            </div>
          </div>
        )}

        {/* Daily Cash-Flow Chart + Bank Forensic Integrity Scorecard */}
        <div className="mt-4 grid gap-4 lg:grid-cols-2 print:mt-2.5 print:grid-cols-2 print:gap-2.5">
          <CashFlowChart
            points={metrics.daily_cash_flow}
            title={t(reportLang, 'cashFlowTitle')}
          />

          <div className="rounded-xl border border-slate-200 bg-white p-4 print:p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  {t(reportLang, 'forensicAuditTitle')}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-2xl font-extrabold text-teal-950">
                    {metrics.forensic_report.score}/100
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                      metrics.forensic_report.grade === 'A+' ||
                      metrics.forensic_report.grade === 'A'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    Grade {metrics.forensic_report.grade}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForensicExpanded((v) => !v)}
                className="no-print inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
              >
                <span>{forensicExpanded ? 'Hide 5 Checks' : 'Inspect 5 Checks'}</span>
                {forensicExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-600 print:mt-1 print:text-[10px]">
              {metrics.forensic_report.summary}
            </p>
            <div className="mt-3 space-y-1.5 print:mt-1.5 print:space-y-1">
              {metrics.forensic_report.checks.map((chk, idx) => (
                <div
                  key={chk.id}
                  className={`${!forensicExpanded && idx >= 3 ? 'hidden print:flex' : 'flex'} items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] print:px-2 print:py-1 print:text-[10px]`}
                >
                  {chk.status === 'PASS' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                  <div>
                    <span className="font-bold text-slate-900">{chk.label}: </span>
                    <span className="text-slate-600">{chk.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Operational Reliability & Anti-Tamper Integrity Footer */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3 print:mt-2.5 print:grid-cols-3 print:gap-2">
          <div className="rounded-xl border border-slate-200 p-3.5 print:p-2.5">
            <p className="text-[11px] font-bold text-slate-500">{t(reportLang, 'antiTamperTitle')}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-extrabold text-teal-950">
              <Fingerprint className="h-4 w-4 text-emerald-700" />
              <span>{metrics.ai_unmodified_inflow_pct}% AI-Extracted Unmodified</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {metrics.human_edited_tx_count} founder-corrected row(s) logged transparently
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 print:p-2.5">
            <p className="text-[11px] font-bold text-slate-500">{t(reportLang, 'crossChannelTitle')}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-extrabold text-teal-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <span>₹{metrics.duplicate_prevented_inr.toLocaleString('en-IN')} Dedup Prevented</span>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {metrics.corroborated_match_count} Khata↔UPI match(es) · {metrics.settled_udhaar_count}{' '}
              udhaar auto-settled
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 print:p-2.5">
            <p className="text-[11px] font-bold text-slate-500">{t(reportLang, 'retentionTitle')}</p>
            <p className="mt-1 text-sm font-extrabold text-teal-950">
              {metrics.repeat_customer_ratio_pct}% Repeat Buyer Revenue
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              All customer phone numbers & UPI handles masked (Privacy by Design)
            </p>
          </div>
        </div>
      </article>

      {/* CLICK-TO-VERIFY BOUNDING-BOX AUDIT DRAWER */}
      {auditKpiKey && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col bg-[#FAF8F4] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <span className="rounded bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-teal-900">
                  Anti-Hallucination Audit Drawer
                </span>
                <h3 className="mt-1 text-base font-extrabold text-teal-950">
                  Evidence Backing: {auditKpiKey.replace(/_/g, ' ').toUpperCase()} ({auditTxIds.length}{' '}
                  entries)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAuditKpiKey(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-5">
              {/* Left: Underlying Ledger Rows */}
              <div className="space-y-2 md:col-span-2">
                <p className="text-[11px] font-extrabold uppercase text-slate-500">
                  Select a row to highlight proof
                </p>
                {auditTxIds.map((id) => {
                  const row = txById.get(id);
                  if (!row) return null;
                  const active = id === selectedAuditTxId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedAuditTxId(id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-teal-800 bg-teal-50 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold text-slate-500">
                          {row.date}
                        </span>
                        <span className="font-mono text-sm font-extrabold text-teal-950">
                          ₹{row.amount_inr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-bold text-slate-900">
                        {row.counterparty_masked}
                      </p>
                      <p className="truncate text-[11px] text-slate-600">{row.raw_item_note}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {row.linked_source_ids.map((sid) => (
                          <span
                            key={sid}
                            className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-900"
                          >
                            {sid}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Side-by-Side Visual Bounding-Box Proof Highlights! */}
              <div className="space-y-3 md:col-span-3">
                <p className="text-[11px] font-extrabold uppercase text-slate-500">
                  Linked Visual / Source Evidence ({selectedTx?.linked_boxes.length ?? 0})
                </p>
                {selectedTx ? (
                  <>
                    {selectedTx.upi_utr && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-950">
                        ✓ Bank-Verifiable UPI UTR: <span className="font-mono">{selectedTx.upi_utr}</span>
                      </div>
                    )}
                    {selectedTx.linked_boxes.map((lb, idx) => (
                      <BoundingBoxViewer
                        key={`${lb.source_id}_${idx}`}
                        artifact={artifactById.get(lb.source_id)}
                        box2d={lb.box_2d}
                        excerpt={lb.excerpt}
                        badgeText={lb.label}
                      />
                    ))}
                  </>
                ) : (
                  <p className="text-xs text-slate-500">Select any entry to inspect its proof.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2">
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
          {t(lang, 'nextToCoFounder')}
        </button>
      </div>
    </div>
  );
}
