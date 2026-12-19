import { useEffect, useState } from 'react';
import type {
  BusinessProfile,
  EvidenceArtifact,
  ExtractedTransaction,
  Language,
  PilotFeedbackEntry,
  PossibleMatchCandidate,
  ReconciledTransaction,
  ReconciliationEvent,
  SavedBusinessSnapshot,
  ShopAliasEntry,
  TrustPassportMetrics,
} from '../../shared/types.ts';
import {
  applyConfirmedProxyMatch,
  computePassportMetrics,
  reconcileTransactions,
} from '../../shared/reconcileEngine.ts';
import {
  SAMPLE_ARTIFACTS,
  SAMPLE_EXTRACTED_TRANSACTIONS,
  SAMPLE_PROFILE,
  SEED_PILOT_FEEDBACK,
  SEED_SHOP_ALIASES,
} from '../../shared/sampleDataset.ts';
import {
  deleteAliasApi,
  deleteSessionApi,
  extractAndReconcile,
  fetchAliasesApi,
  fetchPilotFeedbackApi,
  fetchSessionsApi,
  getSessionByokKey,
  saveAliasApi,
  saveSessionApi,
} from './utils/api.ts';
import { decodeVerifierFromHash, type VerifierSnapshot } from './utils/crypto.ts';
import { Header } from './components/Header.tsx';
import { Screen1Collector } from './components/Screen1Collector.tsx';
import { Screen2Verify } from './components/Screen2Verify.tsx';
import { Screen3Passport } from './components/Screen3Passport.tsx';
import { Screen4CoFounder } from './components/Screen4CoFounder.tsx';
import { VerifierMode } from './components/VerifierMode.tsx';
import { FieldPilotModal } from './components/FieldPilotModal.tsx';
import { WhatsAppChatMode } from './components/WhatsAppChatMode.tsx';
import { NeuroSymbolicInspector } from './components/NeuroSymbolicInspector.tsx';
import { ApiKeyModal } from './components/ApiKeyModal.tsx';
import { ReportVaultModal } from './components/ReportVaultModal.tsx';

const EMPTY_PROFILE: BusinessProfile = {
  shop_name: '',
  founder_name: '',
  category: 'home_tiffin',
  objective: 'mudra_loan',
  city_area: '',
  is_woman_owned: true,
};

export default function App() {
  const [lang, setLang] = useState<Language>('mr');
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<1 | 2 | 3 | 4>(1);
  const [whatsappMode, setWhatsappMode] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const [profile, setProfile] = useState<BusinessProfile>(EMPTY_PROFILE);
  const [artifacts, setArtifacts] = useState<EvidenceArtifact[]>([]);
  const [isSampleLoaded, setIsSampleLoaded] = useState(false);

  const [rawTransactions, setRawTransactions] = useState<ExtractedTransaction[]>([]);
  const [transactions, setTransactions] = useState<ReconciledTransaction[]>([]);
  const [events, setEvents] = useState<ReconciliationEvent[]>([]);
  const [possibleMatches, setPossibleMatches] = useState<PossibleMatchCandidate[]>([]);
  const [aliases, setAliases] = useState<ShopAliasEntry[]>(SEED_SHOP_ALIASES);
  const [metrics, setMetrics] = useState<TrustPassportMetrics | null>(null);
  const [extractionMeta, setExtractionMeta] = useState<{
    mode: string;
    model: string;
    notes?: string;
  } | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionError, setExtractionError] = useState<string | null>(null);

  const [verifierSnapshot, setVerifierSnapshot] = useState<VerifierSnapshot | null>(() =>
    typeof window !== 'undefined' ? decodeVerifierFromHash(window.location.hash) : null
  );
  const [pilotModalOpen, setPilotModalOpen] = useState(false);
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [byokActive, setByokActive] = useState(() => Boolean(getSessionByokKey()));
  const [pilotEntries, setPilotEntries] = useState<PilotFeedbackEntry[]>(SEED_PILOT_FEEDBACK);
  const [savedSessions, setSavedSessions] = useState<SavedBusinessSnapshot[]>([]);
  const [sessionStartTime] = useState<number>(() => Date.now());

  useEffect(() => {
    fetchPilotFeedbackApi().then(setPilotEntries);
    fetchSessionsApi().then(setSavedSessions);
    fetchAliasesApi().then(setAliases);
    const onHashChange = () => {
      setVerifierSnapshot(decodeVerifierFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleLoadSample = () => {
    setProfile(SAMPLE_PROFILE);
    setArtifacts(SAMPLE_ARTIFACTS);
    setIsSampleLoaded(true);
    setExtractionError(null);
  };

  const effectiveProfile: BusinessProfile = {
    ...profile,
    shop_name: profile.shop_name.trim() || 'My Micro-Business',
    founder_name: profile.founder_name.trim() || 'Business Owner',
    city_area: profile.city_area.trim() || 'Local Market',
  };

  const runExtractionPipeline = async (
    arts: EvidenceArtifact[],
    useSampleFlag: boolean,
    advanceToStep2: boolean
  ) => {
    setIsExtracting(true);
    setExtractionError(null);
    try {
      const response = await extractAndReconcile(arts, effectiveProfile, useSampleFlag);
      const rawRows = response.raw_transactions || SAMPLE_EXTRACTED_TRANSACTIONS;
      setRawTransactions(rawRows);
      setTransactions(response.reconciled.transactions);
      setEvents(response.reconciled.events);
      setPossibleMatches(response.reconciled.possible_matches || []);
      setMetrics(response.reconciled.metrics);
      setExtractionMeta({
        mode: response.mode,
        model: response.model,
        notes: response.notes,
      });
      setMaxReachedStep(4);
      if (advanceToStep2) setCurrentStep(2);

      // Auto-save real uploaded cycles to the Owner Report Vault so old Khata diaries are never lost
      if (!useSampleFlag && response.reconciled.transactions.length > 0) {
        const m = response.reconciled.metrics;
        const expRatio =
          m.verified_inflow_inr > 0
            ? Math.round((m.operating_expenses_inr / m.verified_inflow_inr) * 100)
            : 0;
        saveSessionApi({
          label: `${effectiveProfile.shop_name} (${m.observed_start_date} – ${m.observed_end_date})`,
          profile: effectiveProfile,
          verified_inflow_inr: m.verified_inflow_inr,
          operating_expenses_inr: m.operating_expenses_inr,
          net_surplus_inr: m.net_surplus_inr,
          pending_udhaar_inr: m.pending_udhaar_inr,
          forensic_score: m.forensic_report.score,
          active_days: m.active_operating_days,
          expense_ratio_pct: expRatio,
          transactions: response.reconciled.transactions,
          events: response.reconciled.events,
          raw_transactions: rawRows,
        }).then((saved) => {
          setSavedSessions((prev) => [
            saved,
            ...prev.filter((s) => s.snapshot_id !== saved.snapshot_id),
          ]);
        });
      }
    } catch (err) {
      setExtractionError(err instanceof Error ? err.message : 'Extraction failed');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirmTx = (txId: string) => {
    const updated = transactions.map((tx) =>
      tx.tx_id === txId ? { ...tx, user_confirmed: true, needs_review: false } : tx
    );
    setTransactions(updated);
    setMetrics(computePassportMetrics(updated, effectiveProfile));
  };

  const handleEditAmount = (txId: string, newAmount: number) => {
    const updated = transactions.map((tx) => {
      if (tx.tx_id !== txId) return tx;
      if (tx.amount_inr === newAmount) {
        return { ...tx, user_confirmed: true, needs_review: false };
      }
      return {
        ...tx,
        amount_inr: newAmount,
        user_confirmed: true,
        needs_review: false,
        edit_history: [
          ...tx.edit_history,
          {
            field: 'amount_inr' as const,
            original_value: tx.amount_inr,
            edited_value: newAmount,
            edited_at: new Date().toISOString(),
          },
        ],
      };
    });
    setTransactions(updated);
    setMetrics(computePassportMetrics(updated, effectiveProfile));
  };

  const handleDeleteTx = (txId: string) => {
    const updated = transactions.filter((tx) => tx.tx_id !== txId);
    setTransactions(updated);
    setMetrics(computePassportMetrics(updated, effectiveProfile));
  };

  const handleConfirmProxyMatch = async (candidate: PossibleMatchCandidate) => {
    const res = applyConfirmedProxyMatch(transactions, candidate, effectiveProfile);
    setTransactions(res.transactions);
    setEvents((prev) => [...prev, ...res.addedEvents]);
    setMetrics(res.metrics);
    setPossibleMatches((prev) => prev.filter((p) => p.candidate_id !== candidate.candidate_id));
    if (
      candidate.match_kind !== 'UDHAAR_PARTIAL_PROXY' &&
      candidate.match_kind !== 'AMBIGUOUS_NAME'
    ) {
      const saved = await saveAliasApi({
        khata_alias: candidate.khata_counterparty,
        canonical_alias: candidate.khata_counterparty,
        upi_name: candidate.upi_counterparty,
        canonical_upi: candidate.upi_counterparty,
        relation_type: candidate.suggested_relation,
      });
      setAliases((prev) => [saved, ...prev.filter((a) => a.alias_id !== saved.alias_id)]);
    }
  };

  const handleDismissProxyMatch = (candidateId: string) => {
    setPossibleMatches((prev) => prev.filter((p) => p.candidate_id !== candidateId));
  };

  const handleDeleteAlias = async (aliasId: string) => {
    const remaining = await deleteAliasApi(aliasId);
    setAliases(remaining);
  };

  const handleSaveSnapshot = async () => {
    if (!metrics) return;
    const expRatio =
      metrics.verified_inflow_inr > 0
        ? Math.round((metrics.operating_expenses_inr / metrics.verified_inflow_inr) * 100)
        : 0;
    const created = await saveSessionApi({
      label: `${effectiveProfile.shop_name} (${metrics.observed_start_date} – ${metrics.observed_end_date})`,
      profile: effectiveProfile,
      verified_inflow_inr: metrics.verified_inflow_inr,
      operating_expenses_inr: metrics.operating_expenses_inr,
      net_surplus_inr: metrics.net_surplus_inr,
      pending_udhaar_inr: metrics.pending_udhaar_inr,
      forensic_score: metrics.forensic_report.score,
      active_days: metrics.active_operating_days,
      expense_ratio_pct: expRatio,
      transactions,
      events,
      raw_transactions: rawTransactions,
    });
    setSavedSessions((prev) => [created, ...prev]);
  };

  const handleLoadSession = (snap: SavedBusinessSnapshot) => {
    if (snap.transactions.length === 0) return;
    setProfile(snap.profile);
    setRawTransactions(snap.raw_transactions);
    setTransactions(snap.transactions);
    setEvents(snap.events);
    setMetrics(computePassportMetrics(snap.transactions, snap.profile));
    setMaxReachedStep(4);
    setCurrentStep(3);
  };

  const handleDeleteSession = async (snapshotId: string) => {
    const remaining = await deleteSessionApi(snapshotId);
    setSavedSessions(remaining);
  };

  const handleMergeSessions = (selected: SavedBusinessSnapshot[]) => {
    if (selected.length < 2) return;
    const latestProfile = selected[0].profile || effectiveProfile;
    const combinedRaw: ExtractedTransaction[] = [];

    selected.forEach((snap, idx) => {
      const sourceRows: ExtractedTransaction[] =
        snap.raw_transactions.length > 0 ? snap.raw_transactions : snap.transactions;
      sourceRows.forEach((row) => {
        combinedRaw.push({
          ...row,
          tx_id: `C${idx + 1}_${row.tx_id}`,
          source_id: `C${idx + 1}_${row.source_id}`,
        });
      });
    });

    const merged = reconcileTransactions(combinedRaw, latestProfile, aliases);
    setProfile(latestProfile);
    setRawTransactions(combinedRaw);
    setTransactions(merged.transactions);
    setEvents(merged.events);
    setPossibleMatches(merged.possible_matches || []);
    setMetrics(merged.metrics);
    setExtractionMeta({
      mode: 'combined_vault_merge',
      model: `${selected.length}-cycle deterministic merge`,
    });
    setMaxReachedStep(4);
    setVaultModalOpen(false);
    setCurrentStep(3);
  };

  if (verifierSnapshot) {
    return (
      <VerifierMode
        snapshot={verifierSnapshot}
        onExit={() => {
          setVerifierSnapshot(null);
          if (window.location.hash.startsWith('#verify=')) {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] pb-16">
      <Header
        lang={lang}
        setLang={setLang}
        currentStep={currentStep}
        maxReachedStep={maxReachedStep}
        onSelectStep={(s) => {
          setWhatsappMode(false);
          setCurrentStep(s);
        }}
        onOpenPilotModal={() => setPilotModalOpen(true)}
        pilotCount={pilotEntries.length}
        whatsappMode={whatsappMode}
        onToggleWhatsappMode={() => setWhatsappMode((v) => !v)}
        onOpenInspector={() => setInspectorOpen(true)}
        onOpenApiModal={() => setApiModalOpen(true)}
        byokActive={byokActive}
      />

      <main className="mx-auto max-w-5xl px-4 pt-6">
        {whatsappMode ? (
          <WhatsAppChatMode
            lang={lang}
            profile={profile}
            artifacts={artifacts}
            transactions={transactions}
            metrics={metrics}
            isExtracting={isExtracting}
            onAddArtifactAndRun={async (art) => {
              const next = [...artifacts, art];
              setArtifacts(next);
              setIsSampleLoaded(false);
              await runExtractionPipeline(next, false, false);
            }}
            onRunSampleInChat={async () => {
              setProfile(SAMPLE_PROFILE);
              setArtifacts(SAMPLE_ARTIFACTS);
              setIsSampleLoaded(true);
              await runExtractionPipeline(SAMPLE_ARTIFACTS, true, false);
            }}
            onConfirmTx={handleConfirmTx}
            onEditAmount={handleEditAmount}
            onDeleteTx={handleDeleteTx}
            onOpenPassport={() => {
              setWhatsappMode(false);
              setCurrentStep(3);
            }}
            onOpenCoFounder={() => {
              setWhatsappMode(false);
              setCurrentStep(4);
            }}
          />
        ) : (
          <>
            {currentStep === 1 && (
              <Screen1Collector
                lang={lang}
                profile={profile}
                setProfile={setProfile}
                artifacts={artifacts}
                setArtifacts={(next) => {
                  setArtifacts(next);
                  setIsSampleLoaded(false);
                }}
                isSampleLoaded={isSampleLoaded}
                onLoadSample={handleLoadSample}
                onRunExtraction={() => runExtractionPipeline(artifacts, isSampleLoaded, true)}
                isExtracting={isExtracting}
                extractionError={extractionError}
                savedSessions={savedSessions}
                onLoadSession={handleLoadSession}
                onOpenVault={() => setVaultModalOpen(true)}
                onOpenWhatsappMode={() => setWhatsappMode(true)}
              />
            )}

            {currentStep === 2 && metrics && (
              <Screen2Verify
                lang={lang}
                artifacts={artifacts}
                transactions={transactions}
                events={events}
                possibleMatches={possibleMatches}
                aliases={aliases}
                metrics={metrics}
                extractionMeta={extractionMeta}
                onConfirmTx={handleConfirmTx}
                onEditAmount={handleEditAmount}
                onDeleteTx={handleDeleteTx}
                onConfirmProxyMatch={handleConfirmProxyMatch}
                onDismissProxyMatch={handleDismissProxyMatch}
                onDeleteAlias={handleDeleteAlias}
                onBack={() => setCurrentStep(1)}
                onNext={() => setCurrentStep(3)}
              />
            )}

            {currentStep === 3 && metrics && (
              <Screen3Passport
                lang={lang}
                profile={effectiveProfile}
                artifacts={artifacts}
                transactions={transactions}
                metrics={metrics}
                savedSessions={savedSessions}
                onSaveSnapshot={handleSaveSnapshot}
                onOpenVault={() => setVaultModalOpen(true)}
                onOpenVerifierPreview={(snap) => setVerifierSnapshot(snap)}
                onBack={() => setCurrentStep(2)}
                onNext={() => setCurrentStep(4)}
              />
            )}

            {currentStep === 4 && metrics && (
              <Screen4CoFounder
                lang={lang}
                profile={effectiveProfile}
                metrics={metrics}
                transactions={transactions}
                sessionStartTime={sessionStartTime}
                onFeedbackSubmitted={(entry) => setPilotEntries((prev) => [entry, ...prev])}
                onBack={() => setCurrentStep(3)}
              />
            )}
          </>
        )}
      </main>

      {pilotModalOpen && (
        <FieldPilotModal entries={pilotEntries} onClose={() => setPilotModalOpen(false)} />
      )}

      {vaultModalOpen && (
        <ReportVaultModal
          sessions={savedSessions}
          onLoadSession={handleLoadSession}
          onMergeSessions={handleMergeSessions}
          onDeleteSession={handleDeleteSession}
          onClose={() => setVaultModalOpen(false)}
        />
      )}

      {inspectorOpen && (
        <NeuroSymbolicInspector
          rawTransactions={rawTransactions}
          reconciledTransactions={transactions}
          metrics={metrics}
          extractionMeta={extractionMeta}
          onClose={() => setInspectorOpen(false)}
        />
      )}

      {apiModalOpen && (
        <ApiKeyModal
          onClose={() => setApiModalOpen(false)}
          onKeyChange={(active) => setByokActive(active)}
        />
      )}
    </div>
  );
}
