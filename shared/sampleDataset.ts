import type {
  BusinessProfile,
  EvidenceArtifact,
  ExtractedTransaction,
  PilotFeedbackEntry,
  ShopAliasEntry,
} from './types.ts';

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Realistic Marathi ruled-diary khata page SVG (600x800).
 * Every line's Y/X coordinates intentionally match the `box_2d` [ymin, xmin, ymax, xmax]
 * coordinates in SAMPLE_EXTRACTED_TRANSACTIONS so bounding-box zoom & highlight are pixel-exact!
 */
export const KHATA_PAGE_1_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800">
  <rect width="600" height="800" fill="#FDF8EC"/>
  <rect x="0" y="0" width="600" height="72" fill="#F5ECD7"/>
  <line x1="72" y1="0" x2="72" y2="800" stroke="#E07A5F" stroke-width="2" opacity="0.65"/>
  <line x1="0" y1="72" x2="600" y2="72" stroke="#E07A5F" stroke-width="2"/>
  <g stroke="#B8D4E3" stroke-width="1.2">
    <line x1="0" y1="140" x2="600" y2="140"/>
    <line x1="0" y1="210" x2="600" y2="210"/>
    <line x1="0" y1="280" x2="600" y2="280"/>
    <line x1="0" y1="350" x2="600" y2="350"/>
    <line x1="0" y1="420" x2="600" y2="420"/>
    <line x1="0" y1="490" x2="600" y2="490"/>
    <line x1="0" y1="560" x2="600" y2="560"/>
    <line x1="0" y1="630" x2="600" y2="630"/>
    <line x1="0" y1="700" x2="600" y2="700"/>
  </g>
  <text x="90" y="46" font-family="Georgia, serif" font-size="24" font-weight="bold" fill="#1E293B">सुनिता ताई घरगुती डबा — रोजची वही (डिसें. २०२६)</text>
  <text x="16" y="124" font-family="monospace" font-size="16" fill="#475569">10/12</text>
  <text x="88" y="124" font-family="sans-serif" font-size="22" fill="#1E3A8A">१) राहुल पाटील — मासिक डबा जमा (GPay)  ₹१,२००</text>
  <text x="16" y="194" font-family="monospace" font-size="16" fill="#475569">11/12</text>
  <text x="88" y="194" font-family="sans-serif" font-size="22" fill="#1E3A8A">२) ऑफिस व्हेज थाळी (३० डबे × ₹७०) रोख   ₹२,१००</text>
  <text x="16" y="264" font-family="monospace" font-size="16" fill="#475569">11/12</text>
  <text x="88" y="264" font-family="sans-serif" font-size="21" fill="#991B1B" text-decoration="line-through" opacity="0.65">३) जुनी नोंद (चुकीची) ₹४००</text>
  <text x="16" y="334" font-family="monospace" font-size="16" fill="#475569">12/12</text>
  <text x="88" y="334" font-family="sans-serif" font-size="22" fill="#1E3A8A">४) भाजीपाला + २ गॅस सिलिंडर खर्च           ₹३,४५०</text>
  <text x="16" y="404" font-family="monospace" font-size="16" fill="#475569">13/12</text>
  <text x="88" y="404" font-family="sans-serif" font-size="22" fill="#1E3A8A">५) मिनाताई कुलकर्णी — डबे उधार बाकी      </text>
  <text x="485" y="404" font-family="cursive, serif" font-size="26" font-weight="bold" fill="#334155" opacity="0.58" transform="rotate(-3 495 400)">₹७५०?</text>
  <text x="16" y="474" font-family="monospace" font-size="16" fill="#475569">14/12</text>
  <text x="88" y="474" font-family="sans-serif" font-size="22" fill="#1E3A8A">६) हॉस्टेल टिफिन (३५ डबे × ₹७०) जमा      ₹२,४५०</text>
  <text x="16" y="544" font-family="monospace" font-size="16" fill="#475569">15/12</text>
  <text x="88" y="544" font-family="sans-serif" font-size="22" fill="#1E3A8A">७) धान्य, तेल व मसाला किराणा बिल         ₹४,२५०</text>
  <text x="16" y="614" font-family="monospace" font-size="16" fill="#475569">16/12</text>
  <text x="88" y="614" font-family="sans-serif" font-size="22" fill="#1E3A8A">८) प्रिया शर्मा — स्पेशल पोळीभाजी (२०×₹७०) ₹१,४००</text>
</svg>
`);

/**
 * Realistic GPay UPI Payment Screenshot SVG (420x740)
 */
export const UPI_RECEIPT_1_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 740" width="420" height="740">
  <rect width="420" height="740" rx="28" fill="#FFFFFF"/>
  <rect width="420" height="84" rx="28" fill="#0F766E"/>
  <text x="32" y="50" font-family="sans-serif" font-size="20" font-weight="bold" fill="#FFFFFF">GPay · Payment Received</text>
  <circle cx="210" cy="170" r="42" fill="#DCFCE7"/>
  <text x="193" y="185" font-family="sans-serif" font-size="40" font-weight="bold" fill="#15803D">✓</text>
  <text x="210" y="255" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="bold" fill="#0F172A">₹1,200.00</text>
  <text x="210" y="295" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#334155">From Rahul D Patil (98XXXXXX42)</text>
  <text x="210" y="325" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#64748B">10 Dec 2026 · 8:42 PM</text>
  <rect x="28" y="370" width="364" height="220" rx="16" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="48" y="410" font-family="sans-serif" font-size="14" fill="#64748B">UPI Transaction ID (UTR)</text>
  <text x="48" y="438" font-family="monospace" font-size="19" font-weight="bold" fill="#0F172A">UTR 434519882410</text>
  <text x="48" y="485" font-family="sans-serif" font-size="14" fill="#64748B">Paid To</text>
  <text x="48" y="512" font-family="sans-serif" font-size="17" font-weight="600" fill="#0F172A">Sunita Tai Home Tiffin (su***@okicici)</text>
  <text x="48" y="555" font-family="sans-serif" font-size="14" fill="#64748B">Note: Monthly Tiffin Balance</text>
</svg>
`);

/**
 * Second PhonePe UPI Receipt SVG (420x740) — settles Snehal's WhatsApp udhaar + fresh order
 */
export const UPI_RECEIPT_2_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 740" width="420" height="740">
  <rect width="420" height="740" rx="28" fill="#FFFFFF"/>
  <rect width="420" height="84" rx="28" fill="#4C1D95"/>
  <text x="32" y="50" font-family="sans-serif" font-size="20" font-weight="bold" fill="#FFFFFF">PhonePe · Credited to Bank</text>
  <circle cx="210" cy="170" r="42" fill="#EDE9FE"/>
  <text x="193" y="185" font-family="sans-serif" font-size="40" font-weight="bold" fill="#6D28D9">✓</text>
  <text x="210" y="255" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="bold" fill="#0F172A">₹1,650.00</text>
  <text x="210" y="295" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#334155">From Snehal Deshmukh (97XXXXXX19)</text>
  <text x="210" y="325" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#64748B">14 Dec 2026 · 7:15 PM</text>
  <rect x="28" y="370" width="364" height="220" rx="16" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="48" y="410" font-family="sans-serif" font-size="14" fill="#64748B">UTR Reference</text>
  <text x="48" y="438" font-family="monospace" font-size="19" font-weight="bold" fill="#0F172A">UTR 434977210955</text>
  <text x="48" y="485" font-family="sans-serif" font-size="14" fill="#64748B">Bank Account</text>
  <text x="48" y="512" font-family="sans-serif" font-size="17" font-weight="600" fill="#0F172A">State Bank of India ••••4821</text>
  <text x="48" y="555" font-family="sans-serif" font-size="14" fill="#64748B">Note: Tiffin dues cleared</text>
</svg>
`);

export const UPI_RECEIPT_3_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 740" width="420" height="740">
  <rect width="420" height="740" rx="28" fill="#FFFFFF"/>
  <rect width="420" height="84" rx="28" fill="#0369A1"/>
  <text x="32" y="50" font-family="sans-serif" font-size="20" font-weight="bold" fill="#FFFFFF">Paytm · Money Received</text>
  <circle cx="210" cy="170" r="42" fill="#E0F2FE"/>
  <text x="193" y="185" font-family="sans-serif" font-size="40" font-weight="bold" fill="#0284C7">✓</text>
  <text x="210" y="255" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="bold" fill="#0F172A">₹2,400.00</text>
  <text x="210" y="295" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#334155">From Rahul D Patil (98XXXXXX42)</text>
  <text x="210" y="325" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#64748B">16 Dec 2026 · 1:18 PM</text>
  <rect x="28" y="370" width="364" height="220" rx="16" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="48" y="410" font-family="sans-serif" font-size="14" fill="#64748B">UPI Ref No.</text>
  <text x="48" y="438" font-family="monospace" font-size="19" font-weight="bold" fill="#0F172A">UTR 435100449123</text>
  <text x="48" y="485" font-family="sans-serif" font-size="14" fill="#64748B">Note</text>
  <text x="48" y="512" font-family="sans-serif" font-size="17" font-weight="600" fill="#0F172A">Office Lunch Bulk 30 Thalis (₹80)</text>
</svg>
`);

export const UPI_RECEIPT_4_PROXY_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 740" width="420" height="740">
  <rect width="420" height="740" rx="28" fill="#FFFFFF"/>
  <rect width="420" height="84" rx="28" fill="#047857"/>
  <text x="32" y="50" font-family="sans-serif" font-size="20" font-weight="bold" fill="#FFFFFF">GPay · Payment Received</text>
  <circle cx="210" cy="170" r="42" fill="#D1FAE5"/>
  <text x="193" y="185" font-family="sans-serif" font-size="40" font-weight="bold" fill="#047857">✓</text>
  <text x="210" y="255" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="bold" fill="#0F172A">₹600.00</text>
  <text x="210" y="295" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#334155">From Rohan Deshmukh (94XXXXXX71)</text>
  <text x="210" y="325" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#64748B">15 Dec 2026 · 6:05 PM</text>
  <rect x="28" y="370" width="364" height="220" rx="16" fill="#F8FAFC" stroke="#E2E8F0"/>
  <text x="48" y="410" font-family="sans-serif" font-size="14" fill="#64748B">UPI Transaction ID (UTR)</text>
  <text x="48" y="438" font-family="monospace" font-size="19" font-weight="bold" fill="#0F172A">UTR 435088112233</text>
  <text x="48" y="485" font-family="sans-serif" font-size="14" fill="#64748B">Note</text>
  <text x="48" y="512" font-family="sans-serif" font-size="17" font-weight="600" fill="#0F172A">Papa Tiffin Dues</text>
</svg>
`);

export const SAMPLE_PROFILE: BusinessProfile = {
  shop_name: "Sunita Tai's Home Tiffin Service",
  founder_name: 'Sunita Deshpande',
  category: 'home_tiffin',
  objective: 'mudra_loan',
  city_area: 'Kothrud, Pune',
  is_woman_owned: true,
};

export const SAMPLE_WHATSAPP_RAW = `[12/12/26, 9:15 AM] Snehal Deshmukh (+91 9765432119): Tai, 15 tiffins total this fortnight = ₹1,650. Will pay via PhonePe in 2 days!
[12/12/26, 1:10 PM] Babu Kaka (Mandir Shejari): Tai 8 tiffins udhaar ₹600 — my son will send on GPay this week.
[13/12/26, 11:02 AM] Vikram Joshi (+91 9822114455): Tai please send 20 Veg Thalis to Clinic today (₹1,400). Will transfer by Saturday (udhaar).
[15/12/26, 8:40 PM] Priya Sharma (priya.sharma@okhdfcbank): Paid ₹1,400 cash at door for 20 special poli-bhaji tiffins. Super tasty!
[16/12/26, 10:10 AM] Hostel Warden (+91 9011223344): Need 40 tiffins next week if you can share monthly consistency proof!`;

export const SAMPLE_VOICE_TRANSCRIPT =
  'आज १६ डिसेंबरला एकूण ३५ व्हेज थाळी डबे गेले, २,४५० रुपये आले. भाजीपाला, तेल आणि पॅकिंग डब्यांना २,३८० रुपये खर्च झाले.';

export const SAMPLE_ARTIFACTS: EvidenceArtifact[] = [
  {
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    label: 'Marathi Khata Diary (Dec 10–16)',
    mime_type: 'image/svg+xml',
    preview_url: KHATA_PAGE_1_SVG,
    captured_at: '2026-12-16T20:10:00Z',
  },
  {
    source_id: 'SRC_UPI_01',
    source_type: 'UPI_SCREENSHOT',
    label: 'GPay Receipt — Rahul Patil (₹1,200)',
    mime_type: 'image/svg+xml',
    preview_url: UPI_RECEIPT_1_SVG,
    captured_at: '2026-12-10T20:42:00Z',
  },
  {
    source_id: 'SRC_UPI_02',
    source_type: 'UPI_SCREENSHOT',
    label: 'PhonePe Receipt — Snehal D. (₹1,650)',
    mime_type: 'image/svg+xml',
    preview_url: UPI_RECEIPT_2_SVG,
    captured_at: '2026-12-14T19:15:00Z',
  },
  {
    source_id: 'SRC_UPI_03',
    source_type: 'UPI_SCREENSHOT',
    label: 'Paytm Receipt — Rahul Office Bulk (₹2,400)',
    mime_type: 'image/svg+xml',
    preview_url: UPI_RECEIPT_3_SVG,
    captured_at: '2026-12-16T13:18:00Z',
  },
  {
    source_id: 'SRC_UPI_04',
    source_type: 'UPI_SCREENSHOT',
    label: 'GPay Receipt — Rohan Deshmukh (₹600 Proxy Demo)',
    mime_type: 'image/svg+xml',
    preview_url: UPI_RECEIPT_4_PROXY_SVG,
    captured_at: '2026-12-15T18:05:00Z',
  },
  {
    source_id: 'SRC_WA_01',
    source_type: 'WHATSAPP_CHAT',
    label: 'WhatsApp Customer Orders & Promises',
    mime_type: 'text/plain',
    raw_text: SAMPLE_WHATSAPP_RAW,
    captured_at: '2026-12-16T20:12:00Z',
  },
  {
    source_id: 'SRC_VOICE_01',
    source_type: 'VOICE_NOTE',
    label: 'Evening Marathi Voice Summary (10s)',
    mime_type: 'audio/webm',
    raw_text: SAMPLE_VOICE_TRANSCRIPT,
    captured_at: '2026-12-16T20:15:00Z',
  },
];

export const SAMPLE_EXTRACTED_TRANSACTIONS: ExtractedTransaction[] = [
  // Line 1 of Khata: Rahul Patil ₹1,200 (intentionally matches SRC_UPI_01 to prove Corroboration Upgrade!)
  {
    tx_id: 'TX_001',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-10',
    raw_counterparty: 'राहुल पाटील',
    canonical_latin_name: 'Rahul Patil',
    counterparty_masked: 'Rahul P.',
    raw_item_note: 'मासिक डबा जमा (GPay) — Line 1',
    item_key: 'Monthly Tiffin Plan',
    quantity: 15,
    unit_price_inr: 80,
    amount_inr: 1200,
    category: 'INFLOW_SETTLED',
    payment_channel: 'UPI',
    upi_utr: null,
    confidence: 0.94,
    needs_review: false,
    box_2d: [115, 20, 175, 975],
    source_excerpt: '१) राहुल पाटील — मासिक डबा जमा (GPay) ₹१,२००',
  },
  // GPay Screenshot for Rahul Patil ₹1,200 with UTR — canonical Tier-1 proof!
  {
    tx_id: 'TX_002',
    source_id: 'SRC_UPI_01',
    source_type: 'UPI_SCREENSHOT',
    date: '2026-12-10',
    raw_counterparty: 'Rahul D Patil (9876543242)',
    canonical_latin_name: 'Rahul D Patil',
    counterparty_masked: 'Rahul D Patil (98XXXXXX42)',
    raw_item_note: 'GPay Monthly Tiffin Balance',
    item_key: 'Monthly Tiffin Plan',
    quantity: 15,
    unit_price_inr: 80,
    amount_inr: 1200,
    category: 'INFLOW_SETTLED',
    payment_channel: 'UPI',
    upi_utr: '434519882410',
    confidence: 0.99,
    needs_review: false,
    box_2d: [280, 60, 610, 940],
    source_excerpt: 'GPay ₹1,200.00 · Rahul D Patil · UTR 434519882410',
  },
  // Line 2 of Khata: Office Veg Thali (30 x ₹70 = ₹2,100) — underpriced item!
  {
    tx_id: 'TX_003',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-11',
    raw_counterparty: 'ऑफिस व्हेज थाळी',
    canonical_latin_name: 'Office Veg Thali',
    counterparty_masked: 'Kothrud Office Group',
    raw_item_note: 'ऑफिस व्हेज थाळी (३० डबे × ₹७०) रोख',
    item_key: 'Regular Veg Thali',
    quantity: 30,
    unit_price_inr: 70,
    amount_inr: 2100,
    category: 'INFLOW_SETTLED',
    payment_channel: 'CASH',
    confidence: 0.96,
    needs_review: false,
    box_2d: [200, 20, 265, 975],
    source_excerpt: '२) ऑफिस व्हेज थाळी (३० डबे × ₹७०) रोख ₹२,१००',
  },
  // Line 4 of Khata: Vegetables + Gas + Packaging expense
  {
    tx_id: 'TX_004',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-12',
    raw_counterparty: 'भाजीपाला व गॅस',
    canonical_latin_name: 'Veggies Gas Packaging',
    counterparty_masked: 'Local Mandi & Gas Agency',
    raw_item_note: 'भाजीपाला + २ गॅस सिलिंडर खर्च',
    amount_inr: 3450,
    category: 'OPERATING_EXPENSE',
    payment_channel: 'CASH',
    confidence: 0.95,
    needs_review: false,
    box_2d: [375, 20, 440, 975],
    source_excerpt: '४) भाजीपाला + २ गॅस सिलिंडर खर्च ₹३,४५०',
  },
  // Line 5 of Khata: Blurry handwritten digit ₹750 (triggers Founder Card Triage w/ Cropped Photo Zoom!)
  {
    tx_id: 'TX_005',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-13',
    raw_counterparty: 'मिनाताई कुलकर्णी',
    canonical_latin_name: 'Meena Kulkarni',
    counterparty_masked: 'Meenatai K.',
    raw_item_note: 'डबे उधार बाकी (अस्पष्ट अक्षर)',
    item_key: 'Regular Veg Thali',
    quantity: 10,
    unit_price_inr: 75,
    amount_inr: 750,
    category: 'PENDING_UDHAAR',
    payment_channel: 'UDHAAR',
    confidence: 0.68,
    needs_review: true,
    review_reason: 'Blurry Marathi digit on khata line 5 — confirm ₹750 vs ₹150',
    box_2d: [460, 20, 530, 980],
    source_excerpt: '५) मिनाताई कुलकर्णी — डबे उधार बाकी ₹७५०?',
  },
  // Line 6 of Khata: Hostel Tiffin (35 x ₹70 = ₹2,450)
  {
    tx_id: 'TX_006',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-14',
    raw_counterparty: 'हॉस्टेल टिफिन',
    canonical_latin_name: 'Hostel Tiffin',
    counterparty_masked: 'Karve Hostel Group',
    raw_item_note: 'हॉस्टेल टिफिन (३५ डबे × ₹७०) जमा',
    item_key: 'Regular Veg Thali',
    quantity: 35,
    unit_price_inr: 70,
    amount_inr: 2450,
    category: 'INFLOW_SETTLED',
    payment_channel: 'CASH',
    confidence: 0.93,
    needs_review: false,
    box_2d: [550, 20, 615, 975],
    source_excerpt: '६) हॉस्टेल टिफिन (३५ डबे × ₹७०) जमा ₹२,४५०',
  },
  // Line 7 of Khata: Grains, Oil & Spices Kirana bill
  {
    tx_id: 'TX_007',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-15',
    raw_counterparty: 'धान्य व तेल बिल',
    canonical_latin_name: 'Grains Oil Spices',
    counterparty_masked: 'Wholesale Kirana Supplier',
    raw_item_note: 'धान्य, तेल व मसाला किराणा बिल',
    amount_inr: 4250,
    category: 'OPERATING_EXPENSE',
    payment_channel: 'CASH',
    confidence: 0.95,
    needs_review: false,
    box_2d: [635, 20, 700, 975],
    source_excerpt: '७) धान्य, तेल व मसाला किराणा बिल ₹४,२५०',
  },
  // Line 8 of Khata: Priya Sharma ₹1,400
  {
    tx_id: 'TX_008',
    source_id: 'SRC_KHATA_01',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-16',
    raw_counterparty: 'प्रिया शर्मा',
    canonical_latin_name: 'Priya Sharma',
    counterparty_masked: 'Priya S.',
    raw_item_note: 'स्पेशल पोळीभाजी (२० डबे × ₹७०)',
    item_key: 'Regular Veg Thali',
    quantity: 20,
    unit_price_inr: 70,
    amount_inr: 1400,
    category: 'INFLOW_SETTLED',
    payment_channel: 'CASH',
    confidence: 0.95,
    needs_review: false,
    box_2d: [725, 20, 790, 975],
    source_excerpt: '८) प्रिया शर्मा — स्पेशल पोळीभाजी (२०×₹७०) ₹१,४००',
  },
  // WhatsApp: Snehal Deshmukh ₹1,650 udhaar on Dec 12 (SETTLED by SRC_UPI_02 on Dec 14!)
  {
    tx_id: 'TX_009',
    source_id: 'SRC_WA_01',
    source_type: 'WHATSAPP_CHAT',
    date: '2026-12-12',
    raw_counterparty: 'Snehal Deshmukh',
    canonical_latin_name: 'Snehal Deshmukh',
    counterparty_masked: 'Snehal D. (97XXXXXX19)',
    raw_item_note: '15 tiffins fortnightly udhaar promise',
    item_key: 'Special Thali',
    quantity: 15,
    unit_price_inr: 110,
    amount_inr: 1650,
    category: 'PENDING_UDHAAR',
    payment_channel: 'UDHAAR',
    confidence: 0.96,
    needs_review: false,
    source_excerpt: 'Snehal Deshmukh: 15 tiffins total this fortnight = ₹1,650. Will pay via PhonePe in 2 days!',
  },
  // PhonePe Receipt: Snehal Deshmukh settles ₹1,650 on Dec 14!
  {
    tx_id: 'TX_010',
    source_id: 'SRC_UPI_02',
    source_type: 'UPI_SCREENSHOT',
    date: '2026-12-14',
    raw_counterparty: 'Snehal Deshmukh',
    canonical_latin_name: 'Snehal Deshmukh',
    counterparty_masked: 'Snehal Deshmukh (97XXXXXX19)',
    raw_item_note: 'PhonePe Tiffin dues cleared',
    item_key: 'Special Thali',
    quantity: 15,
    unit_price_inr: 110,
    amount_inr: 1650,
    category: 'INFLOW_SETTLED',
    payment_channel: 'UPI',
    upi_utr: '434977210955',
    confidence: 0.99,
    needs_review: false,
    box_2d: [280, 60, 610, 940],
    source_excerpt: 'PhonePe ₹1,650.00 · Snehal Deshmukh · UTR 434977210955',
  },
  // WhatsApp: Vikram Joshi ₹1,400 pending udhaar (still unpaid!)
  {
    tx_id: 'TX_011',
    source_id: 'SRC_WA_01',
    source_type: 'WHATSAPP_CHAT',
    date: '2026-12-13',
    raw_counterparty: 'Vikram Joshi',
    canonical_latin_name: 'Vikram Joshi',
    counterparty_masked: 'Vikram J. (98XXXXXX55)',
    raw_item_note: '20 Veg Thalis to Clinic (pending udhaar)',
    item_key: 'Regular Veg Thali',
    quantity: 20,
    unit_price_inr: 70,
    amount_inr: 1400,
    category: 'PENDING_UDHAAR',
    payment_channel: 'UDHAAR',
    confidence: 0.97,
    needs_review: false,
    source_excerpt: 'Vikram Joshi: send 20 Veg Thalis to Clinic today (₹1,400). Will transfer by Saturday (udhaar).',
  },
  // Paytm Receipt: Rahul D Patil repeat customer bulk office order ₹2,400 (distinct UTR -> NOT merged!)
  {
    tx_id: 'TX_012',
    source_id: 'SRC_UPI_03',
    source_type: 'UPI_SCREENSHOT',
    date: '2026-12-16',
    raw_counterparty: 'Rahul D Patil',
    canonical_latin_name: 'Rahul D Patil',
    counterparty_masked: 'Rahul D Patil (98XXXXXX42)',
    raw_item_note: 'Paytm Office Lunch Bulk 30 Thalis (₹80)',
    item_key: 'Office Bulk Thali',
    quantity: 30,
    unit_price_inr: 80,
    amount_inr: 2400,
    category: 'INFLOW_SETTLED',
    payment_channel: 'UPI',
    upi_utr: '435100449123',
    confidence: 0.99,
    needs_review: false,
    box_2d: [280, 60, 610, 940],
    source_excerpt: 'Paytm ₹2,400.00 · Rahul D Patil · UTR 435100449123',
  },
  // Voice Note: Evening summary inflow (₹2,450) + expense (₹950)
  {
    tx_id: 'TX_013',
    source_id: 'SRC_VOICE_01',
    source_type: 'VOICE_NOTE',
    date: '2026-12-16',
    raw_counterparty: 'Evening Tiffin Sales',
    canonical_latin_name: 'Evening Tiffin Sales',
    counterparty_masked: 'Evening Cash Tiffins (35 units)',
    raw_item_note: '३५ व्हेज थाळी डबे (व्हॉइस नोंद)',
    item_key: 'Regular Veg Thali',
    quantity: 35,
    unit_price_inr: 70,
    amount_inr: 2450,
    category: 'INFLOW_SETTLED',
    payment_channel: 'CASH',
    confidence: 0.91,
    needs_review: false,
    source_excerpt: 'आज १६ डिसेंबरला एकूण ३५ व्हेज थाळी डबे गेले, २,४५० रुपये आले.',
  },
  {
    tx_id: 'TX_014',
    source_id: 'SRC_VOICE_01',
    source_type: 'VOICE_NOTE',
    date: '2026-12-16',
    raw_counterparty: 'Daily Kitchen Expense',
    canonical_latin_name: 'Daily Kitchen Expense',
    counterparty_masked: 'Veggies, Oil & Containers',
    raw_item_note: 'भाजीपाला, तेल व पॅकिंग डबे खर्च (व्हॉइस)',
    amount_inr: 2380,
    category: 'OPERATING_EXPENSE',
    payment_channel: 'CASH',
    confidence: 0.92,
    needs_review: false,
    source_excerpt: 'भाजीपाला, तेल आणि पॅकिंग डब्यांना २,३८० रुपये खर्च झाले.',
  },
  // Family Proxy-Payer Demo: Babu Kaka (udhaar ₹600) paid via son Rohan Deshmukh's GPay (₹600)!
  {
    tx_id: 'TX_015',
    source_id: 'SRC_WA_01',
    source_type: 'WHATSAPP_CHAT',
    date: '2026-12-12',
    raw_counterparty: 'Babu Kaka (Mandir Shejari)',
    canonical_latin_name: 'Babu Kaka',
    counterparty_masked: 'Babu Kaka (Mandir Shejari)',
    raw_item_note: '8 tiffins udhaar — son will GPay',
    item_key: 'Regular Veg Thali',
    quantity: 8,
    unit_price_inr: 75,
    amount_inr: 600,
    category: 'PENDING_UDHAAR',
    payment_channel: 'UDHAAR',
    confidence: 0.95,
    needs_review: false,
    source_excerpt: 'Babu Kaka (Mandir Shejari): 8 tiffins udhaar ₹600 — my son will send on GPay this week.',
  },
  {
    tx_id: 'TX_016',
    source_id: 'SRC_UPI_04',
    source_type: 'UPI_SCREENSHOT',
    date: '2026-12-15',
    raw_counterparty: 'Rohan Deshmukh',
    canonical_latin_name: 'Rohan Deshmukh',
    counterparty_masked: 'Rohan Deshmukh (94XXXXXX71)',
    raw_item_note: 'GPay Papa Tiffin Dues',
    item_key: 'Regular Veg Thali',
    quantity: 8,
    unit_price_inr: 75,
    amount_inr: 600,
    category: 'INFLOW_SETTLED',
    payment_channel: 'UPI',
    upi_utr: '435088112233',
    confidence: 0.99,
    needs_review: false,
    box_2d: [280, 60, 610, 940],
    source_excerpt: 'GPay ₹600.00 · Rohan Deshmukh · UTR 435088112233 (Papa Tiffin Dues)',
  },
];

export const SEED_SHOP_ALIASES: ShopAliasEntry[] = [
  {
    alias_id: 'ALIAS_01',
    khata_alias: 'विमला की बहू (Vimla ki bahu)',
    canonical_alias: 'Vimla ki bahu',
    upi_name: 'Priya Sharma',
    canonical_upi: 'Priya Sharma',
    relation_type: 'NICKNAME',
    created_at: '2026-12-15T10:00:00Z',
    is_seed: true,
  },
];

/**
 * Initial Field Pilot Validation Log (template entries to be enriched with your
 * live local shopkeeper field tests during Dec 17 – Jan 3).
 */
export const SEED_PILOT_FEEDBACK: PilotFeedbackEntry[] = [
  {
    id: 'PILOT_01',
    vendor_label: 'Home Tiffin Founder #1 (Pilot Template)',
    business_type: 'home_tiffin',
    area: 'Kothrud, Pune',
    rating: 'easy',
    found_leak_or_udhaar: true,
    would_share_with_bank_or_buyer: true,
    time_to_passport_sec: 108,
    quote_original:
      'माझ्या वहीतली उधारी एका मिनिटात कळली, पण आधी स्क्रीनवरचा तक्ता खूप लहान दिसत होता.',
    quote_english:
      'My diary udhaar was spotted in a minute, though the table earlier looked too small on my phone.',
    language: 'mr',
    fix_shipped:
      'Replaced 7-column mobile table with Founder Card Triage + cropped photo zoom for blurry digits.',
    created_at: '2026-12-17T08:00:00Z',
    is_seed: true,
  },
  {
    id: 'PILOT_02',
    vendor_label: 'Neighborhood Kirana Shop #2 (Pilot Template)',
    business_type: 'kirana',
    area: 'Warje, Pune',
    rating: 'okay',
    found_leak_or_udhaar: true,
    would_share_with_bank_or_buyer: true,
    time_to_passport_sec: 124,
    quote_original:
      'ग्राहकाला उधारीचा मेसेज कडक गेला तर संबंध बिघडतात, थोडी नम्र भाषा पाहिजे.',
    quote_english:
      'If the udhaar reminder sounds too harsh, customer relationships suffer — we need a polite tone.',
    language: 'mr',
    fix_shipped:
      'Added Polite (आदरपूर्वक) vs. Firm (व्यावसायिक) tone toggle with 1-tap WhatsApp deep-links.',
    created_at: '2026-12-17T09:15:00Z',
    is_seed: true,
  },
];
