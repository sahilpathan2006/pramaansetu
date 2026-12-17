import { useRef, useState } from 'react';
import {
  Camera,
  CheckCheck,
  CheckCircle2,
  FileBadge2,
  Loader2,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  BusinessProfile,
  EvidenceArtifact,
  Language,
  ReconciledTransaction,
  TrustPassportMetrics,
} from '../../../shared/types.ts';
import { scrubPiiText } from '../../../shared/reconcileEngine.ts';
import { compressImageToDataUrl } from '../utils/api.ts';
import { speakVernacular, VoiceClipRecorder } from '../utils/audio.ts';
import { BoundingBoxViewer } from './BoundingBoxViewer.tsx';

interface WhatsAppChatModeProps {
  lang: Language;
  profile: BusinessProfile;
  artifacts: EvidenceArtifact[];
  transactions: ReconciledTransaction[];
  metrics: TrustPassportMetrics | null;
  isExtracting: boolean;
  onAddArtifactAndRun: (artifact: EvidenceArtifact) => Promise<void>;
  onRunSampleInChat: () => Promise<void>;
  onConfirmTx: (txId: string) => void;
  onEditAmount: (txId: string, newAmount: number) => void;
  onDeleteTx: (txId: string) => void;
  onOpenPassport: () => void;
  onOpenCoFounder: () => void;
}

export function WhatsAppChatMode({
  lang,
  profile,
  artifacts,
  transactions,
  metrics,
  isExtracting,
  onAddArtifactAndRun,
  onRunSampleInChat,
  onConfirmTx,
  onEditAmount,
  onDeleteTx,
  onOpenPassport,
  onOpenCoFounder,
}: WhatsAppChatModeProps) {
  const [textInput, setTextInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [draftAmt, setDraftAmt] = useState('');
  const recorderRef = useRef<VoiceClipRecorder | null>(null);

  const artifactById = new Map(artifacts.map((a) => [a.source_id, a]));
  const reviewQueue = transactions.filter(
    (tx) => tx.reconciliation_status === 'ACTIVE' && tx.needs_review && !tx.user_confirmed
  );

  const handlePhotoPick = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const file = files[0];
    const url = await compressImageToDataUrl(file);
    const isUpi = /gpay|phonepe|paytm|upi|screenshot/i.test(file.name);
    const art: EvidenceArtifact = {
      source_id: `SRC_WA_IMG_${Date.now().toString().slice(-4)}`,
      source_type: isUpi ? 'UPI_SCREENSHOT' : 'KHATA_IMAGE',
      label: file.name,
      mime_type: 'image/jpeg',
      preview_url: url,
      captured_at: new Date().toISOString(),
    };
    await onAddArtifactAndRun(art);
  };

  const handleSendText = async () => {
    if (!textInput.trim()) return;
    const { masked, count } = scrubPiiText(textInput.trim());
    const art: EvidenceArtifact = {
      source_id: `SRC_CHAT_${Date.now().toString().slice(-4)}`,
      source_type: 'WHATSAPP_CHAT',
      label: 'Daily Chat Entry',
      mime_type: 'text/plain',
      raw_text: textInput.trim(),
      masked_text: masked,
      pii_redacted_count: count,
      captured_at: new Date().toISOString(),
    };
    setTextInput('');
    await onAddArtifactAndRun(art);
  };

  const handleMicToggle = async () => {
    if (isRecording) {
      try {
        const clip = await recorderRef.current?.stop();
        setIsRecording(false);
        if (clip) {
          await onAddArtifactAndRun({
            source_id: `SRC_VOICE_${Date.now().toString().slice(-4)}`,
            source_type: 'VOICE_NOTE',
            label: `Voice Note (${clip.durationSec}s)`,
            mime_type: clip.mimeType,
            preview_url: clip.dataUrl,
            captured_at: new Date().toISOString(),
          });
        }
      } catch {
        setIsRecording(false);
      }
      return;
    }

    try {
      const rec = new VoiceClipRecorder();
      recorderRef.current = rec;
      await rec.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  };

  const greetingText =
    lang === 'mr'
      ? `नमस्कार ${profile.founder_name}! मी प्रमाणसेतू दीदी. इथे तुमच्या वहीचा फोटो, GPay स्क्रीनशॉट किंवा १० सेकंदाचा आवाज पाठवा — मी लगेच हिशोब व पासपोर्ट तयार करते.`
      : lang === 'hi'
        ? `नमस्ते ${profile.founder_name}! मैं प्रमाणसेतु दीदी हूँ। यहाँ डायरी का फोटो, GPay स्क्रीनशॉट या 10 सेकंड का वॉइस नोट भेजें — मैं तुरंत हिसाब और पासपोर्ट बना दूंगी।`
        : lang === 'kn'
          ? `ನಮಸ್ಕಾರ ${profile.founder_name}! ನಾನು ಪ್ರಮಾಣಸೇತು ದೀದಿ. ಇಲ್ಲಿ ನಿಮ್ಮ ಖಾತಾ ಪುಸ್ತಕದ ಫೋಟೋ, GPay ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಥವಾ ೧೦ ಸೆಕೆಂಡ್ ಧ್ವನಿ ಸಂದೇಶ ಕಳುಹಿಸಿ — ನಾನು ತಕ್ಷಣ ಲೆಕ್ಕ ಮತ್ತು ಟ್ರಸ್ಟ್ ಪಾಸ್‌ಪೋರ್ಟ್ ಸಿದ್ಧಪಡಿಸುತ್ತೇನೆ.`
          : `Namaste ${profile.founder_name}! I am PramaanSetu Didi. Drop a photo of your diary, a UPI screenshot, or a 10-second voice note right here—I will reconcile it immediately.`;

  return (
    <div className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-slate-300 bg-[#EFEAE2] shadow-lg">
      {/* Authentic WhatsApp-Style Header */}
      <div className="flex items-center justify-between bg-[#075E54] px-4 py-3 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-400 font-extrabold text-teal-950">
            PS
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-extrabold">PramaanSetu Didi</h2>
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
            </div>
            <p className="text-[11px] text-emerald-100">
              Always-On Vernacular Co-Founder · Online
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => speakVernacular(greetingText, lang)}
          className="rounded-full bg-white/15 p-2 text-amber-200 hover:bg-white/25"
          title="Listen"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>

      {/* Chat Thread */}
      <div className="max-h-[64vh] space-y-3 overflow-y-auto p-4">
        {/* Incoming Co-Founder Welcome Bubble */}
        <div className="max-w-[88%] rounded-2xl rounded-tl-xs bg-white p-3.5 text-sm text-slate-800 shadow-xs">
          <p className="leading-relaxed">{greetingText}</p>
          <button
            type="button"
            disabled={isExtracting}
            onClick={onRunSampleInChat}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-teal-950 shadow-2xs hover:bg-amber-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {lang === 'mr'
                ? 'आजचा नमुना (वही + ४ UPI) पाठवून पहा'
                : lang === 'hi'
                  ? 'आज का सैंपल (डायरी + 4 UPI) भेजकर देखें'
                  : lang === 'kn'
                    ? 'ಇಂದಿನ ಮಾದರಿ (ಖಾತಾ + ೪ UPI) ಕಳುಹಿಸಿ'
                    : "Send Sunita Tai's Sample Bundle"}
            </span>
          </button>
        </div>

        {/* Outgoing User Evidence Bubbles */}
        {artifacts.map((art) => (
          <div key={art.source_id} className="flex justify-end">
            <div className="max-w-[82%] rounded-2xl rounded-tr-xs bg-[#D9FDD3] p-2.5 text-xs text-slate-900 shadow-xs">
              {art.preview_url &&
              (art.source_type === 'KHATA_IMAGE' || art.source_type === 'UPI_SCREENSHOT') ? (
                <img
                  src={art.preview_url}
                  alt={art.label}
                  className="mb-1.5 max-h-40 w-full rounded-lg object-cover"
                />
              ) : null}
              <p className="font-bold">{art.label}</p>
              {art.raw_text && (
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-700">{art.raw_text}</p>
              )}
              <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-emerald-800">
                <span>{art.source_id}</span>
                <CheckCheck className="h-3.5 w-3.5 text-sky-600" />
              </div>
            </div>
          </div>
        ))}

        {isExtracting && (
          <div className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-bold text-teal-900 shadow-xs">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Reading records &amp; checking duplicates...</span>
          </div>
        )}

        {/* Co-Founder Verification & Action Bubbles */}
        {metrics && (
          <>
            <div className="max-w-[90%] rounded-2xl rounded-tl-xs bg-white p-3.5 text-xs text-slate-800 shadow-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  Verified ₹{metrics.verified_inflow_inr.toLocaleString('en-IN')} across{' '}
                  {metrics.active_operating_days} days!
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-slate-700">
                <li>
                  • Net Surplus:{' '}
                  <strong>₹{metrics.net_surplus_inr.toLocaleString('en-IN')}</strong> (
                  {metrics.profit_margin_pct}% margin)
                </li>
                <li>
                  • Duplicate Prevented:{' '}
                  <strong>₹{metrics.duplicate_prevented_inr.toLocaleString('en-IN')}</strong> (
                  {metrics.corroborated_match_count} Khata↔UPI corroborated)
                </li>
                <li>
                  • Pending Udhaar:{' '}
                  <strong className="text-rose-700">
                    ₹{metrics.pending_udhaar_inr.toLocaleString('en-IN')}
                  </strong>{' '}
                  ({metrics.settled_udhaar_count} cleared automatically)
                </li>
                <li>
                  • Bank Forensic Score:{' '}
                  <strong className="text-teal-900">
                    {metrics.forensic_report.score}/100 ({metrics.forensic_report.grade})
                  </strong>
                </li>
              </ul>
            </div>

            {/* Inline Blurry Digit Check right inside WhatsApp thread! */}
            {reviewQueue.map((tx) => (
              <div
                key={tx.tx_id}
                className="max-w-[92%] space-y-2.5 rounded-2xl rounded-tl-xs border-2 border-amber-400 bg-white p-3.5 shadow-sm"
              >
                <p className="text-xs font-extrabold text-amber-950">
                  🔎 Quick Check: Is {tx.counterparty_masked} ₹{tx.amount_inr}?
                </p>
                <BoundingBoxViewer
                  artifact={artifactById.get(tx.source_id)}
                  box2d={tx.box_2d}
                  excerpt={tx.source_excerpt}
                  zoomToBox
                />
                {editingTxId === tx.tx_id ? (
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={draftAmt}
                      onChange={(e) => setDraftAmt(e.target.value)}
                      className="w-28 rounded-lg border border-teal-700 px-2.5 py-1.5 text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Math.round(Number(draftAmt));
                        if (val > 0) onEditAmount(tx.tx_id, val);
                        setEditingTxId(null);
                      }}
                      className="rounded-lg bg-teal-900 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onConfirmTx(tx.tx_id)}
                      className="flex-1 rounded-xl bg-emerald-700 py-2 text-xs font-extrabold text-white"
                    >
                      Yes, ₹{tx.amount_inr} ✓
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTxId(tx.tx_id);
                        setDraftAmt(String(tx.amount_inr));
                      }}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTx(tx.tx_id)}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                    >
                      Discard
                    </button>
                  </div>
                )}
              </div>
            ))}

            {/* Quick Action Buttons Bubble */}
            <div className="flex max-w-[90%] flex-wrap gap-2 rounded-2xl rounded-tl-xs bg-white p-3 shadow-xs">
              <button
                type="button"
                onClick={onOpenPassport}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-900 px-3 py-2.5 text-xs font-extrabold text-white hover:bg-teal-800"
              >
                <FileBadge2 className="h-4 w-4 text-amber-300" />
                <span>Open Trust Passport</span>
              </button>
              <button
                type="button"
                onClick={onOpenCoFounder}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 text-xs font-extrabold text-teal-950 hover:bg-amber-300"
              >
                <Sparkles className="h-4 w-4" />
                <span>Udhaar &amp; Paperwork</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* WhatsApp-Style Bottom Composer Bar */}
      <div className="flex items-center gap-2 border-t border-slate-300 bg-[#F0F2F5] px-3 py-2.5">
        <label
          className="cursor-pointer rounded-full bg-white p-2.5 text-teal-900 shadow-2xs hover:bg-slate-100"
          title="Snap or Upload Khata/UPI"
        >
          <Camera className="h-5 w-5" />
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handlePhotoPick(e.target.files)}
            className="hidden"
          />
        </label>

        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSendText()}
          placeholder={
            lang === 'mr'
              ? 'आजचा हिशोब लिहा किंवा फोटो पाठवा...'
              : 'Type today’s sales/udhaar or send photo...'
          }
          className="flex-1 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs focus:border-teal-700 focus:outline-none"
        />

        {textInput.trim() ? (
          <button
            type="button"
            onClick={handleSendText}
            className="rounded-full bg-[#075E54] p-2.5 text-white shadow-xs"
            aria-label="Send message"
          >
            <Send className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleMicToggle}
            className={`rounded-full p-2.5 text-white shadow-xs transition ${
              isRecording ? 'animate-pulse bg-rose-600' : 'bg-[#00A884] hover:bg-[#008f6f]'
            }`}
            aria-label="Record voice note"
          >
            {isRecording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
        )}
      </div>
    </div>
  );
}
