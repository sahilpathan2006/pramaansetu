import { CheckCircle2, Cpu, KeyRound, MessageCircle, ShieldCheck, Users } from 'lucide-react';
import type { Language } from '../../../shared/types.ts';
import { t } from '../../../shared/i18n.ts';

interface HeaderProps {
  lang: Language;
  setLang: (lang: Language) => void;
  currentStep: 1 | 2 | 3 | 4;
  maxReachedStep: 1 | 2 | 3 | 4;
  onSelectStep: (step: 1 | 2 | 3 | 4) => void;
  onOpenPilotModal: () => void;
  pilotCount: number;
  whatsappMode: boolean;
  onToggleWhatsappMode: () => void;
  onOpenInspector: () => void;
  onOpenApiModal: () => void;
  byokActive: boolean;
}

export function Header({
  lang,
  setLang,
  currentStep,
  maxReachedStep,
  onSelectStep,
  onOpenPilotModal,
  pilotCount,
  whatsappMode,
  onToggleWhatsappMode,
  onOpenInspector,
  onOpenApiModal,
  byokActive,
}: HeaderProps) {
  const steps: Array<{ id: 1 | 2 | 3 | 4; label: string }> = [
    { id: 1, label: t(lang, 'step1') },
    { id: 2, label: t(lang, 'step2') },
    { id: 3, label: t(lang, 'step3') },
    { id: 4, label: t(lang, 'step4') },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-teal-900/10 bg-[#FAF8F4]/95 backdrop-blur-md">
      <div className="mx-auto max-w-5xl px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand */}
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-900 text-amber-300 shadow-sm sm:h-10 sm:w-10">
              <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-teal-950 sm:text-lg">
                  PramaanSetu
                </span>
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 sm:px-2 sm:text-[11px]">
                  GHCI 27
                </span>
              </div>
              <p className="hidden text-xs text-slate-600 sm:block">{t(lang, 'appTagline')}</p>
            </div>
          </div>

          {/* Right Controls: WhatsApp Daily Mode + AI Inspector + API + Field Pilot + 4-Language */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onToggleWhatsappMode}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold shadow-xs transition sm:gap-1.5 sm:px-3 sm:text-xs ${
                whatsappMode
                  ? 'bg-[#075E54] text-white'
                  : 'border border-emerald-700/25 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{whatsappMode ? '4-Step Studio' : 'WhatsApp'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenInspector}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 sm:px-2.5"
              title="Open Technical Judge Neuro-Symbolic Inspector"
              aria-label="AI Inspector"
            >
              <Cpu className="h-3.5 w-3.5 text-teal-800" />
              <span className="hidden md:inline">AI Inspector</span>
            </button>

            <button
              type="button"
              onClick={onOpenApiModal}
              className="relative inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 sm:px-2.5"
              title="API Quota Guard & Optional Backup Key"
              aria-label="API Quota Guard"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden md:inline">API</span>
              {byokActive && (
                <span className="h-2 w-2 rounded-full bg-emerald-500" title="Backup key active" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenPilotModal}
              className="inline-flex items-center gap-1 rounded-full border border-teal-800/20 bg-white px-2 py-1.5 text-[11px] font-semibold text-teal-900 shadow-xs transition hover:bg-teal-50 sm:gap-1.5 sm:px-2.5 sm:text-xs"
            >
              <Users className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden sm:inline">{t(lang, 'fieldPilotBtn')}</span>
              <span className="rounded-full bg-teal-900 px-1.5 py-0.2 text-[10px] font-bold text-white">
                {pilotCount}
              </span>
            </button>

            <div
              className="inline-flex rounded-full border border-slate-300 bg-white p-0.5 text-[11px] font-semibold shadow-xs sm:text-xs"
              role="group"
              aria-label="Language switcher"
            >
              {(
                [
                  { code: 'mr', label: 'मराठी' },
                  { code: 'hi', label: 'हिंदी' },
                  { code: 'kn', label: 'ಕನ್ನಡ' },
                  { code: 'en', label: 'EN' },
                ] as Array<{ code: Language; label: string }>
              ).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  className={`rounded-full px-2 py-1 transition sm:px-2.5 ${
                    lang === item.code
                      ? 'bg-teal-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4-Stage Mobile-Friendly Stepper */}
        {!whatsappMode && (
          <nav className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Workflow steps">
            {steps.map((step) => {
              const unlocked = step.id <= maxReachedStep;
              const active = step.id === currentStep;
              const done = step.id < currentStep;
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelectStep(step.id)}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-teal-900 text-white shadow-sm'
                      : done
                        ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                        : unlocked
                          ? 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                          : 'cursor-not-allowed bg-slate-100 text-slate-400'
                  }`}
                >
                  {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{step.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
