# PramaanSetu (प्रमाणसेतू • प्रमाणसेतु • ಪ್ರಮಾಣಸೇತು)

**An Always-On Vernacular Co-Founder Turning Informal Records into Verifiable Capital & Growth**  
*GHCI 27 Hackathon — Round 2 Prototype Submission (`Founder's Edge: GenAI for Equitable Entrepreneurship`)*

---

## Live Prototype & Judge Quick-Try

| Resource | Link |
| :--- | :--- |
| **Live Production Web App** | **[https://pramaansetu-rose.vercel.app/](https://pramaansetu-rose.vercel.app/)** |
| **API Health Check** | [https://pramaansetu-rose.vercel.app/api/health](https://pramaansetu-rose.vercel.app/api/health) |

### 30-Second Judge Walkthrough
1. Open **[https://pramaansetu-rose.vercel.app/](https://pramaansetu-rose.vercel.app/)** (works on desktop & mobile `360px+`).
2. Pick a language at the top right: **Marathi (`मराठी`)**, **Hindi (`हिंदी`)**, **Kannada (`ಕನ್ನಡ`)**, or **English (`EN`)**.
3. Click **1-Click Sample Mode** (or upload your own handwritten *khata* photo, UPI screenshots, WhatsApp chat, or 10-second voice note).
4. Review **Screen 2 (Reconciliation & Alias Resolution)** — toggle **Founder Mode** vs **Auditor Mode** to inspect cross-channel corroboration, zero-LLM math, and cropped photo proofs.
5. Open **Screen 3 (1-Page Trust Passport)** — switch **Bank / Mudra View ↔ B2B Buyer View** (profit margins masked!), click any KPI card for the **2D Bounding-Box Audit Drawer**, toggle **Bank English PDF**, and scan/open the **SHA-256 QR Verifier**.
6. Explore **Screen 4 (Vernacular Co-Founder & Report Vault)** — play the **Morning Audio Briefing**, ask grounded Q&A questions citing `TX_ID`s, slide the **What-If Loan Simulator**, send **1-tap WhatsApp udhaar nudges**, inspect the **Auto-Filled PM Mudra + Udyam NIC 2008 Paperwork**, and save/merge cycles in the **Report Vault**.

---

## The Problem

First-time, women, and small-town Indian micro-entrepreneurs (home tiffin kitchens, kirana stores, tailors, salons, repair shops) generate real daily cash flow across **handwritten *khata* diaries, UPI screenshots, and WhatsApp chats**. Because they lack formal invoices, GST filings, or balance sheets, they are routinely rejected for **PM Mudra / Udyogini loans** and **bulk B2B orders**.

**PramaanSetu** bridges that trust gap in under 2 minutes — without forcing founders to learn English accounting software.

---

## Core Implemented Capabilities

### 1. Multimodal Vernacular Intake & Privacy-by-Design
- **4 Languages:** Marathi (`मराठी`), Hindi (`हिंदी`), Kannada (`ಕನ್ನಡ`), and English (`EN`) across the UI, voice I/O, Co-Founder chat, and generated Trust Passport reports.
- **Multimodal Inputs:**
  - Handwritten *khata* diary photos (client-side JPEG compression to `≤1400px` for fast mobile uploads).
  - GPay / PhonePe / Paytm UPI payment screenshots with 12-digit UTR extraction.
  - Exported WhatsApp customer order & *udhaar* chats with **pre-LLM client-side regex PII redaction**.
  - 10-second vernacular voice notes via Web Speech API.
- **WhatsApp "Didi" Mode:** Conversational, low-literacy chat-style flow tailored for budget smartphones.
- **10+ Micro-Enterprise Categories + Custom `"Other"`:** Auto-maps to official **Udyam NIC 2008** activity codes (`56210`, `47110`, `14101`, `95210`, `96020`, `56102`, `47211`, `47711`, `85491`, `96098`).

### 2. Deterministic Neuro-Symbolic Reconciliation Engine (`shared/reconcileEngine.ts`)
- **Zero LLM Arithmetic:** Multimodal Gemini (`gemini-3.5-flash-lite`) handles perception, `box_2d` bounding-box localization, and canonical entity extraction; **pure deterministic TypeScript** calculates every rupee.
- **4-Rule Cross-Channel Deduplication:**
  - **Rule 1:** Exact 12-digit UPI UTR deduplication.
  - **Rule 2:** Handwritten *Khata* ↔ UPI corroboration (upgrades row to `TIER_1_CORROBORATED` without double-counting).
  - **Rule 2B:** Handwritten *Khata* ↔ WhatsApp order corroboration (upgrades to `TIER_2`).
  - **Rule 3 & 3B:** Single and bundled *udhaar* settlement matching.
- **7-Case Name Ambiguity & Family Proxy-Payer Resolver:** Resolves real-world Indian naming patterns — nicknames/relations (*"विमला की बहू" ↔ Priya Sharma*), family proxy UPI payers (*Babu Kaka ↔ son's UPI*), duplicate first-name guard, partial & bundled *udhaar*, supplier trade names, and masked phone fingerprints — backed by a persistent **Shop Alias Book** (`shop_aliases`).

### 3. 1-Page Printable Micro-Founder Trust Passport
- **Dual Privacy Views:** **Bank / Mudra Lender Mode** vs **B2B Institutional Buyer Mode** (automatically hides profit margins for vendor pricing privacy).
- **Selected-Language + 1-Tap Bank English PDF:** Clean A4 1-page print layout ready for bank managers or B2B procurement teams.
- **Click-to-Verify Bounding-Box Audit Drawer:** Clicking any KPI card reveals exact source proofs and cropped handwritten diary lines.
- **3-Tier Evidence Strength Pyramid & Daily Cash-Flow Chart:** Separates bank-verifiable Tier-1 UTRs, order-backed Tier-2 logs, and self-declared Tier-3 entries.
- **5-Check Deterministic Bank Forensic Audit (Score `/100`, Grade `A+` to `C`):** Validates UTR uniqueness, cross-channel corroboration, organic amount distribution, cost realism, and AI-unmodified edit transparency.
- **Tamper-Evident SHA-256 QR Verifier & CSV Export:** Read-only verifier view linked via QR code on the passport.

### 4. Always-On Vernacular Co-Founder, Paperwork Co-Pilot & Report Vault
- **Morning Audio Briefing:** Spoken daily summary in `mr-IN`, `hi-IN`, `kn-IN`, or `en-IN`.
- **Grounded Q&A Chat:** Answers business questions strictly from verified ledger rows while citing exact `TX_ID`s.
- **Unit-Economics & Growth Tools:** Margin Leak Alert, Interactive What-If Surplus & Safe EMI Simulator, and 1-tap Polite/Firm WhatsApp *udhaar* nudges.
- **Auto-Filled Paperwork Co-Pilot:** PM Mudra Shishu/Kishor & Udyogini scheme eligibility, pre-filled loan application data, Udyam NIC 2008 checklist, and B2B supply proposal letters.
- **Owner Report Vault + Multi-Cycle Merge:** Dual `localStorage` + **Supabase** cloud persistence (`business_sessions`) allowing owners to store historical cycles and merge them into a combined Monthly Trust Passport.
- **Field Pilot Feedback & Video Reviews:** Local shopkeepers can submit 10-second vernacular voice or direct video reviews (`≤40 MB` via signed URLs to Supabase `pilot-videos` bucket, bypassing serverless payload limits).

### 5. 5-Layer Public Quota & Reliability Guard (`server/src/quotaGuard.ts`)
- Multi-key round-robin team rotation (`GEMINI_API_KEYS`).
- Automatic `429` / `503` failover across fallback models.
- 30-minute SHA-256 extraction caching to avoid duplicate API calls.
- Per-IP hourly rate limiting (`RATE_LIMIT_EXTRACT_PER_HOUR`, `RATE_LIMIT_CHAT_PER_HOUR`).
- Optional session BYOK (Bring Your Own Key) override modal.

---

## Verified Testing & Real-World Validation

- **Deterministic Engine Unit Tests:** `npm run test:engine` → **17/17 passing** (`shared/reconcileEngine.test.ts`).
- **Real Budget Android Phone Test (Handwritten Pencil *Khata* + Real UPI + Voice):**
  - `10/10` faint pencil *khata* amounts extracted accurately under dark phone shadow.
  - `₹1,260` exact Khata ↔ UPI double-counting prevented (`TIER_1_CORROBORATED` upgrade).
  - `₹450` live nickname/alias *udhaar* auto-clearance verified.
- **Live Cloud Deployment:** Verified HTTP `200` on `/`, `/api/health`, `/api/pilot-feedback`, `/api/sessions`, `/api/aliases`, and signed-URL video upload (`pilot-videos`).

---

## Repository Structure

```text
pramaansetu/
├── api/
│   └── index.ts                  # Vercel serverless Express entry point
├── client/                       # React 18 + TypeScript + Tailwind v4 + Vite PWA
├── server/                       # Express API, Gemini client, QuotaGuard & Supabase REST helper
│   └── src/quotaGuard.ts         # 5-layer rate limit, cache & key-pool failover
├── shared/
│   ├── reconcileEngine.ts        # Zero-LLM deterministic reconciliation & forensic audit
│   └── reconcileEngine.test.ts   # 17 deterministic unit tests
├── supabase/
│   └── schema.sql                # Tables: business_sessions, shop_aliases, pilot_feedback
├── vercel.json                   # Vercel SPA + serverless routing config
├── render.yaml                   # Optional self-hosted Render blueprint
├── Dockerfile                    # Optional container deployment
└── .env.example                  # Required environment variable template (no secrets)
```

---

## Local Quick Start

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Configure environment variables (optional — Sample Mode works without keys):**  
   Copy `.env.example` to `.env` and fill in:
   ```env
   GEMINI_API_KEYS=key1,key2,key3
   GEMINI_API_KEY=
   GEMINI_MODEL=gemini-3.5-flash-lite
   RATE_LIMIT_EXTRACT_PER_HOUR=10
   RATE_LIMIT_CHAT_PER_HOUR=25
   PORT=4000

   # Optional: Free Supabase cloud DB + signed-URL video storage
   SUPABASE_URL=
   SUPABASE_SERVICE_ROLE_KEY=
   ```
3. **Run backend + frontend locally:**
   ```bash
   npm run dev
   ```
4. **Run deterministic neuro-symbolic engine tests:**
   ```bash
   npm run test:engine
   ```
5. **Production build:**
   ```bash
   npm run build
   ```

---

## Deployment Architecture

- **Primary Production Stack:** **Vercel** (static React PWA + serverless Express via `api/index.ts` configured in `vercel.json`) paired with **Supabase** (Postgres tables defined in `supabase/schema.sql` + `pilot-videos` private/signed-URL storage bucket).
- **Graceful Fallbacks:** When Supabase env vars are omitted, the backend transparently falls back to local/in-memory storage so local demos still run smoothly.
- **Self-Hosted Alternatives:** `render.yaml` and `Dockerfile` are also included in the repo for Render, Railway, or Docker hosting.
