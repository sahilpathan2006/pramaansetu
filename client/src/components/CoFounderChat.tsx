import { useRef, useState } from 'react';
import { Bot, Loader2, Mic, Send, ShieldCheck, Square, Volume2 } from 'lucide-react';
import type {
  BusinessProfile,
  CoFounderChatMessage,
  Language,
  ReconciledTransaction,
  TrustPassportMetrics,
} from '../../../shared/types.ts';
import { askCoFounderApi } from '../utils/api.ts';
import { speakVernacular, VoiceClipRecorder } from '../utils/audio.ts';

interface CoFounderChatProps {
  lang: Language;
  profile: BusinessProfile;
  metrics: TrustPassportMetrics;
  transactions: ReconciledTransaction[];
}

export function CoFounderChat({ lang, profile, metrics, transactions }: CoFounderChatProps) {
  const [messages, setMessages] = useState<CoFounderChatMessage[]>([
    {
      id: 'cf_welcome',
      role: 'assistant',
      mode: 'deterministic_grounded',
      text:
        lang === 'mr'
          ? `मी तुमचा २४×७ व्हॉइस को-फाउंडर आहे. मुद्रा कर्ज, थकीत उधारी, नफा वाढवणे किंवा B2B ऑर्डरबद्दल मराठी/हिंदीत कोणताही प्रश्न विचारा — मी फक्त तुमच्या सिद्ध पुराव्यांमधूनच उत्तर देतो.`
          : lang === 'hi'
            ? `मैं आपका 24×7 वॉइस को-फाउंडर हूँ। मुद्रा लोन, बकाया उधार, मुनाफा या B2B ऑर्डर के बारे में हिंदी/मराठी में कुछ भी पूछें — मैं केवल आपके सत्यापित रिकॉर्ड से ही जवाब दूँगा।`
            : lang === 'kn'
              ? `ನಾನು ನಿಮ್ಮ 24×7 ಧ್ವನಿ ಸಹ-ಸ್ಥಾಪಕ. ಮುದ್ರಾ ಸಾಲ, ಬಾಕಿ ಉದ್ರಿ, ಲಾಭ ಹೆಚ್ಚಳ ಅಥವಾ B2B ಆರ್ಡರ್ ಬಗ್ಗೆ ಕನ್ನಡದಲ್ಲಿ ಏನಾದರೂ ಕೇಳಿ — ನಾನು ನಿಮ್ಮ ದೃಢೀಕೃತ ದಾಖಲೆಗಳಿಂದ ಮಾತ್ರ ಉತ್ತರಿಸುತ್ತೇನೆ.`
              : `I am your 24×7 grounded Co-Founder. Ask me anything about Mudra loan eligibility, pending udhaar, margin leaks, or B2B capacity—every answer cites exact verified rows.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [draft, setDraft] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<VoiceClipRecorder | null>(null);

  const quickChips =
    lang === 'mr'
      ? [
          'मला मुद्रा लोन मिळेल का?',
          'कोणाकडे उधारी बाकी आहे?',
          'नफा का कमी होतोय?',
          'हॉस्टेल B2B ऑर्डरसाठी क्षमता किती?',
        ]
      : lang === 'hi'
        ? [
            'क्या मुझे मुद्रा लोन मिलेगा?',
            'किसका उधार बाकी है?',
            'मुनाफा क्यों कम हो रहा है?',
            'B2B ऑर्डर की क्षमता कितनी है?',
          ]
        : lang === 'kn'
          ? [
              'ನನಗೆ ಮುದ್ರಾ ಸಾಲ ಸಿಗುತ್ತದೆಯೇ?',
              'ಯಾರ ಬಾಕಿ ಉಳಿದಿದೆ?',
              'ಲಾಭ ಏಕೆ ಕಡಿಮೆ ಆಗುತ್ತಿದೆ?',
              'B2B ಆರ್ಡರ್ ಸಾಮರ್ಥ್ಯ ಎಷ್ಟು?',
            ]
          : [
              'Do I qualify for PM Mudra or Udyogini?',
              'Who owes pending udhaar right now?',
              'Where is my margin leaking?',
              'What is my B2B fulfillment capacity?',
            ];

  const sendQuestion = async (questionText: string) => {
    if (!questionText.trim() || isLoading) return;
    const userMsg: CoFounderChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: questionText.trim(),
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    setIsLoading(true);

    const res = await askCoFounderApi({
      question: questionText.trim(),
      profile,
      metrics,
      transactions,
      language: lang,
    });

    setMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        cited_tx_ids: res.cited_tx_ids,
        mode: res.mode,
        timestamp: new Date().toISOString(),
      },
    ]);
    setIsLoading(false);
  };

  const toggleVoiceAsk = async () => {
    if (isRecording) {
      try {
        const clip = await recorderRef.current?.stop();
        setIsRecording(false);
        if (clip) {
          setIsLoading(true);
          const res = await askCoFounderApi({
            base64Audio: clip.base64,
            mimeType: clip.mimeType,
            profile,
            metrics,
            transactions,
            language: lang,
          });
          setMessages((prev) => [
            ...prev,
            {
              id: `u_${Date.now()}`,
              role: 'user',
              text: `🎙️ ${res.transcript}`,
              timestamp: new Date().toISOString(),
            },
            {
              id: `a_${Date.now() + 1}`,
              role: 'assistant',
              text: res.answer,
              cited_tx_ids: res.cited_tx_ids,
              mode: res.mode,
              timestamp: new Date().toISOString(),
            },
          ]);
          setIsLoading(false);
        }
      } catch {
        setIsRecording(false);
        setIsLoading(false);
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

  return (
    <section className="rounded-2xl border-2 border-teal-900/15 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-teal-900 p-2 text-amber-300">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-teal-950">
              Ask Your Vernacular Voice Co-Founder (Zero Hallucination)
            </h2>
            <p className="text-xs text-slate-500">
              Speak or type in Marathi, Hindi, or English — answers cite exact verified ledger IDs
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-emerald-900">
          <ShieldCheck className="h-3.5 w-3.5" /> Grounded Strictly in Ledger
        </span>
      </div>

      {/* Quick Prompt Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {quickChips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => sendQuestion(chip)}
            className="rounded-full border border-teal-800/20 bg-teal-50/70 px-3 py-1 text-[11px] font-bold text-teal-950 transition hover:bg-teal-100"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Conversation History */}
      <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto rounded-xl bg-[#FAF8F4] p-3.5">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                m.role === 'user'
                  ? 'bg-teal-900 font-semibold text-white'
                  : 'border border-slate-200 bg-white text-slate-800'
              }`}
            >
              <p>{m.text}</p>
              {m.role === 'assistant' && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {m.cited_tx_ids?.map((id) => (
                      <span
                        key={id}
                        className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200"
                      >
                        {id}
                      </span>
                    ))}
                    <span className="text-[10px] text-slate-400">
                      {m.mode === 'gemini_live' ? 'Gemini Grounded' : 'Deterministic Engine'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakVernacular(m.text, lang)}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950 hover:bg-amber-200"
                  >
                    <Volume2 className="h-3 w-3" />
                    <span>Listen</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-teal-900">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Checking verified ledger...</span>
          </div>
        )}
      </div>

      {/* Voice + Text Composer */}
      <div className="mt-3 flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={toggleVoiceAsk}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition sm:px-3.5 sm:py-2.5 ${
            isRecording
              ? 'animate-pulse bg-rose-600 text-white'
              : 'bg-amber-400 text-teal-950 hover:bg-amber-300'
          }`}
        >
          {isRecording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{isRecording ? 'Stop' : 'Speak'}</span>
        </button>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendQuestion(draft)}
          placeholder={
            lang === 'mr'
              ? 'मराठी, हिंदी किंवा English मध्ये प्रश्न विचारा...'
              : lang === 'hi'
                ? 'हिंदी, मराठी या English में सवाल पूछें...'
                : lang === 'kn'
                  ? 'ಕನ್ನಡ ಅಥವಾ English ನಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ...'
                  : 'Ask your Co-Founder in Marathi, Hindi, Kannada, or English...'
          }
          className="min-w-0 w-full flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-teal-700 focus:outline-none"
        />
        <button
          type="button"
          disabled={!draft.trim() || isLoading}
          onClick={() => sendQuestion(draft)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-teal-900 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-40 sm:px-4"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Ask</span>
        </button>
      </div>
    </section>
  );
}
