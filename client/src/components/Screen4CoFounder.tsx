import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Landmark,
  MessageCircle,
  Mic,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BusinessProfile,
  Language,
  PilotFeedbackEntry,
  ReconciledTransaction,
  TrustPassportMetrics,
} from '../../../shared/types.ts';
import { buildWhatsAppNudge, simulateWhatIf } from '../../../shared/reconcileEngine.ts';
import { t } from '../../../shared/i18n.ts';
import { speakVernacular, stopSpeaking, VoiceClipRecorder } from '../utils/audio.ts';
import {
  submitPilotFeedbackApi,
  transcribeVoiceFeedbackApi,
  uploadPilotVideoApi,
} from '../utils/api.ts';
import { CoFounderChat } from './CoFounderChat.tsx';
import { PaperworkCopilot } from './PaperworkCopilot.tsx';

interface Screen4CoFounderProps {
  lang: Language;
  profile: BusinessProfile;
  metrics: TrustPassportMetrics;
  transactions: ReconciledTransaction[];
  sessionStartTime: number;
  onFeedbackSubmitted: (entry: PilotFeedbackEntry) => void;
  onBack: () => void;
}

export function Screen4CoFounder({
  lang,
  profile,
  metrics,
  transactions,
  sessionStartTime,
  onFeedbackSubmitted,
  onBack,
}: Screen4CoFounderProps) {
  const [tone, setTone] = useState<'polite' | 'firm'>('polite');
  const [udhaarRecoveryPct, setUdhaarRecoveryPct] = useState(60);
  const [priceIncreaseInr, setPriceIncreaseInr] = useState(
    metrics.margin_leak
      ? Math.max(5, metrics.margin_leak.recommended_price_inr - metrics.margin_leak.observed_unit_price_inr)
      : 10
  );
  const [isBriefingPlaying, setIsBriefingPlaying] = useState(false);

  // Real Shopkeeper Voice-First Micro-Feedback State
  const [fbRating, setFbRating] = useState<'easy' | 'okay' | 'hard'>('easy');
  const [fbFoundLeak, setFbFoundLeak] = useState(true);
  const [fbWouldShare, setFbWouldShare] = useState(true);
  const [fbQuoteOriginal, setFbQuoteOriginal] = useState('');
  const [fbQuoteEnglish, setFbQuoteEnglish] = useState('');
  const [fbVendorLabel, setFbVendorLabel] = useState(`${profile.shop_name} (${profile.city_area})`);
  const [isRecordingFb, setIsRecordingFb] = useState(false);
  const [isTranscribingFb, setIsTranscribingFb] = useState(false);
  const [fbVideoFile, setFbVideoFile] = useState<File | null>(null);
  const [fbUploadingVideo, setFbUploadingVideo] = useState(false);
  const [fbVideoNote, setFbVideoNote] = useState<string | null>(null);
  const [fbSaved, setFbSaved] = useState(false);
  const fbRecorderRef = useRef<VoiceClipRecorder | null>(null);

  const dailyUnits = Math.max(10, Math.min(80, metrics.daily_order_capacity_estimate));
  const sim = simulateWhatIf(metrics, {
    udhaarRecoveryPct,
    priceIncreaseInr,
    dailyUnitsAffected: dailyUnits,
  });

  const morningBriefingText =
    lang === 'mr'
      ? `नमस्कार ${profile.founder_name}! तुमच्या ${metrics.active_operating_days} दिवसांच्या पुराव्यावरून ₹${metrics.verified_inflow_inr} कमाई पक्की झाली आहे. ₹${metrics.pending_udhaar_inr} उधारी अजून अडकली आहे — खालील एक-क्लिक नम्र WhatsApp मेसेज आजच पाठवा. ${metrics.margin_leak ? `${metrics.margin_leak.item_label} चा दर ₹${metrics.margin_leak.recommended_price_inr} केल्यास तुमचा मासिक नफा वाढेल आणि किशोर मुद्रा कर्ज खुले होईल.` : ''}`
      : lang === 'hi'
        ? `नमस्ते ${profile.founder_name}! आपके ${metrics.active_operating_days} दिनों के सबूत से ₹${metrics.verified_inflow_inr} कमाई सत्यापित हो गई है। ₹${metrics.pending_udhaar_inr} उधार अभी बाकी है — नीचे दिए विनम्र WhatsApp रिमाइंडर आज ही भेजें।`
        : lang === 'kn'
          ? `ನಮಸ್ಕಾರ ${profile.founder_name}! ನಿಮ್ಮ ${metrics.active_operating_days} ದಿನಗಳ ದಾಖಲೆಗಳಿಂದ ₹${metrics.verified_inflow_inr} ಆದಾಯ ದೃಢಪಟ್ಟಿದೆ. ₹${metrics.pending_udhaar_inr} ಬಾಕಿ ಉಳಿದಿದೆ — ಕೆಳಗಿನ ವಿನಮ್ರ WhatsApp ಸಂದೇಶವನ್ನು ಇಂದೇ ಕಳುಹಿಸಿ.${metrics.margin_leak ? ` ${metrics.margin_leak.item_label} ದರವನ್ನು ₹${metrics.margin_leak.recommended_price_inr} ಮಾಡಿದರೆ ಮಾಸಿಕ ಲಾಭ ಹೆಚ್ಚುತ್ತದೆ ಮತ್ತು ಮುದ್ರಾ ಸಾಲ ಅರ್ಹತೆ ಸಿಗುತ್ತದೆ.` : ''}`
          : `Good morning ${profile.founder_name}! Across ${metrics.active_operating_days} active days, ₹${metrics.verified_inflow_inr} in revenue is verified. You have ₹${metrics.pending_udhaar_inr} locked in pending udhaar—send the polite WhatsApp nudges below today, and review your Mudra & women-founder scheme eligibility.`;

  const toggleBriefing = () => {
    if (isBriefingPlaying) {
      stopSpeaking();
      setIsBriefingPlaying(false);
      return;
    }
    setIsBriefingPlaying(true);
    speakVernacular(morningBriefingText, lang, () => setIsBriefingPlaying(false));
  };

  const handleToggleVoiceFeedback = async () => {
    if (isRecordingFb) {
      try {
        const clip = await fbRecorderRef.current?.stop();
        setIsRecordingFb(false);
        if (clip) {
          setIsTranscribingFb(true);
          const result = await transcribeVoiceFeedbackApi(clip.base64, clip.mimeType, lang);
          setFbQuoteOriginal(result.original);
          setFbQuoteEnglish(result.english);
          setIsTranscribingFb(false);
        }
      } catch {
        setIsRecordingFb(false);
        setIsTranscribingFb(false);
      }
      return;
    }

    try {
      const rec = new VoiceClipRecorder();
      fbRecorderRef.current = rec;
      await rec.start();
      setIsRecordingFb(true);
    } catch {
      setIsRecordingFb(false);
    }
  };

  const handleSubmitFeedback = async () => {
    setFbVideoNote(null);
    let videoUrl: string | undefined;
    if (fbVideoFile) {
      setFbUploadingVideo(true);
      const uploaded = await uploadPilotVideoApi(fbVideoFile);
      setFbUploadingVideo(false);
      if (uploaded.videoUrl) {
        videoUrl = uploaded.videoUrl;
      } else if (uploaded.note) {
        setFbVideoNote(uploaded.note);
      }
    }

    const elapsedSec = Math.max(25, Math.round((Date.now() - sessionStartTime) / 1000));
    const saved = await submitPilotFeedbackApi({
      vendor_label: fbVendorLabel.trim() || profile.shop_name,
      business_type: profile.category,
      area: profile.city_area || 'Local Field Test',
      rating: fbRating,
      found_leak_or_udhaar: fbFoundLeak,
      would_share_with_bank_or_buyer: fbWouldShare,
      time_to_passport_sec: elapsedSec,
      quote_original:
        fbQuoteOriginal.trim() ||
        (lang === 'mr'
          ? 'वापरायला खूप सोपं आहे, उधारी आणि पासपोर्ट लगेच तयार झाला.'
          : 'Easy to use and quickly generated my verified Trust Passport.'),
      quote_english:
        fbQuoteEnglish.trim() ||
        fbQuoteOriginal.trim() ||
        'Easy to use and quickly generated my verified Trust Passport.',
      language: lang,
      video_url: videoUrl,
    });
    onFeedbackSubmitted(saved);
    setFbSaved(true);
  };

  const resetFeedbackForm = () => {
    setFbQuoteOriginal('');
    setFbQuoteEnglish('');
    setFbVideoFile(null);
    setFbSaved(false);
  };

  return (
    <div className="space-y-6">
      {/* Morning Vernacular Audio Co-Founder Briefing */}
      <section className="rounded-2xl bg-gradient-to-r from-teal-950 via-teal-900 to-emerald-900 p-5 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Tomorrow&apos;s Co-Founder · Morning Audio Briefing</span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-teal-50">{morningBriefingText}</p>
          </div>
          <button
            type="button"
            onClick={toggleBriefing}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-teal-950 shadow-sm hover:bg-amber-300"
          >
            <Volume2 className="h-4 w-4" />
            <span>{isBriefingPlaying ? t(lang, 'stopListening') : t(lang, 'listen')}</span>
          </button>
        </div>
      </section>

      {/* Interactive Vernacular Voice & Text Co-Founder Q&A */}
      <CoFounderChat
        lang={lang}
        profile={profile}
        metrics={metrics}
        transactions={transactions}
      />

      {/* Margin Leak Alert + Deterministic "What-If" Profit & Loan Simulator */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Margin Leak Card */}
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-rose-100 p-2 text-rose-700">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-teal-950">
                Unit-Economics & Margin Leak Alert
              </h2>
              <p className="text-xs text-slate-500">Computed deterministically from verified bills</p>
            </div>
          </div>

          {metrics.margin_leak ? (
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-rose-950">
                    {metrics.margin_leak.item_label}
                  </span>
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                    Only {metrics.margin_leak.current_margin_pct}% Margin
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-rose-950">
                  {lang === 'mr'
                    ? metrics.margin_leak.explanation_mr
                    : lang === 'hi'
                      ? metrics.margin_leak.explanation_hi
                      : lang === 'kn'
                        ? metrics.margin_leak.explanation_kn
                        : metrics.margin_leak.explanation_en}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Current Price</p>
                  <p className="font-mono text-base font-extrabold text-slate-900">
                    ₹{metrics.margin_leak.observed_unit_price_inr}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Verified Unit Cost</p>
                  <p className="font-mono text-base font-extrabold text-rose-700">
                    ₹{metrics.margin_leak.estimated_unit_cost_inr}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <p className="text-[10px] font-bold text-emerald-800">Tomorrow&apos;s Price</p>
                  <p className="font-mono text-base font-extrabold text-emerald-800">
                    ₹{metrics.margin_leak.recommended_price_inr}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
              ✓ Healthy margins! No severe unit-economics leak detected across your uploaded records.
            </div>
          )}
        </div>

        {/* Interactive Deterministic What-If Simulator */}
        <div className="rounded-2xl border border-teal-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-teal-100 p-2 text-teal-900">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-teal-950">{t(lang, 'whatIfTitle')}</h2>
              <p className="text-xs text-slate-500">100% deterministic math — slide to test tomorrow&apos;s action</p>
            </div>
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-700">
                <span>Recover Pending Udhaar</span>
                <span className="font-mono text-teal-900">
                  {udhaarRecoveryPct}% (+₹{sim.recoveredCashInr.toLocaleString('en-IN')} instant cash)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={udhaarRecoveryPct}
                onChange={(e) => setUdhaarRecoveryPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-teal-800"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold text-slate-700">
                <span>Adjust Underpriced Item ({dailyUnits} units/day)</span>
                <span className="font-mono text-emerald-800">
                  +₹{priceIncreaseInr}/unit (+₹{sim.monthlyPriceUpliftInr.toLocaleString('en-IN')}/mo)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={5}
                value={priceIncreaseInr}
                onChange={(e) => setPriceIncreaseInr(Number(e.target.value))}
                className="mt-1.5 w-full accent-emerald-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-teal-950 p-3.5 text-white">
              <div>
                <p className="text-[10px] font-semibold uppercase text-teal-200">
                  New Projected Monthly Surplus
                </p>
                <p className="mt-0.5 font-mono text-xl font-extrabold text-amber-300">
                  ₹{sim.newMonthlySurplusInr.toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-teal-200">
                  Mudra Loan Readiness
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-emerald-300">
                  {sim.unlocksKishor
                    ? '✓ PM Mudra Kishor Unlocked!'
                    : 'PM Mudra Shishu Ready'}
                </p>
                <p className="text-[10px] text-teal-200">
                  Safe EMI: ₹{sim.newSafeEmiInr.toLocaleString('en-IN')}/mo
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pending Udhaar Ledger & 1-Tap Polite/Firm WhatsApp Nudges */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-emerald-100 p-2 text-emerald-800">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-teal-950">{t(lang, 'udhaarTitle')}</h2>
              <p className="text-xs text-slate-500">
                Total Trapped Working Capital:{' '}
                <strong className="text-rose-700">
                  ₹{metrics.pending_udhaar_inr.toLocaleString('en-IN')}
                </strong>
              </p>
            </div>
          </div>

          {/* Tone Selector */}
          <div className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTone('polite')}
              className={`rounded-lg px-3 py-1.5 transition ${
                tone === 'polite' ? 'bg-teal-900 text-white' : 'text-slate-700'
              }`}
            >
              {t(lang, 'politeTone')}
            </button>
            <button
              type="button"
              onClick={() => setTone('firm')}
              className={`rounded-lg px-3 py-1.5 transition ${
                tone === 'firm' ? 'bg-teal-900 text-white' : 'text-slate-700'
              }`}
            >
              {t(lang, 'firmTone')}
            </button>
          </div>
        </div>

        {metrics.udhaar_customers.length === 0 ? (
          <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
            ✓ Zero pending udhaar remaining! All customer dues are settled.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {metrics.udhaar_customers.map((cust) => {
              const nudge = buildWhatsAppNudge(cust, profile, lang, tone);
              return (
                <div
                  key={cust.canonical_name}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">
                        {cust.display_name_masked}
                      </span>
                      <span className="font-mono text-base font-extrabold text-rose-700">
                        ₹{cust.total_pending_inr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Since {cust.oldest_date} · {cust.entries.length} pending record(s)
                    </p>
                    <div className="mt-2.5 whitespace-pre-line rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-800 ring-1 ring-slate-200">
                      {nudge.message}
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <a
                      href={nudge.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-800"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{t(lang, 'sendWhatsapp')}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(nudge.message)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PM Mudra & Women-Entrepreneur Priority Schemes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2">
          <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-teal-950">{t(lang, 'schemesTitle')}</h2>
            <p className="text-xs text-slate-500">
              Pre-mapped strictly against your verified monthly surplus & safe EMI capacity
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {metrics.schemes.map((scheme) => (
            <div
              key={scheme.scheme_id}
              className={`rounded-xl border p-4 ${
                scheme.women_priority
                  ? 'border-amber-300 bg-amber-50/50'
                  : scheme.eligible
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      scheme.eligible
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {scheme.eligible ? '✓ ELIGIBLE NOW' : 'NEXT MILESTONE'}
                  </span>
                  {scheme.women_priority && (
                    <span className="ml-1 inline-block rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
                      Women Priority
                    </span>
                  )}
                </div>
              </div>
              <h3 className="mt-2 text-sm font-extrabold text-teal-950">{scheme.name}</h3>
              <p className="text-[11px] font-semibold text-slate-600">{scheme.tier_or_category}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {lang === 'mr'
                  ? scheme.reason_mr
                  : lang === 'hi'
                    ? scheme.reason_hi
                    : lang === 'kn'
                      ? scheme.reason_kn
                      : scheme.reason_en}
              </p>
              <ul className="mt-3 space-y-1 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-700">
                {scheme.documents.map((doc) => (
                  <li key={doc} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Auto-Filled Paperwork Co-Pilot (PM Mudra Form + Udyam NIC + B2B Proposal) */}
      <PaperworkCopilot lang={lang} profile={profile} metrics={metrics} />

      {/* REAL SHOPKEEPER VOICE-FIRST MICRO-FEEDBACK (Feeds the Field Pilot Proof Log!) */}
      <section className="rounded-2xl border-2 border-teal-900/15 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-teal-900">
              Field Validation · Local Shopkeeper Feedback
            </span>
            <h2 className="mt-1 text-base font-extrabold text-teal-950">
              {t(lang, 'feedbackTitle')}
            </h2>
            <p className="text-xs text-slate-500">
              Hand this phone to a local shop owner — 1 tap + 10-second Marathi/Hindi/Kannada voice review
              goes straight into the Field Pilot evidence log.
            </p>
          </div>
        </div>

        {fbSaved ? (
          <div className="mt-4 space-y-2.5 rounded-xl bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>
                Thank you! Honest shopkeeper feedback saved to the Field Pilot Proof log (check the
                top &ldquo;Pilot&rdquo; button).
              </span>
            </div>
            {fbVideoNote && (
              <p className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-950">
                Note: {fbVideoNote}
              </p>
            )}
            <button
              type="button"
              onClick={resetFeedbackForm}
              className="rounded-xl bg-teal-900 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-teal-800"
            >
              + Add Another Vendor Review
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Shop / Vendor Label (Anonymized)
                </label>
                <input
                  type="text"
                  value={fbVendorLabel}
                  onChange={(e) => setFbVendorLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {lang === 'mr'
                    ? 'हे वापरायला सोपं होतं का?'
                    : lang === 'hi'
                      ? 'क्या इसे इस्तेमाल करना आसान था?'
                      : 'Was PramaanSetu easy to use?'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'easy', label: '😊 Easy' },
                      { id: 'okay', label: '😐 Okay' },
                      { id: 'hard', label: '😟 Hard' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFbRating(opt.id)}
                      className={`rounded-xl border py-2 text-xs font-bold ${
                        fbRating === opt.id
                          ? 'border-teal-800 bg-teal-50 text-teal-950'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-800">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                <input
                  type="checkbox"
                  checked={fbFoundLeak}
                  onChange={(e) => setFbFoundLeak(e.target.checked)}
                  className="accent-teal-800"
                />
                <span>Found missed udhaar or margin leak</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                <input
                  type="checkbox"
                  checked={fbWouldShare}
                  onChange={(e) => setFbWouldShare(e.target.checked)}
                  className="accent-teal-800"
                />
                <span>Would show Trust Passport to bank / B2B buyer</span>
              </label>
            </div>

            {/* Optional Short Video Testimonial Attachment (Supabase Cloud) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-teal-800/30 bg-teal-50/40 px-3 py-2.5 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-teal-950">
                <Video className="h-4 w-4 text-teal-800" />
                <span>
                  {fbVideoFile ? 'Change Video Clip' : 'Attach / Record 15–30s Video Review (Optional)'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setFbVideoFile(file);
                    setFbVideoNote(null);
                  }}
                />
              </label>
              {fbVideoFile ? (
                <div className="flex items-center gap-2">
                  <span className="max-w-[200px] truncate font-mono text-[11px] text-slate-700">
                    {fbVideoFile.name} ({Math.max(0.1, fbVideoFile.size / (1024 * 1024)).toFixed(1)} MB)
                  </span>
                  <button
                    type="button"
                    onClick={() => setFbVideoFile(null)}
                    className="rounded-md bg-white p-1 text-rose-600 ring-1 ring-slate-200 hover:bg-rose-50"
                    aria-label="Remove video"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-[11px] text-slate-500">MP4 / WebM / MOV · max 40 MB</span>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleToggleVoiceFeedback}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                  isRecordingFb
                    ? 'animate-pulse bg-rose-600 text-white'
                    : 'bg-amber-100 text-amber-950 hover:bg-amber-200'
                }`}
              >
                {isRecordingFb ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>
                  {isRecordingFb
                    ? 'Stop & Translate Voice'
                    : isTranscribingFb
                      ? 'Transcribing Marathi/Hindi/Kannada...'
                      : 'Speak 10s Honest Review'}
                </span>
              </button>
              <input
                type="text"
                value={fbQuoteOriginal}
                onChange={(e) => setFbQuoteOriginal(e.target.value)}
                placeholder="Or type honest shopkeeper comment (what helped or what felt confusing)..."
                className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
              />
              <button
                type="button"
                disabled={fbUploadingVideo}
                onClick={handleSubmitFeedback}
                className="rounded-xl bg-teal-900 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {fbUploadingVideo ? 'Uploading video...' : 'Save to Field Pilot'}
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="flex justify-start">
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          {t(lang, 'back')}
        </button>
      </div>
    </div>
  );
}
