import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Copy, FileCheck2, Landmark, Printer, Send } from 'lucide-react';
import type { BusinessProfile, Language, TrustPassportMetrics } from '../../../shared/types.ts';
import { buildPaperworkPacket } from '../../../shared/reconcileEngine.ts';
import { escapeHtml, printCleanDocument } from '../utils/printReport.ts';

interface PaperworkCopilotProps {
  lang: Language;
  profile: BusinessProfile;
  metrics: TrustPassportMetrics;
}

export function PaperworkCopilot({ lang, profile, metrics }: PaperworkCopilotProps) {
  const [tab, setTab] = useState<'mudra' | 'udyam' | 'b2b'>('mudra');
  const [letterLang, setLetterLang] = useState<'en' | 'local'>(lang === 'en' ? 'en' : 'local');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLetterLang(lang === 'en' ? 'en' : 'local');
  }, [lang]);

  const packet = buildPaperworkPacket(profile, metrics, lang);

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const activeLetter =
    letterLang === 'local' ? packet.b2b_proposal_letter_local : packet.b2b_proposal_letter_en;

  const printMudraForm = () => {
    const rowsHtml = packet.mudra_form_fields
      .map(
        (f) =>
          `<tr><td><strong>${escapeHtml(f.label)}</strong></td><td>${escapeHtml(f.value)}</td><td>${escapeHtml(f.source)}</td></tr>`
      )
      .join('');
    printCleanDocument(
      `PM Mudra (${packet.mudra_recommended_tier}) Pre-Filled Application Summary`,
      `${profile.shop_name} · Founder: ${profile.founder_name} · ${profile.city_area}`,
      `<table><thead><tr><th>Bank Application Field</th><th>Auto-Filled Value</th><th>Proof Basis</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
    );
  };

  const printUdyamGuide = () => {
    const steps = [
      '1. Keep Aadhaar & Aadhaar-linked mobile number ready for OTP.',
      `2. Enter NIC Code ${packet.udyam_nic_code} under Service / Manufacturing activity.`,
      '3. Enter PAN & Bank Account IFSC (same account receiving your UPI payments).',
      '4. Download instant Udyam Certificate PDF and attach alongside PramaanSetu Trust Passport.',
    ]
      .map((s) => `<li>${escapeHtml(s)}</li>`)
      .join('');
    printCleanDocument(
      `Udyam MSME Registration Helper — NIC ${packet.udyam_nic_code}`,
      `${profile.shop_name} · ${packet.udyam_enterprise_class}`,
      `<p><strong>Activity Description:</strong> ${escapeHtml(packet.udyam_nic_description)}</p><h3>Registration Checklist (udyamregistration.gov.in — Zero Fee)</h3><ul>${steps}</ul>`
    );
  };

  const printB2bLetter = () => {
    printCleanDocument(
      'Formal B2B Supply & Capacity Proposal',
      `${profile.shop_name} · ${profile.founder_name} (${profile.city_area})`,
      `<pre>${escapeHtml(activeLetter)}</pre>`
    );
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-amber-100 p-2 text-amber-800">
            <FileCheck2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-teal-950">
              Auto-Filled Paperwork Co-Pilot (Ready for Bank &amp; B2B Buyers)
            </h2>
            <p className="text-xs text-slate-500">
              Pre-fills PM Mudra application data, maps exact Udyam NIC code, and drafts formal
              supply letters
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('mudra')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
              tab === 'mudra' ? 'bg-teal-900 text-white' : 'text-slate-700'
            }`}
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>PM Mudra Pre-Fill</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('udyam')}
            className={`rounded-lg px-3 py-1.5 transition ${
              tab === 'udyam' ? 'bg-teal-900 text-white' : 'text-slate-700'
            }`}
          >
            Udyam NIC ({packet.udyam_nic_code})
          </button>
          <button
            type="button"
            onClick={() => setTab('b2b')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
              tab === 'b2b' ? 'bg-teal-900 text-white' : 'text-slate-700'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>B2B Proposal</span>
          </button>
        </div>
      </div>

      {tab === 'mudra' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-950">
            <span>
              Recommended Application: PMMY Mudra {packet.mudra_recommended_tier} (Zero Collateral)
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={printMudraForm}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    packet.mudra_form_fields.map((f) => `${f.label}: ${f.value}`).join('\n')
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-teal-900 ring-1 ring-emerald-200"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copied ? 'Copied ✓' : 'Copy Bank Form Summary'}</span>
              </button>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">Bank Application Field</th>
                  <th className="px-3.5 py-2.5">Auto-Filled Value</th>
                  <th className="px-3.5 py-2.5">Proof Basis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {packet.mudra_form_fields.map((f) => (
                  <tr key={f.label}>
                    <td className="px-3.5 py-2.5 font-bold text-slate-700">{f.label}</td>
                    <td className="px-3.5 py-2.5 font-semibold text-teal-950">{f.value}</td>
                    <td className="px-3.5 py-2.5 font-mono text-[10px] text-slate-500">
                      {f.source}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'udyam' && (
        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded bg-teal-900 px-2 py-0.5 font-mono text-xs font-extrabold text-amber-300">
                NIC 2008 Code: {packet.udyam_nic_code}
              </span>
              <p className="mt-1.5 text-sm font-extrabold text-slate-900">
                {packet.udyam_nic_description}
              </p>
              <p className="text-slate-600">{packet.udyam_enterprise_class}</p>
            </div>
            <button
              type="button"
              onClick={printUdyamGuide}
              className="inline-flex items-center gap-1 rounded-xl bg-teal-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / Save PDF</span>
            </button>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <p className="mb-2 font-extrabold text-teal-950">
              Free 5-Minute Udyam Assist Checklist (udyamregistration.gov.in — Zero Fee):
            </p>
            <ul className="space-y-1.5 text-slate-700">
              {[
                '1. Keep Aadhaar & Aadhaar-linked mobile number ready for OTP.',
                `2. Enter NIC Code ${packet.udyam_nic_code} under Service / Manufacturing activity.`,
                '3. Enter PAN & Bank Account IFSC (same account receiving your UPI payments).',
                '4. Download instant Udyam Certificate PDF and attach alongside PramaanSetu Trust Passport.',
              ].map((step) => (
                <li key={step} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'b2b' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setLetterLang('en')}
                className={`rounded-md px-2.5 py-1 ${
                  letterLang === 'en' ? 'bg-teal-900 text-white' : 'text-slate-700'
                }`}
              >
                Formal English (Corporate/Hostel)
              </button>
              <button
                type="button"
                onClick={() => setLetterLang('local')}
                className={`rounded-md px-2.5 py-1 ${
                  letterLang === 'local' ? 'bg-teal-900 text-white' : 'text-slate-700'
                }`}
              >
                {lang === 'mr'
                  ? 'मराठी (Local)'
                  : lang === 'hi'
                    ? 'हिन्दी (Local)'
                    : lang === 'kn'
                      ? 'ಕನ್ನಡ (Local)'
                      : 'Marathi / Hindi / Kannada'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={printB2bLetter}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy(activeLetter)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copied ? 'Copied ✓' : 'Copy Letter'}</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(activeLetter)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-800"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send B2B Pitch on WhatsApp</span>
              </a>
            </div>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800">
            {activeLetter}
          </pre>
        </div>
      )}
    </section>
  );
}
