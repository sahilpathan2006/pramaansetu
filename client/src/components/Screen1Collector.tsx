import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  History,
  Loader2,
  MessageCircle,
  Mic,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import type {
  BusinessCategory,
  BusinessProfile,
  EvidenceArtifact,
  Language,
  PrimaryObjective,
  SavedBusinessSnapshot,
} from '../../../shared/types.ts';
import { scrubPiiText } from '../../../shared/reconcileEngine.ts';
import { t } from '../../../shared/i18n.ts';
import { compressImageToDataUrl } from '../utils/api.ts';
import { speakVernacular, stopSpeaking, VoiceClipRecorder } from '../utils/audio.ts';

interface Screen1CollectorProps {
  lang: Language;
  profile: BusinessProfile;
  setProfile: (p: BusinessProfile) => void;
  artifacts: EvidenceArtifact[];
  setArtifacts: (arts: EvidenceArtifact[]) => void;
  isSampleLoaded: boolean;
  onLoadSample: () => void;
  onRunExtraction: () => void;
  isExtracting: boolean;
  extractionError: string | null;
  savedSessions: SavedBusinessSnapshot[];
  onLoadSession: (snap: SavedBusinessSnapshot) => void;
  onOpenVault: () => void;
  onOpenWhatsappMode: () => void;
}

export function Screen1Collector({
  lang,
  profile,
  setProfile,
  artifacts,
  setArtifacts,
  isSampleLoaded,
  onLoadSample,
  onRunExtraction,
  isExtracting,
  extractionError,
  savedSessions,
  onLoadSession,
  onOpenVault,
  onOpenWhatsappMode,
}: Screen1CollectorProps) {
  const [waDraft, setWaDraft] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [lastRecordedVoice, setLastRecordedVoice] = useState<{
    label: string;
    previewUrl: string;
    durationSec: number;
  } | null>(null);
  const [voiceNoteText, setVoiceNoteText] = useState('');
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recorderRef = useRef<VoiceClipRecorder | null>(null);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSec(0);
      return;
    }
    const timer = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const scrubbedPreview = waDraft.trim() ? scrubPiiText(waDraft) : null;

  const handleSpeakInstructions = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    const text =
      lang === 'mr'
        ? 'नमस्कार! प्रमाणसेतू मध्ये स्वागत आहे. तुमच्या रोजच्या वहीचा फोटो, UPI स्क्रीनशॉट किंवा आजचा हिशोब १० सेकंदात बोलून जोडा. आम्ही तुमचा बँक-मान्य विश्वास पासपोर्ट तयार करू.'
        : lang === 'hi'
          ? 'नमस्ते! प्रमाणसेतु में आपका स्वागत है। अपनी रोज़ की डायरी का फोटो, UPI स्क्रीनशॉट या आज का हिसाब 10 सेकंड में बोलकर जोड़ें। हम आपका बैंक-मान्य ट्रस्ट पासपोर्ट बनाएंगे।'
          : lang === 'kn'
            ? 'ನಮಸ್ಕಾರ! ಪ್ರಮಾಣಸೇತುಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ದೈನಂದಿನ ಖಾತಾ ಪುಸ್ತಕದ ಫೋಟೋ, UPI ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಥವಾ ಇಂದಿನ ಲೆಕ್ಕವನ್ನು 10 ಸೆಕೆಂಡ್‌ನಲ್ಲಿ ಮಾತನಾಡಿ ಸೇರಿಸಿ. ನಾವು ನಿಮ್ಮ ಬ್ಯಾಂಕ್-ಮಾನ್ಯ ಟ್ರಸ್ಟ್ ಪಾಸ್‌ಪೋರ್ಟ್ ತಯಾರಿಸುತ್ತೇವೆ.'
            : 'Welcome to PramaanSetu. Upload photos of your daily khata diary, UPI screenshots, WhatsApp order chats, or speak a 10-second voice summary to build your bank-ready Trust Passport.';
    setIsSpeaking(true);
    speakVernacular(text, lang, () => setIsSpeaking(false));
  };

  const handleImageFiles = async (
    files: FileList | null,
    sourceType: 'KHATA_IMAGE' | 'UPI_SCREENSHOT'
  ) => {
    if (!files || files.length === 0) return;
    const prefix = sourceType === 'KHATA_IMAGE' ? 'SRC_KHATA' : 'SRC_UPI';
    const existingCount = artifacts.filter((a) => a.source_type === sourceType).length;
    const added: EvidenceArtifact[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const compressed = await compressImageToDataUrl(file);
      added.push({
        source_id: `${prefix}_${String(existingCount + i + 1).padStart(2, '0')}`,
        source_type: sourceType,
        label: file.name,
        mime_type: 'image/jpeg',
        preview_url: compressed,
        captured_at: new Date().toISOString(),
      });
    }
    setArtifacts([...artifacts, ...added]);
  };

  const handleAddWhatsapp = () => {
    if (!waDraft.trim()) return;
    const { masked, count } = scrubPiiText(waDraft.trim());
    const idx = artifacts.filter((a) => a.source_type === 'WHATSAPP_CHAT').length + 1;
    setArtifacts([
      ...artifacts,
      {
        source_id: `SRC_WA_${String(idx).padStart(2, '0')}`,
        source_type: 'WHATSAPP_CHAT',
        label: `WhatsApp Log #${idx}`,
        mime_type: 'text/plain',
        raw_text: waDraft.trim(),
        masked_text: masked,
        pii_redacted_count: count,
        captured_at: new Date().toISOString(),
      },
    ]);
    setWaDraft('');
  };

  const handleWhatsappFile = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const text = await files[0].text();
    setWaDraft(text);
  };

  const handleToggleVoice = async () => {
    setRecordingError(null);
    if (isRecording) {
      try {
        const clip = await recorderRef.current?.stop();
        setIsRecording(false);
        if (clip) {
          const idx = artifacts.filter((a) => a.source_type === 'VOICE_NOTE').length + 1;
          const label = `Voice Summary #${idx} (${clip.durationSec}s)`;
          setArtifacts([
            ...artifacts,
            {
              source_id: `SRC_VOICE_${String(idx).padStart(2, '0')}`,
              source_type: 'VOICE_NOTE',
              label,
              mime_type: clip.mimeType,
              preview_url: clip.dataUrl,
              raw_text: voiceNoteText.trim() || undefined,
              captured_at: new Date().toISOString(),
            },
          ]);
          setLastRecordedVoice({
            label,
            previewUrl: clip.dataUrl,
            durationSec: clip.durationSec,
          });
          setVoiceNoteText('');
        }
      } catch (e) {
        setIsRecording(false);
        setRecordingError(e instanceof Error ? e.message : 'Recording stopped unexpectedly');
      }
      return;
    }

    try {
      const rec = new VoiceClipRecorder();
      recorderRef.current = rec;
      await rec.start();
      setIsRecording(true);
    } catch (e) {
      setRecordingError(
        e instanceof Error
          ? e.message
          : 'Microphone blocked — you can type/dictate your evening summary below.'
      );
    }
  };

  const handleAddTypedVoiceNote = () => {
    if (!voiceNoteText.trim()) return;
    const idx = artifacts.filter((a) => a.source_type === 'VOICE_NOTE').length + 1;
    setArtifacts([
      ...artifacts,
      {
        source_id: `SRC_VOICE_${String(idx).padStart(2, '0')}`,
        source_type: 'VOICE_NOTE',
        label: `Spoken Summary #${idx}`,
        mime_type: 'text/plain',
        raw_text: voiceNoteText.trim(),
        captured_at: new Date().toISOString(),
      },
    ]);
    setVoiceNoteText('');
  };

  const removeArtifact = (sourceId: string) => {
    setArtifacts(artifacts.filter((a) => a.source_id !== sourceId));
  };

  return (
    <div className="space-y-6">
      {/* Hero + 1-Click Sample Evaluator Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-900 p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Zero LLM Math Hallucination · Neuro-Symbolic Verification</span>
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {lang === 'mr'
                ? 'तुमच्या वही व UPI मधून बँक-मान्य विश्वास पासपोर्ट बनवा'
                : lang === 'hi'
                  ? 'अपनी डायरी और UPI से बैंक-मान्य ट्रस्ट पासपोर्ट बनाएं'
                  : lang === 'kn'
                    ? 'ನಿಮ್ಮ ಖಾತಾ ಮತ್ತು UPI ನಿಂದ ಬ್ಯಾಂಕ್-ಮಾನ್ಯ ಟ್ರಸ್ಟ್ ಪಾಸ್‌ಪೋರ್ಟ್ ಮಾಡಿ'
                    : 'Turn Everyday Khata, UPI & WhatsApp Records into Verifiable Credit Proof'}
            </h1>
            <p className="max-w-2xl text-sm text-teal-100">
              {lang === 'mr'
                ? 'नवीन सॉफ्टवेअर शिकायची गरज नाही. रोजच्या वहीचे फोटो, GPay स्क्रीनशॉट किंवा १० सेकंदाचा आवाज जोडा.'
                : lang === 'hi'
                  ? 'कोई नया सॉफ्टवेयर सीखने की ज़रूरत नहीं। बस डायरी के फोटो, UPI स्क्रीनशॉट या 10 सेकंड की आवाज़ जोड़ें।'
                  : lang === 'kn'
                    ? 'ಹೊಸ ಸಾಫ್ಟ್‌ವೇರ್ ಕಲಿಯುವ ಅಗತ್ಯವಿಲ್ಲ. ದಿನನಿತ್ಯದ ಖಾತಾ ಫೋಟೋ, GPay ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಥವಾ 10 ಸೆಕೆಂಡ್ ಧ್ವನಿ ಸೇರಿಸಿ.'
                    : 'No English accounting software required. Capture handwritten diaries, UPI receipts, WhatsApp chats, or a 10-second Marathi/Hindi/Kannada voice summary.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSpeakInstructions}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              >
                <Volume2 className="h-4 w-4 text-amber-300" />
                <span>{isSpeaking ? t(lang, 'stopListening') : t(lang, 'listen')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenWhatsappMode}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-teal-950 transition hover:bg-emerald-400"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Didi</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 text-sm font-extrabold text-teal-950 shadow-sm transition hover:bg-amber-300"
            >
              <Sparkles className="h-4 w-4" />
              <span>{t(lang, 'loadSampleBtn')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Persistent Multi-Day Business Memory Bar */}
      {savedSessions.length > 0 && (
        <section className="rounded-2xl border border-teal-900/15 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-teal-100 p-1.5 text-teal-900">
                <History className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-teal-950">
                  Always-On Business Memory ({savedSessions.length} Saved Cycle
                  {savedSessions.length > 1 ? 's' : ''})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Tracks multi-week cash flow &amp; detects week-over-week cost spikes automatically
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                <TrendingUp className="h-3 w-3" />
                {savedSessions.reduce((s, x) => s + x.active_days, 0)} Total Active Days Logged
              </span>
              <button
                type="button"
                onClick={onOpenVault}
                className="rounded-lg bg-teal-900 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-2xs transition hover:bg-teal-800"
              >
                Open Report Vault ({savedSessions.length})
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {savedSessions.slice(0, 3).map((snap) => (
              <div
                key={snap.snapshot_id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">{snap.label}</p>
                  <p className="font-mono text-[10px] text-slate-600">
                    Inflow ₹{snap.verified_inflow_inr.toLocaleString('en-IN')} · Cost{' '}
                    {snap.expense_ratio_pct}% · Score {snap.forensic_score}/100
                  </p>
                </div>
                {snap.transactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onLoadSession(snap)}
                    className="rounded-lg bg-teal-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-teal-800"
                  >
                    Reload
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Lightweight Business Profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-teal-950">
            {lang === 'mr'
              ? '१. व्यवसायाची थोडक्यात माहिती'
              : lang === 'hi'
                ? '1. व्यवसाय की संक्षिप्त जानकारी'
                : lang === 'kn'
                  ? '1. ವ್ಯಾಪಾರದ ಸಂಕ್ಷಿಪ್ತ ಮಾಹಿತಿ'
                  : '1. Lightweight Business Profile'}
          </h2>
          {(profile.shop_name || profile.founder_name || profile.city_area) && (
            <button
              type="button"
              onClick={() =>
                setProfile({
                  ...profile,
                  shop_name: '',
                  founder_name: '',
                  city_area: '',
                  custom_category_label: '',
                })
              }
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
            >
              Clear
            </button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {t(lang, 'shopName')}
            </label>
            <input
              type="text"
              value={profile.shop_name}
              onChange={(e) => setProfile({ ...profile, shop_name: e.target.value })}
              placeholder="Enter your shop/business name (or click Sample above)"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {t(lang, 'founderName')}
            </label>
            <input
              type="text"
              value={profile.founder_name}
              onChange={(e) => setProfile({ ...profile, founder_name: e.target.value })}
              placeholder="Enter founder/owner name"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {t(lang, 'category')}
            </label>
            <select
              value={profile.category}
              onChange={(e) =>
                setProfile({ ...profile, category: e.target.value as BusinessCategory })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            >
              <option value="home_tiffin">🍱 Home Tiffin &amp; Homemade Food</option>
              <option value="kirana">🛒 Kirana / Grocery Store</option>
              <option value="tailoring">🧵 Tailoring / Boutique</option>
              <option value="local_repair">🔧 Mobile / Appliance / Auto Repair</option>
              <option value="beauty_salon">💄 Beauty Parlour / Salon / Mehendi</option>
              <option value="snacks_bakery">☕ Tea Stall / Snacks / Bakery</option>
              <option value="produce_dairy">🥬 Vegetable / Fruit / Dairy / Florist</option>
              <option value="garments_handicrafts">👗 Sarees / Garments / Handicrafts</option>
              <option value="tuition_services">📚 Home Tuition / Skill Coaching</option>
              <option value="other">✨ Other Business (Type your own)...</option>
            </select>
            {profile.category === 'other' && (
              <input
                type="text"
                value={profile.custom_category_label ?? ''}
                onChange={(e) =>
                  setProfile({ ...profile, custom_category_label: e.target.value })
                }
                placeholder="Type your business (e.g. Laundry, Stationery, Hardware, Bakery...)"
                className="mt-2 w-full rounded-xl border border-teal-700/40 bg-teal-50/40 px-3.5 py-2 text-sm font-medium focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            )}
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {t(lang, 'objective')}
              </label>
              <select
                value={profile.objective}
                onChange={(e) =>
                  setProfile({ ...profile, objective: e.target.value as PrimaryObjective })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-teal-700 focus:outline-none"
              >
                <option value="mudra_loan">Apply for PM Mudra / Udyogini Loan</option>
                <option value="b2b_orders">Win Bulk B2B / Hostel / Office Contract</option>
                <option value="udhaar_margins">Recover Udhaar & Fix Margin Leaks</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs font-semibold text-amber-950">
              <input
                type="checkbox"
                checked={profile.is_woman_owned}
                onChange={(e) => setProfile({ ...profile, is_woman_owned: e.target.checked })}
                className="h-4 w-4 rounded accent-teal-800"
              />
              <span>{t(lang, 'womanOwned')}</span>
            </label>
          </div>
        </div>
      </section>

      {/* Four Real-World Multimodal Evidence Channels */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* 1. Handwritten Khata Photo */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center gap-2">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{t(lang, 'khataUpload')}</h3>
              <p className="text-xs text-slate-500">Marathi / Hindi diary pages (auto-ignores crossed lines)</p>
            </div>
          </div>
          <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-teal-600 hover:bg-teal-50/40">
            <span className="text-xs font-bold text-teal-900">
              Tap to Capture Camera or Upload JPG/PNG
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              capture="environment"
              onChange={(e) => handleImageFiles(e.target.files, 'KHATA_IMAGE')}
              className="hidden"
            />
          </label>
        </div>

        {/* 2. UPI Payment Screenshots */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center gap-2">
            <div className="rounded-lg bg-emerald-100 p-2 text-emerald-800">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{t(lang, 'upiUpload')}</h3>
              <p className="text-xs text-slate-500">Extracts UTR numbers for Tier-1 Corroborated Proof</p>
            </div>
          </div>
          <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-emerald-600 hover:bg-emerald-50/40">
            <span className="text-xs font-bold text-emerald-900">
              Batch Upload GPay / PhonePe / Paytm Screenshots
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleImageFiles(e.target.files, 'UPI_SCREENSHOT')}
              className="hidden"
            />
          </label>
        </div>

        {/* 3. WhatsApp Orders & Udhaar Chat (with Pre-LLM PII Masking Preview!) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-teal-100 p-2 text-teal-800">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{t(lang, 'whatsappPaste')}</h3>
                <p className="text-xs text-slate-500">Phone numbers & UPI IDs masked locally before AI</p>
              </div>
            </div>
            <label className="cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200">
              Upload .txt
              <input
                type="file"
                accept=".txt,text/plain"
                onChange={(e) => handleWhatsappFile(e.target.files)}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={3}
            value={waDraft}
            onChange={(e) => setWaDraft(e.target.value)}
            placeholder="Paste WhatsApp order or udhaar messages here..."
            className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:border-teal-700 focus:outline-none"
          />
          {scrubbedPreview && scrubbedPreview.count > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>
                Privacy Guard: {scrubbedPreview.count} phone/UPI ID(s) will be masked locally before
                leaving your device.
              </span>
            </div>
          )}
          <button
            type="button"
            disabled={!waDraft.trim()}
            onClick={handleAddWhatsapp}
            className="mt-2 w-full rounded-xl bg-teal-900 py-2 text-xs font-bold text-white transition hover:bg-teal-800 disabled:opacity-40"
          >
            + Add Scrubbed WhatsApp Log
          </button>
        </div>

        {/* 4. Speak Your Day 10-Second Voice Entry (MediaRecorder -> Gemini Audio) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center gap-2">
            <div className="rounded-lg bg-rose-100 p-2 text-rose-800">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">{t(lang, 'voiceTitle')}</h3>
              <p className="text-xs text-slate-500">
                Native Gemini Audio (Marathi / Hindi / Hinglish — no flaky browser STT)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleVoice}
            className={`mt-1 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold transition ${
              isRecording
                ? 'animate-pulse bg-rose-600 text-white'
                : 'bg-amber-100 text-amber-950 hover:bg-amber-200'
            }`}
          >
            {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            <span>
              {isRecording
                ? `${t(lang, 'voiceStop')} (0:${String(recordingSec).padStart(2, '0')})`
                : t(lang, 'voiceStart')}
            </span>
          </button>

          {lastRecordedVoice && !isRecording && (
            <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5 text-[11px] text-emerald-950">
              <div className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                <span>Saved: {lastRecordedVoice.label} — Play back to verify:</span>
              </div>
              <audio controls src={lastRecordedVoice.previewUrl} className="mt-1.5 h-8 w-full" />
            </div>
          )}

          {recordingError && (
            <p className="mt-1.5 text-[11px] font-medium text-rose-700">{recordingError}</p>
          )}

          <div className="mt-2.5 flex gap-1.5">
            <input
              type="text"
              value={voiceNoteText}
              onChange={(e) => setVoiceNoteText(e.target.value)}
              placeholder='Or type summary: "आज ४५ डबे गेले, २,७०० आले..."'
              className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
            />
            <button
              type="button"
              disabled={!voiceNoteText.trim()}
              onClick={handleAddTypedVoiceNote}
              className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </div>
      </section>

      {/* Staged Evidence Tray */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-teal-950">
              Staged Evidence Bundle ({artifacts.length} items)
            </h2>
            {isSampleLoaded && (
              <p className="text-xs font-medium text-emerald-700">
                ✓ Loaded Sunita Tai’s realistic 7-day Marathi Khata + 3 UPI UTRs + WhatsApp + Voice
                bundle (seeded with 1 cross-channel match, 1 settled udhaar, 1 blurry digit & 1
                margin leak).
              </p>
            )}
          </div>
        </div>

        {artifacts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Upload at least one khata photo, UPI receipt, WhatsApp snippet, or voice note—or click{' '}
            <button
              type="button"
              onClick={onLoadSample}
              className="font-bold text-teal-900 underline"
            >
              Load Sunita Tai&apos;s Sample Shop
            </button>{' '}
            to test instantly.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {artifacts.map((art) => (
              <div
                key={art.source_id}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {art.preview_url &&
                  (art.source_type === 'KHATA_IMAGE' || art.source_type === 'UPI_SCREENSHOT') ? (
                    <img
                      src={art.preview_url}
                      alt={art.label}
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-teal-900">
                      {art.source_type === 'VOICE_NOTE' ? (
                        <Mic className="h-5 w-5" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded bg-teal-900/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-teal-900">
                      {art.source_id}
                    </span>
                    <p className="truncate text-xs font-bold text-slate-900">{art.label}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {art.raw_text ? art.raw_text.slice(0, 42) : art.mime_type}
                    </p>
                    {art.source_type === 'VOICE_NOTE' && art.preview_url && (
                      <audio controls src={art.preview_url} className="mt-1.5 h-7 w-full" />
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeArtifact(art.source_id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Remove ${art.label}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {extractionError && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
            <span className="flex-1">{extractionError}</span>
            <button
              type="button"
              disabled={isExtracting || artifacts.length === 0}
              onClick={onRunExtraction}
              className="shrink-0 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-extrabold text-white shadow-2xs hover:bg-rose-800 disabled:opacity-50"
            >
              {isExtracting ? 'Retrying...' : 'Retry Live AI →'}
            </button>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            disabled={artifacts.length === 0 || isExtracting}
            onClick={onRunExtraction}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-900 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t(lang, 'analyzing')}</span>
              </>
            ) : (
              <span>{t(lang, 'analyzeBtn')} →</span>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
