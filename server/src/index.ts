import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import type {
  BusinessProfile,
  Language,
  PilotFeedbackEntry,
  ReconciledTransaction,
  SavedBusinessSnapshot,
  TrustPassportMetrics,
} from '../../shared/types.js';
import {
  answerCoFounderQuestionDeterministically,
  reconcileTransactions,
} from '../../shared/reconcileEngine.js';
import {
  SAMPLE_ARTIFACTS,
  SAMPLE_EXTRACTED_TRANSACTIONS,
  SAMPLE_PROFILE,
} from '../../shared/sampleDataset.js';
import {
  askVernacularCoFounder,
  extractEvidenceWithGemini,
  transcribeVoiceFeedback,
  type ExtractionInputArtifact,
} from './geminiService.js';
import { addPilotFeedback, listPilotFeedback } from './pilotStore.js';
import { deleteSession, listSessions, saveSession } from './sessionStore.js';
import { addAlias, deleteAlias, listAliases } from './aliasStore.js';
import { checkRateLimit, getCacheStats, getServerKeyCount } from './quotaGuard.js';
import { isSupabaseConfigured, sbCreateSignedVideoUploadUrl } from './supabaseClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../../.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
];
const envPath = envCandidates.find((p) => fs.existsSync(p));
dotenv.config(envPath ? { path: envPath } : undefined);

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 4000);
const EXTRACT_LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_EXTRACT_PER_HOUR || 10);
const CHAT_LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_CHAT_PER_HOUR || 25);

app.use(cors());
app.use(express.json({ limit: '25mb' }));

function readOverrideKey(req: express.Request): string | undefined {
  const val = req.header('x-gemini-api-key')?.trim();
  return val && val.length > 10 ? val : undefined;
}

app.get('/api/health', (_req, res) => {
  const keyCount = getServerKeyCount();
  res.json({
    ok: true,
    service: 'pramaansetu-api',
    gemini_configured: keyCount > 0,
    supabase_configured: isSupabaseConfigured(),
    server_key_count: keyCount,
    model: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
    cache: getCacheStats(),
    rate_limit_extract_per_hour: EXTRACT_LIMIT_PER_HOUR,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/sample', async (_req, res) => {
  const reconciled = reconcileTransactions(
    SAMPLE_EXTRACTED_TRANSACTIONS,
    SAMPLE_PROFILE,
    await listAliases()
  );
  res.json({
    profile: SAMPLE_PROFILE,
    artifacts: SAMPLE_ARTIFACTS,
    raw_transactions: SAMPLE_EXTRACTED_TRANSACTIONS,
    reconciled,
  });
});

app.post('/api/extract', async (req, res) => {
  try {
    const { artifacts, profile, useSample } = req.body as {
      artifacts?: ExtractionInputArtifact[];
      profile?: BusinessProfile;
      useSample?: boolean;
    };

    const safeProfile: BusinessProfile = profile ?? SAMPLE_PROFILE;

    if (useSample) {
      const reconciled = reconcileTransactions(
        SAMPLE_EXTRACTED_TRANSACTIONS,
        safeProfile,
        await listAliases()
      );
      res.json({
        mode: 'sample_dataset',
        model: 'sunita-tai-benchmark-v1',
        raw_transactions: SAMPLE_EXTRACTED_TRANSACTIONS,
        reconciled,
      });
      return;
    }

    if (!Array.isArray(artifacts) || artifacts.length === 0) {
      res.status(400).json({ error: 'At least one evidence artifact is required.' });
      return;
    }

    const overrideKey = readOverrideKey(req);
    if (!overrideKey) {
      const rate = checkRateLimit('extract', req.ip || 'unknown', EXTRACT_LIMIT_PER_HOUR);
      if (!rate.allowed) {
        res.status(429).json({
          error: `Public hourly limit reached (${EXTRACT_LIMIT_PER_HOUR} live extractions/hr per device). Use 1-Click Sample Mode, retry in ${rate.resetInMin} min, or click "API" in the top bar to use your own Gemini key.`,
          retryable: true,
        });
        return;
      }
    }

    const extraction = await extractEvidenceWithGemini(artifacts, safeProfile, overrideKey);
    const reconciled = reconcileTransactions(
      extraction.transactions,
      safeProfile,
      await listAliases()
    );

    res.json({
      mode: extraction.mode,
      model: extraction.model,
      notes: extraction.notes,
      raw_transactions: extraction.transactions,
      reconciled,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected extraction error';
    const isBusy = /503|temporarily busy|high demand|429|quota/i.test(message);
    res.status(isBusy ? 503 : 500).json({ error: message, retryable: isBusy });
  }
});

app.post('/api/cofounder/chat', async (req, res) => {
  try {
    const { question, base64Audio, mimeType, profile, metrics, transactions, language } = req.body as {
      question?: string;
      base64Audio?: string;
      mimeType?: string;
      profile?: BusinessProfile;
      metrics?: TrustPassportMetrics;
      transactions?: ReconciledTransaction[];
      language?: Language;
    };

    if (!metrics || !Array.isArray(transactions)) {
      res.status(400).json({ error: 'Verified metrics and transactions are required.' });
      return;
    }

    const overrideKey = readOverrideKey(req);
    if (!overrideKey) {
      const rate = checkRateLimit('chat', req.ip || 'unknown', CHAT_LIMIT_PER_HOUR);
      if (!rate.allowed) {
        const det = answerCoFounderQuestionDeterministically(
          question?.trim() || 'Business summary',
          profile ?? SAMPLE_PROFILE,
          metrics,
          transactions,
          language ?? 'mr'
        );
        res.json({
          transcript: question?.trim() || 'Business summary',
          answer: det.answer,
          cited_tx_ids: det.cited_tx_ids,
          mode: 'deterministic_grounded',
        });
        return;
      }
    }

    const result = await askVernacularCoFounder({
      question,
      base64Audio,
      mimeType,
      profile: profile ?? SAMPLE_PROFILE,
      metrics,
      transactions,
      lang: language ?? 'mr',
      overrideApiKey: overrideKey,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Co-Founder Q&A failed';
    res.status(500).json({ error: message });
  }
});

app.get('/api/sessions', async (_req, res) => {
  res.json({ sessions: await listSessions() });
});

app.post('/api/sessions', async (req, res) => {
  try {
    const body = req.body as Omit<SavedBusinessSnapshot, 'snapshot_id' | 'saved_at'>;
    if (!body?.profile || !body?.label) {
      res.status(400).json({ error: 'profile and label are required' });
      return;
    }
    const session = await saveSession(body);
    res.status(201).json({ session });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save session';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  const sessions = await deleteSession(req.params.id);
  res.json({ sessions });
});

app.post('/api/feedback/voice', async (req, res) => {
  try {
    const { base64Audio, mimeType, language } = req.body as {
      base64Audio?: string;
      mimeType?: string;
      language?: Language;
    };
    if (!base64Audio) {
      res.status(400).json({ error: 'base64Audio is required' });
      return;
    }
    const result = await transcribeVoiceFeedback(
      base64Audio,
      mimeType || 'audio/webm',
      language || 'mr',
      readOverrideKey(req)
    );
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Voice transcription failed';
    res.status(500).json({ error: message });
  }
});

app.get('/api/aliases', async (_req, res) => {
  res.json({ aliases: await listAliases() });
});

app.post('/api/aliases', async (req, res) => {
  try {
    const body = req.body as {
      khata_alias?: string;
      canonical_alias?: string;
      upi_name?: string;
      canonical_upi?: string;
      relation_type?: 'NICKNAME' | 'FAMILY_PROXY' | 'SUPPLIER_TRADE_NAME';
    };
    if (!body?.khata_alias || !body?.upi_name) {
      res.status(400).json({ error: 'khata_alias and upi_name are required' });
      return;
    }
    const alias = await addAlias({
      khata_alias: body.khata_alias,
      canonical_alias: body.canonical_alias || body.khata_alias,
      upi_name: body.upi_name,
      canonical_upi: body.canonical_upi || body.upi_name,
      relation_type: body.relation_type || 'NICKNAME',
    });
    res.status(201).json({ alias });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not save alias';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/aliases/:id', async (req, res) => {
  const aliases = await deleteAlias(req.params.id);
  res.json({ aliases });
});

app.post('/api/pilot-feedback/video-upload-url', async (req, res) => {
  if (!isSupabaseConfigured()) {
    res.json({
      cloud_enabled: false,
      reason: 'Add SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY to enable cloud video uploads.',
    });
    return;
  }
  const { fileName, contentType } = (req.body || {}) as {
    fileName?: string;
    contentType?: string;
  };
  const signed = await sbCreateSignedVideoUploadUrl(
    fileName || 'testimonial.mp4',
    contentType || 'video/mp4'
  );
  if (!signed) {
    res.status(502).json({
      cloud_enabled: false,
      reason: 'Could not prepare Supabase storage upload URL. Check bucket pilot-videos exists.',
    });
    return;
  }
  res.json({
    cloud_enabled: true,
    signedUrl: signed.signedUrl,
    publicUrl: signed.publicUrl,
    path: signed.path,
  });
});

app.get('/api/pilot-feedback', async (_req, res) => {
  res.json({ entries: await listPilotFeedback() });
});

app.post('/api/pilot-feedback', async (req, res) => {
  try {
    const body = req.body as Omit<PilotFeedbackEntry, 'id' | 'created_at'>;
    if (!body?.vendor_label || !body?.quote_original) {
      res.status(400).json({ error: 'vendor_label and quote_original are required' });
      return;
    }
    const saved = await addPilotFeedback({
      vendor_label: body.vendor_label,
      business_type: body.business_type || 'kirana',
      area: body.area || 'Local Field Pilot',
      rating: body.rating || 'easy',
      found_leak_or_udhaar: Boolean(body.found_leak_or_udhaar),
      would_share_with_bank_or_buyer: Boolean(body.would_share_with_bank_or_buyer),
      time_to_passport_sec: Number(body.time_to_passport_sec) || 110,
      quote_original: body.quote_original,
      quote_english: body.quote_english || body.quote_original,
      language: body.language || 'mr',
      fix_shipped: body.fix_shipped,
      video_url: body.video_url,
    });
    res.status(201).json({ entry: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not save pilot feedback';
    res.status(500).json({ error: message });
  }
});

// Serve compiled React SPA in production (supports tsx src/, compiled dist/server/src/, and cwd)
const clientDistCandidates = [
  path.resolve(__dirname, '../../client/dist'),
  path.resolve(__dirname, '../../../../client/dist'),
  path.resolve(process.cwd(), 'client/dist'),
  path.resolve(process.cwd(), '../client/dist'),
];
const clientDistDir = !process.env.VERCEL
  ? clientDistCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')))
  : undefined;
if (clientDistDir) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`PramaanSetu API listening on http://localhost:${PORT}`);
    const count = getServerKeyCount();
    console.log(
      `Gemini API: ${count > 0 ? `LIVE ENABLED (${count} key${count > 1 ? 's' : ''} in pool)` : 'OFFLINE/SAMPLE FALLBACK (set GEMINI_API_KEYS in .env to enable live)'}`
    );
    if (clientDistDir) {
      console.log(`Serving production SPA from ${clientDistDir}`);
    }
  });
}

export { app };
export default app;
