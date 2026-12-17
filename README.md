# PramaanSetu — Vernacular Multimodal Co-Founder (GHCI 27 Round 2 Prototype)

**PramaanSetu** turns informal Indian micro-business records (handwritten Marathi/Hindi *khata* diaries, UPI screenshots, WhatsApp order chats, and 10-second vernacular voice summaries) into a **3-Tier Verifiable Micro-Founder Trust Passport** and actionable next-day guidance—with **zero LLM math hallucination**.

## Architecture Highlights
- **Hybrid Neuro-Symbolic Engine (`shared/reconcileEngine.ts`)**: Gemini Flash handles multimodal perception, `box_2d` bounding-box localization, and Devanagari-to-Latin canonical entity extraction. Pure deterministic TypeScript executes cross-channel corroboration, udhaar settlement matching, line-item math guardrails, PII redaction, Bank Forensic Integrity scoring, Mudra/Udyogini eligibility, and tamper-evident SHA-256 hashing.
- **5-Layer Public Quota Guard (`server/src/quotaGuard.ts`)**: Multi-key round-robin team rotation (`GEMINI_API_KEYS`), SHA-256 extraction caching, per-IP hourly rate limiting, 503/429 multi-model failover, and optional session BYOK override.
- **3-Tier Proof Strength (Corroboration, Not Blind Deletion)**: Matching a handwritten khata line or expense against a GPay/PhonePe screenshot *upgrades* the entry to `TIER_1_CORROBORATED` while preserving the UPI UTR number and linking both visual proofs.
- **Dual-Mode UX + WhatsApp Didi Mode + PWA**: **Founder Mode** (card triage with cropped photo zoom), **Auditor Mode** (full ledger + 1-tap discard + CSV export), plus installable **WhatsApp Mode**.
- **Read-Only Bank / B2B Verifier Mode & Paperwork Co-Pilot**: Scannable QR code on the 1-page Trust Passport opens a read-only verifier view; Screen 4 generates printable PM Mudra pre-fill forms, Udyam NIC mapping, and B2B proposal letters.

## Local Quick Start

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Optional — Enable Live Gemini API & Team Quota Rotation:**
   Copy `.env.example` to `.env` and add one or more team keys:
   ```env
   GEMINI_API_KEYS=key1,key2,key3
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
   *(Works out of the box without any key in 1-Click Sample Mode.)*
3. **Run both backend proxy (port 4000) and React frontend (port 5173):**
   ```bash
   npm run dev
   ```
4. **Run deterministic neuro-symbolic engine unit tests:**
   ```bash
   npm run test:engine
   ```

## 1-Click Public Deployment (Makes QR Code & Mobile PWA Work Everywhere)

### Option A: Render (Recommended Free Blueprint)
1. Push this repository to GitHub (make sure `.env` is ignored and NOT committed).
2. Go to [render.com](https://render.com) → **New + → Blueprint** → connect your GitHub repo (`render.yaml` is already included!).
3. Add `GEMINI_API_KEYS` (comma-separated keys from your team members) in Render's Environment Variables and deploy.
4. Open your live `https://pramaansetu.onrender.com` URL on any phone to install the Android PWA or scan Trust Passport QR codes!

### Option B: Railway / Docker
1. Connect your GitHub repo on [railway.app](https://railway.app) (uses `Dockerfile` automatically) or run:
   ```bash
   docker build -t pramaansetu .
   docker run -p 4000:4000 -e GEMINI_API_KEYS="key1,key2" pramaansetu
   ```
