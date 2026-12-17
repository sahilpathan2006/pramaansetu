import { GoogleGenAI, Type } from '@google/genai';
import type {
  BusinessProfile,
  EvidenceArtifact,
  ExtractedTransaction,
  Language,
  ReconciledTransaction,
  TrustPassportMetrics,
} from '../../shared/types.js';
import {
  answerCoFounderQuestionDeterministically,
  maskCounterparty,
  scrubPiiText,
} from '../../shared/reconcileEngine.js';
import {
  computeBundleHash,
  getApiKeyPool,
  getCachedExtraction,
  setCachedExtraction,
} from './quotaGuard.js';

export interface ExtractionInputArtifact {
  source_id: string;
  source_type: EvidenceArtifact['source_type'];
  label: string;
  mime_type: string;
  /** Base64 content without data: prefix (for images / audio) */
  base64_data?: string;
  /** Scrubbed text content (for WhatsApp chats or voice transcript fallback) */
  text_content?: string;
}

export interface ExtractionResponse {
  mode: 'gemini_live' | 'gemini_live_cached' | 'offline_fallback';
  model: string;
  transactions: ExtractedTransaction[];
  notes?: string;
}

const EXTRACTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transactions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          source_id: { type: Type.STRING },
          source_type: {
            type: Type.STRING,
            enum: ['KHATA_IMAGE', 'UPI_SCREENSHOT', 'WHATSAPP_CHAT', 'VOICE_NOTE'],
          },
          date: { type: Type.STRING, description: 'YYYY-MM-DD format' },
          raw_counterparty: { type: Type.STRING },
          canonical_latin_name: {
            type: Type.STRING,
            description: 'Transliterated lowercase-friendly Latin name for cross-script matching',
          },
          raw_item_note: { type: Type.STRING },
          item_key: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unit_price_inr: { type: Type.NUMBER },
          amount_inr: { type: Type.NUMBER },
          category: {
            type: Type.STRING,
            enum: ['INFLOW_SETTLED', 'OPERATING_EXPENSE', 'PENDING_UDHAAR'],
          },
          payment_channel: {
            type: Type.STRING,
            enum: ['UPI', 'CASH', 'UDHAAR', 'UNKNOWN'],
          },
          upi_utr: { type: Type.STRING, nullable: true },
          confidence: { type: Type.NUMBER, description: '0.0 to 1.0 extraction certainty' },
          needs_review: { type: Type.BOOLEAN },
          review_reason: { type: Type.STRING, nullable: true },
          box_2d: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: 'Optional [ymin, xmin, ymax, xmax] normalized 0-1000 bounding box for image sources',
            nullable: true,
          },
          source_excerpt: { type: Type.STRING },
        },
        required: [
          'source_id',
          'source_type',
          'date',
          'raw_counterparty',
          'canonical_latin_name',
          'raw_item_note',
          'amount_inr',
          'category',
          'payment_channel',
          'confidence',
          'needs_review',
        ],
      },
    },
  },
  required: ['transactions'],
};

/**
 * Ensures inlineData passed to Gemini is always raw base64 without a `data:...;base64,`
 * prefix and a clean MIME type without `;codecs=...` parameters.
 */
function sanitizeInlineMedia(
  rawData: string,
  rawMimeType: string
): { mimeType: string; data: string } {
  let mimeType = (rawMimeType || 'application/octet-stream').split(';')[0].trim();
  let data = rawData.trim();

  if (data.startsWith('data:')) {
    const headerMatch = data.match(/^data:([^;,]+)/i);
    if (headerMatch?.[1]) {
      mimeType = headerMatch[1].trim();
    }
    const commaIdx = data.indexOf(',');
    if (commaIdx !== -1) {
      data = data.slice(commaIdx + 1).trim();
    }
  }

  return { mimeType: mimeType || 'application/octet-stream', data };
}

function resolveModelCandidates(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const list = [
    configured && configured !== 'gemini-2.5-flash' ? configured : 'gemini-3.5-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
  ];
  return Array.from(new Set(list.filter(Boolean)));
}

function isQuotaOrAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('403') ||
    /RESOURCE_EXHAUSTED|quota|API_KEY_INVALID|rate limit/i.test(msg)
  );
}

function isModelRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('404') ||
    msg.includes('503') ||
    /no longer available|not found|is not supported|UNAVAILABLE|high demand|overloaded/i.test(msg)
  );
}

function isTransientOverloadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    /UNAVAILABLE|high demand|overloaded|RESOURCE_EXHAUSTED/i.test(msg)
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Multi-Key + Multi-Model Resilient Runner:
 * - Rotates across all configured team API keys (and optional BYOK override) on 429/403 quota/key errors.
 * - Retries transient 503 traffic spikes once after 1.2s, then fails over across Gemini Flash models.
 */
async function generateWithModelFallback(
  apiKeys: string[],
  buildRequest: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0]
): Promise<{ response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>; model: string }> {
  const candidates = resolveModelCandidates();
  let lastErr: unknown;

  for (const apiKey of apiKeys) {
    const ai = new GoogleGenAI({ apiKey });
    for (const model of candidates) {
      const attempts = 2;
      for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
          const response = await ai.models.generateContent(buildRequest(model));
          return { response, model };
        } catch (err) {
          lastErr = err;
          if (isQuotaOrAuthError(err)) {
            break;
          }
          if (!isModelRetryableError(err)) {
            throw err;
          }
          if (isTransientOverloadError(err) && attempt < attempts) {
            await sleep(1200);
            continue;
          }
          break;
        }
      }
      if (isQuotaOrAuthError(lastErr)) {
        break;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('All configured Gemini keys/models failed');
}

/**
 * Multimodal extraction via Gemini Flash (images, audio clips, and scrubbed text).
 * Strict engineering boundary: Gemini NEVER computes totals or sums — only per-item perception.
 */
export async function extractEvidenceWithGemini(
  artifacts: ExtractionInputArtifact[],
  profile: BusinessProfile,
  overrideApiKey?: string
): Promise<ExtractionResponse> {
  const apiKeys = getApiKeyPool(overrideApiKey);

  if (apiKeys.length === 0) {
    return {
      mode: 'offline_fallback',
      model: 'deterministic-text-fallback',
      transactions: parseArtifactsLocallyFallback(artifacts),
      notes:
        'GEMINI_API_KEY / GEMINI_API_KEYS is not configured in .env. Running local fallback parser (use 1-Click Sample Mode or add a Gemini key).',
    };
  }

  const bundleHash = computeBundleHash(artifacts, profile);
  const cached = getCachedExtraction(bundleHash);
  if (cached) {
    return {
      mode: 'gemini_live_cached',
      model: cached.model,
      transactions: cached.transactions,
      notes: 'Served from SHA-256 extraction cache (0 Gemini API quota consumed).',
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const systemPrompt = `You are PramaanSetu's multimodal perception engine for Indian micro-businesses (${profile.category}, "${profile.shop_name}", ${profile.city_area}).
STRICT RULES:
1. Extract every valid business transaction from the tagged artifacts (handwritten Marathi/Hindi/Kannada/English khata photos, UPI screenshots, WhatsApp order chats, and spoken Marathi/Hindi/Kannada voice recordings).
2. Ignore crossed-out / struck-through entries on handwritten pages.
3. NEVER calculate summary totals, monthly projections, or net profits. Extract ONLY individual atomic transactions.
4. For EVERY entry, provide BOTH raw_counterparty (as written/spoken) AND canonical_latin_name (English/Latin transliteration, e.g., "राहुल पाटील" -> "Rahul Patil" or "ರಮೇಶ್" -> "Ramesh") so our deterministic engine can reconcile regional scripts with Latin UPI screenshots.
5. For UPI screenshots, extract the exact UPI Transaction ID / UTR (if visible) into upi_utr and set payment_channel = "UPI". Note: GPay quick-confirmation screens often omit the UTR (use upi_utr: null), while still extracting exact date, amount, counterparty, and box_2d, and masking any visible phone numbers or UPI handles in raw/counterparty fields.
6. UPI DIRECTION DISAMBIGUATION (CRITICAL):
   - If a UPI screenshot says "Received from" or "Credited to", classify as category = "INFLOW_SETTLED".
   - If a UPI screenshot says "Paid to <Receiver>" or "Debited from", compare <Receiver> against the business ("${profile.shop_name}", "${profile.founder_name}"). Only classify as "INFLOW_SETTLED" if <Receiver> matches this business/founder (customer-forwarded confirmation). Otherwise (founder paying a supplier/vendor), classify as category = "OPERATING_EXPENSE".
7. For image inputs (KHATA_IMAGE, UPI_SCREENSHOT), provide box_2d as [ymin, xmin, ymax, xmax] normalized 0-1000 around the exact line or receipt amount+UTR/receiver block.
8. If handwriting is smudged, ambiguous, or confidence < 0.80, set needs_review = true and explain briefly in review_reason.
9. If a date is missing on a voice note or diary line, default to ${today}.
10. Distinguish PENDING_UDHAAR ("बाकी", "उधार", "ಬಾಕಿ", "ಸಾಲ", "will pay later") from INFLOW_SETTLED ("जमा", "ಜಮಾ", "received", "paid to me") and OPERATING_EXPENSE ("खर्च", "बिल", "ಖರ್ಚು", "ಬಿಲ್", "paid to supplier", "gas/veggies/stock").
11. NO CROSS-ARTIFACT DEDUPLICATION (CRITICAL): NEVER merge or deduplicate transactions across different artifacts yourself. Emit EVERY transaction visible inside EACH artifact separately with that exact artifact's source_id and source_type (for example, emit a Khata line under SRC_KHATA_01 / KHATA_IMAGE AND emit the matching UPI screenshot separately under SRC_UPI_01 / UPI_SCREENSHOT). Do NOT copy a UTR from a UPI screenshot onto a Khata row. Our downstream deterministic engine performs cross-channel corroboration and links both images.
12. REGIONAL NUMERALS (DEVANAGARI & KANNADA): Pay close attention to handwritten Devanagari numerals (१ vs ९, ७ vs ९, ४ vs ८) and Kannada numerals (೧, ೨, ೩, ೪, ೫, ೬, ೭, ೮, ೯, ೦). Whenever quantity and unit price are written (e.g. "३० डबे × ₹७०"), always populate quantity and unit_price_inr and verify quantity * unit_price_inr equals amount_inr; if any digit is ambiguous, set needs_review = true.`;

  const contents: Array<Record<string, unknown>> = [{ text: systemPrompt }];

  for (const artifact of artifacts) {
    contents.push({
      text: `--- ARTIFACT START | source_id: ${artifact.source_id} | source_type: ${artifact.source_type} | label: ${artifact.label} ---`,
    });
    if (artifact.base64_data && artifact.mime_type) {
      const clean = sanitizeInlineMedia(artifact.base64_data, artifact.mime_type);
      contents.push({
        inlineData: {
          mimeType: clean.mimeType,
          data: clean.data,
        },
      });
    }
    if (artifact.text_content) {
      const { masked } = scrubPiiText(artifact.text_content);
      contents.push({ text: masked });
    }
    contents.push({ text: `--- ARTIFACT END | source_id: ${artifact.source_id} ---` });
  }

  try {
    const { response, model: usedModel } = await generateWithModelFallback(apiKeys, (model) => ({
      model,
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_RESPONSE_SCHEMA,
        temperature: 0.1,
      },
    }));

    const rawText = response.text ?? '{"transactions": []}';
    const parsed = JSON.parse(rawText) as { transactions?: Array<Partial<ExtractedTransaction>> };
    const list = Array.isArray(parsed.transactions) ? parsed.transactions : [];

    const normalized: ExtractedTransaction[] = list.map((item, idx) => ({
      tx_id: `TX_${String(idx + 1).padStart(3, '0')}`,
      source_id: item.source_id || artifacts[0]?.source_id || 'SRC_UNKNOWN',
      source_type: item.source_type || artifacts[0]?.source_type || 'KHATA_IMAGE',
      date: item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : today,
      raw_counterparty: item.raw_counterparty || 'Customer',
      canonical_latin_name: item.canonical_latin_name || item.raw_counterparty || 'Customer',
      counterparty_masked: maskCounterparty(item.raw_counterparty || item.canonical_latin_name || 'Customer'),
      raw_item_note: item.raw_item_note || 'Business entry',
      item_key: item.item_key || undefined,
      quantity: typeof item.quantity === 'number' && item.quantity > 0 ? item.quantity : undefined,
      unit_price_inr:
        typeof item.unit_price_inr === 'number' && item.unit_price_inr > 0
          ? item.unit_price_inr
          : undefined,
      amount_inr: Math.max(0, Math.round(Number(item.amount_inr) || 0)),
      category: item.category || 'INFLOW_SETTLED',
      payment_channel: item.payment_channel || 'UNKNOWN',
      upi_utr: item.upi_utr || null,
      confidence:
        typeof item.confidence === 'number'
          ? Math.max(0, Math.min(1, item.confidence))
          : 0.85,
      needs_review: Boolean(item.needs_review || (typeof item.confidence === 'number' && item.confidence < 0.8)),
      review_reason: item.review_reason || null,
      box_2d:
        Array.isArray(item.box_2d) && item.box_2d.length === 4
          ? (item.box_2d.map((n) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0)))) as [
              number,
              number,
              number,
              number,
            ])
          : null,
      source_excerpt: item.source_excerpt || item.raw_item_note || null,
    }));

    setCachedExtraction(bundleHash, usedModel, normalized);

    return {
      mode: 'gemini_live',
      model: usedModel,
      transactions: normalized,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Gemini call failed';
    if (isQuotaOrAuthError(err)) {
      throw new Error(
        'Gemini API quota temporarily reached across server keys. Try 1-Click Sample Mode, wait a few minutes, or click the "API" button in the top bar to use your own backup Gemini key.'
      );
    }
    if (isTransientOverloadError(err)) {
      throw new Error(
        'Gemini AI is temporarily busy (503 high demand) across backup models. Your uploaded photos and voice note are safe — please click Retry Live AI in a few seconds.'
      );
    }
    const shortMsg = rawMsg.length > 220 ? `${rawMsg.slice(0, 220)}...` : rawMsg;
    throw new Error(`Live Gemini extraction failed: ${shortMsg}`);
  }
}

/**
 * Transcribes & translates a 10-second Marathi/Hindi shopkeeper voice review into English + native script.
 */
export async function transcribeVoiceFeedback(
  base64Audio: string,
  mimeType: string,
  lang: Language,
  overrideApiKey?: string
): Promise<{ original: string; english: string; mode: 'gemini_live' | 'offline_fallback' }> {
  const apiKeys = getApiKeyPool(overrideApiKey);

  if (apiKeys.length === 0) {
    return {
      mode: 'offline_fallback',
      original:
        lang === 'hi'
          ? 'वॉइस फीडबैक रिकॉर्ड हो गया (लाइव ट्रांसक्रिप्शन के लिए GEMINI_API_KEY जोड़ें)।'
          : 'व्हॉइस फीडबॅक रेकॉर्ड झाला (लाइव्ह ट्रान्सक्रिप्शनसाठी GEMINI_API_KEY जोडा).',
      english:
        'Shopkeeper voice feedback recorded (connect GEMINI_API_KEY for automatic Marathi/Hindi speech-to-text translation).',
    };
  }

  try {
    const cleanAudio = sanitizeInlineMedia(base64Audio, mimeType || 'audio/webm');
    const { response } = await generateWithModelFallback(apiKeys, (model) => ({
      model,
      contents: [
        {
          text: `Listen to this Indian micro-entrepreneur's short feedback audio in Marathi, Hindi, Kannada, or English. Return JSON with "original" (verbatim transcript in the spoken language) and "english" (concise accurate English translation).`,
        },
        {
          inlineData: {
            mimeType: cleanAudio.mimeType,
            data: cleanAudio.data,
          },
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            original: { type: Type.STRING },
            english: { type: Type.STRING },
          },
          required: ['original', 'english'],
        },
      },
    }));

    const parsed = JSON.parse(response.text || '{}') as { original?: string; english?: string };
    return {
      mode: 'gemini_live',
      original: parsed.original || 'Voice feedback captured',
      english: parsed.english || parsed.original || 'Voice feedback captured',
    };
  } catch {
    return {
      mode: 'offline_fallback',
      original: 'Voice feedback captured (audio saved)',
      english: 'Voice feedback captured (audio saved)',
    };
  }
}

/**
 * Interactive Vernacular Co-Founder Q&A (Voice or Text).
 * Grounded strictly on deterministic metrics + active ledger rows (zero invented numbers).
 */
export async function askVernacularCoFounder(params: {
  question?: string;
  base64Audio?: string;
  mimeType?: string;
  profile: BusinessProfile;
  metrics: TrustPassportMetrics;
  transactions: ReconciledTransaction[];
  lang: Language;
  overrideApiKey?: string;
}): Promise<{
  transcript: string;
  answer: string;
  cited_tx_ids: string[];
  mode: 'gemini_live' | 'deterministic_grounded';
}> {
  const { question, base64Audio, mimeType, profile, metrics, transactions, lang, overrideApiKey } = params;
  const fallbackQuestion = question?.trim() || 'Give me a summary of my verified books';
  const detFallback = answerCoFounderQuestionDeterministically(
    fallbackQuestion,
    profile,
    metrics,
    transactions,
    lang
  );

  const apiKeys = getApiKeyPool(overrideApiKey);

  if (apiKeys.length === 0) {
    return {
      transcript: base64Audio && !question ? '[Voice Question — Offline Deterministic Mode]' : fallbackQuestion,
      answer: detFallback.answer,
      cited_tx_ids: detFallback.cited_tx_ids,
      mode: 'deterministic_grounded',
    };
  }

  try {
    const activeRows = transactions
      .filter((t) => t.reconciliation_status === 'ACTIVE')
      .map((t) => ({
        tx_id: t.tx_id,
        date: t.date,
        party: t.counterparty_masked,
        note: t.raw_item_note,
        amount_inr: t.amount_inr,
        category: t.category,
        tier: t.proof_tier,
        utr: t.upi_utr,
      }));

    const verifiedContext = {
      shop: profile.shop_name,
      founder: profile.founder_name,
      woman_owned: profile.is_woman_owned,
      observed_days: metrics.active_operating_days,
      verified_inflow_inr: metrics.verified_inflow_inr,
      operating_expenses_inr: metrics.operating_expenses_inr,
      net_surplus_inr: metrics.net_surplus_inr,
      profit_margin_pct: metrics.profit_margin_pct,
      pending_udhaar_inr: metrics.pending_udhaar_inr,
      projected_monthly_surplus_inr: metrics.projected_monthly_surplus_inr,
      safe_monthly_emi_inr: metrics.safe_monthly_emi_inr,
      forensic_score: metrics.forensic_report.score,
      margin_leak: metrics.margin_leak,
      schemes: metrics.schemes.map((s) => ({
        name: s.name,
        eligible: s.eligible,
        max_amount_inr: s.max_amount_inr,
      })),
      active_ledger: activeRows,
    };

    const targetLangLabel =
      lang === 'mr'
        ? 'simple spoken Marathi'
        : lang === 'hi'
          ? 'simple spoken Hindi'
          : lang === 'kn'
            ? 'simple spoken Kannada'
            : 'plain concise English';

    const contents: Array<Record<string, unknown>> = [
      {
        text: `You are PramaanSetu, an empathetic, practical vernacular co-founder for "${profile.shop_name}".
STRICT ANTI-HALLUCINATION RULES:
1. Answer ONLY using the verified deterministic numbers and active_ledger provided below. NEVER invent, guess, or recompute numbers.
2. Reply in ${targetLangLabel} in 2-4 practical sentences that a micro-entrepreneur can act on tomorrow.
3. Cite exact tx_id strings from active_ledger in cited_tx_ids.
VERIFIED DATA:
${JSON.stringify(verifiedContext)}`,
      },
    ];

    if (base64Audio) {
      const cleanAudio = sanitizeInlineMedia(base64Audio, mimeType || 'audio/webm');
      contents.push({
        inlineData: {
          mimeType: cleanAudio.mimeType,
          data: cleanAudio.data,
        },
      });
      contents.push({
        text: 'First transcribe the user voice question into "transcript", then answer it in "answer".',
      });
    } else {
      contents.push({
        text: `User question: "${fallbackQuestion}". Set "transcript" to this exact question and provide "answer".`,
      });
    }

    const { response } = await generateWithModelFallback(apiKeys, (model) => ({
      model,
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcript: { type: Type.STRING },
            answer: { type: Type.STRING },
            cited_tx_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['transcript', 'answer', 'cited_tx_ids'],
        },
        temperature: 0.2,
      },
    }));

    const parsed = JSON.parse(response.text || '{}') as {
      transcript?: string;
      answer?: string;
      cited_tx_ids?: string[];
    };

    const validTxIds = new Set(activeRows.map((r) => r.tx_id));
    const filteredCites = (parsed.cited_tx_ids || []).filter((id) => validTxIds.has(id));

    return {
      transcript: parsed.transcript || fallbackQuestion,
      answer: parsed.answer || detFallback.answer,
      cited_tx_ids: filteredCites.length > 0 ? filteredCites : detFallback.cited_tx_ids,
      mode: 'gemini_live',
    };
  } catch {
    return {
      transcript: fallbackQuestion,
      answer: detFallback.answer,
      cited_tx_ids: detFallback.cited_tx_ids,
      mode: 'deterministic_grounded',
    };
  }
}

/**
 * Simple deterministic regex fallback parser for pasted WhatsApp/voice text when running without a Gemini key.
 */
function parseArtifactsLocallyFallback(artifacts: ExtractionInputArtifact[]): ExtractedTransaction[] {
  const today = new Date().toISOString().slice(0, 10);
  const results: ExtractedTransaction[] = [];
  let counter = 1;

  for (const artifact of artifacts) {
    if (artifact.text_content) {
      const { masked } = scrubPiiText(artifact.text_content);
      const lines = masked.split(/\r?\n/).filter((l) => l.trim().length > 0);
      for (const line of lines) {
        const amtMatch = line.match(/(?:₹|rs\.?|inr)\s*([\d,]+)|([\d,]+)\s*(?:रुपये|रु\.?|rupees)/i);
        if (!amtMatch) continue;
        const amount = Number((amtMatch[1] || amtMatch[2] || '0').replace(/,/g, ''));
        if (!amount || amount <= 0) continue;

        const lower = line.toLowerCase();
        const isUdhaar = /udhaar|उधार|बाकी|pending|later|saturday|tomorrow/i.test(lower);
        const isExpense = /खर्च|expense|gas|veggie|bill|किराणा|भाजी|तेल/i.test(lower);
        const isUpi = /gpay|phonepe|paytm|upi/i.test(lower);

        // Try to extract WhatsApp sender name: [date] Sender Name: message
        const senderMatch = line.match(/\]\s*([^:(]+?)(?:\s*\([^)]*\))?\s*:/);
        const rawName = senderMatch?.[1]?.trim() || (isExpense ? 'Daily Expense' : 'Customer');

        results.push({
          tx_id: `TX_${String(counter++).padStart(3, '0')}`,
          source_id: artifact.source_id,
          source_type: artifact.source_type,
          date: today,
          raw_counterparty: rawName,
          canonical_latin_name: rawName,
          counterparty_masked: maskCounterparty(rawName),
          raw_item_note: line.slice(0, 90),
          amount_inr: amount,
          category: isUdhaar
            ? 'PENDING_UDHAAR'
            : isExpense
              ? 'OPERATING_EXPENSE'
              : 'INFLOW_SETTLED',
          payment_channel: isUdhaar ? 'UDHAAR' : isUpi ? 'UPI' : 'CASH',
          upi_utr: null,
          confidence: 0.78,
          needs_review: true,
          review_reason: 'Parsed with offline fallback — connect Gemini API for full multimodal extraction',
          box_2d: null,
          source_excerpt: line.slice(0, 140),
        });
      }
    } else if (artifact.base64_data) {
      results.push({
        tx_id: `TX_${String(counter++).padStart(3, '0')}`,
        source_id: artifact.source_id,
        source_type: artifact.source_type,
        date: today,
        raw_counterparty: artifact.label,
        canonical_latin_name: artifact.label,
        counterparty_masked: artifact.label,
        raw_item_note: 'Uploaded media (no GEMINI_API_KEY configured — enter amount manually)',
        amount_inr: 0,
        category: 'INFLOW_SETTLED',
        payment_channel: artifact.source_type === 'UPI_SCREENSHOT' ? 'UPI' : 'CASH',
        upi_utr: null,
        confidence: 0.5,
        needs_review: true,
        review_reason: 'No GEMINI_API_KEY configured in .env — enter amount manually or add API key',
        box_2d: null,
        source_excerpt: artifact.label,
      });
    }
  }

  return results;
}
