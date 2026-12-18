import assert from 'node:assert/strict';
import {
  answerCoFounderQuestionDeterministically,
  applyConfirmedProxyMatch,
  buildPaperworkPacket,
  buildWhatsAppNudge,
  formatBusinessCategoryLabel,
  namesMatchFuzzy,
  reconcileTransactions,
  scrubPiiText,
  simulateWhatIf,
} from './reconcileEngine.ts';
import {
  SAMPLE_PROFILE,
  SAMPLE_EXTRACTED_TRANSACTIONS,
  SEED_SHOP_ALIASES,
} from './sampleDataset.ts';
import type { ExtractedTransaction } from './types.ts';

// 1. Pre-LLM PII scrubbing test
const piiSample = 'Rahul Patil +91 9876543210 paid via rahul.p@okaxis from 12345678901234';
const scrubbed = scrubPiiText(piiSample);
assert.equal(scrubbed.count, 3, 'Should scrub phone, UPI ID, and account number');
assert.ok(!scrubbed.masked.includes('9876543210'), 'Raw phone must not remain');
assert.ok(!scrubbed.masked.includes('rahul.p@okaxis'), 'Raw UPI handle must not remain');

// 2. Cross-script canonical name matching
assert.equal(namesMatchFuzzy('Rahul P.', 'Rahul D Patil'), true);
assert.equal(namesMatchFuzzy('Meena Tai', 'Meena Kulkarni'), true);
assert.equal(namesMatchFuzzy('Rahul Patil', 'Suresh Deshmukh'), false);

// 3. Full Sample Dataset reconciliation
const result = reconcileTransactions(SAMPLE_EXTRACTED_TRANSACTIONS, SAMPLE_PROFILE);

// Must merge Rahul Patil ₹1,200 Khata + UPI and KEEP UPI as canonical Tier-1 Corroborated!
const rahulUpi = result.transactions.find((t) => t.tx_id === 'TX_002');
const rahulKhata = result.transactions.find((t) => t.tx_id === 'TX_001');
assert.equal(rahulUpi?.reconciliation_status, 'ACTIVE', 'UPI proof must stay canonical active row');
assert.equal(rahulUpi?.proof_tier, 'TIER_1_CORROBORATED', 'Merged UPI must upgrade to Tier 1');
assert.equal(rahulKhata?.reconciliation_status, 'CORROBORATED_MERGED', 'Khata duplicate must be marked merged');
assert.equal(rahulUpi?.linked_boxes.length, 2, 'Corroborated row must preserve both visual bounding boxes');

// Must clear Snehal's udhaar when settled by UPI on later date
const snehalUdhaar = result.transactions.find((t) => t.tx_id === 'TX_009');
assert.equal(snehalUdhaar?.reconciliation_status, 'UDHAAR_SETTLED', 'Settled udhaar must not remain pending');

// Must NOT falsely delete two distinct cash entries of same amount on adjacent days
const cashOnly: ExtractedTransaction[] = [
  {
    tx_id: 'C1',
    source_id: 'SRC_KHATA_1',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-10',
    raw_counterparty: 'Amit',
    canonical_latin_name: 'Amit Joshi',
    counterparty_masked: 'Amit J.',
    raw_item_note: 'Daily cash tiffin',
    amount_inr: 100,
    category: 'INFLOW_SETTLED',
    payment_channel: 'CASH',
    confidence: 0.95,
    needs_review: false,
  },
  {
    tx_id: 'C2',
    source_id: 'SRC_KHATA_2',
    source_type: 'KHATA_IMAGE',
    date: '2026-12-11',
    raw_counterparty: 'Amit',
    canonical_latin_name: 'Amit Joshi',
    counterparty_masked: 'Amit J.',
    raw_item_note: 'Daily cash tiffin',
    amount_inr: 100,
    category: 'INFLOW_SETTLED',
    payment_channel: 'CASH',
    confidence: 0.95,
    needs_review: false,
  },
];
const cashRes = reconcileTransactions(cashOnly, SAMPLE_PROFILE);
assert.equal(cashRes.metrics.verified_inflow_inr, 200, 'Adjacent cash sales must never be falsely deduplicated');

// 4. Deterministic math sanity check
assert.equal(
  result.metrics.net_surplus_inr,
  result.metrics.verified_inflow_inr - result.metrics.operating_expenses_inr
);
assert.ok(result.metrics.duplicate_prevented_inr >= 1200, 'Should report prevented double-counting');
assert.ok(result.metrics.margin_leak !== null, 'Should detect Veg Thali margin leak');

// 5. Deterministic What-If simulation check
const sim = simulateWhatIf(result.metrics, {
  udhaarRecoveryPct: 50,
  priceIncreaseInr: 10,
  dailyUnitsAffected: 35,
});
assert.equal(sim.monthlyPriceUpliftInr, 10 * 35 * 26);
assert.equal(sim.recoveredCashInr, Math.round(result.metrics.pending_udhaar_inr * 0.5));

// 6. Bank Forensic Integrity Engine & Daily Cash Flow checks
assert.ok(result.metrics.forensic_report.score >= 85, 'Sample dataset should achieve high forensic score');
assert.equal(result.metrics.forensic_report.checks.length, 5, 'Should run all 5 forensic checks');
assert.ok(result.metrics.daily_cash_flow.length >= 5, 'Should produce multi-day cash flow series');

// 7. Auto-Filled Paperwork Co-Pilot & Udyam NIC Code Mapping
const paperwork = buildPaperworkPacket(SAMPLE_PROFILE, result.metrics, 'mr');
assert.equal(paperwork.udyam_nic_code, '56210', 'Home tiffin must map to NIC 56210');
assert.equal(paperwork.mudra_form_fields.length, 9, 'Should generate 9 pre-filled Mudra fields');
assert.ok(paperwork.b2b_proposal_letter_en.includes('Trust Passport'));

// 8. Grounded Deterministic Co-Founder Q&A
const loanQa = answerCoFounderQuestionDeterministically(
  'मला मुद्रा लोन मिळेल का?',
  SAMPLE_PROFILE,
  result.metrics,
  result.transactions,
  'mr'
);
assert.ok(loanQa.cited_tx_ids.length > 0, 'Loan answer must cite supporting tx_ids');
const udhaarQa = answerCoFounderQuestionDeterministically(
  'Who has pending udhaar?',
  SAMPLE_PROFILE,
  result.metrics,
  result.transactions,
  'en'
);
assert.ok(udhaarQa.cited_tx_ids.length > 0, 'Udhaar answer must cite pending udhaar tx_ids');
const marginQa = answerCoFounderQuestionDeterministically(
  'Why is profit low?',
  SAMPLE_PROFILE,
  result.metrics,
  result.transactions,
  'en'
);
assert.ok(marginQa.cited_tx_ids.length > 0, 'Margin answer must cite cost/revenue tx_ids');

// 9. Supplier "Paid to" Expense Corroboration (Khata Expense + PhonePe Receipt)
const expenseBundle: ExtractedTransaction[] = [
  {
    tx_id: 'EXP_KHATA_1',
    source_id: 'SRC_KHATA_EXP',
    source_type: 'KHATA_IMAGE',
    date: '2026-09-13',
    raw_counterparty: 'राज कपूर',
    canonical_latin_name: 'Raj Kapoor',
    counterparty_masked: 'Raj Kapoor',
    raw_item_note: 'भाजीपाला व दूध खर्च (PhonePe)',
    amount_inr: 180,
    category: 'OPERATING_EXPENSE',
    payment_channel: 'UPI',
    confidence: 0.94,
    needs_review: false,
    box_2d: [100, 30, 160, 950],
  },
  {
    tx_id: 'EXP_UPI_1',
    source_id: 'SRC_UPI_EXP',
    source_type: 'UPI_SCREENSHOT',
    date: '2026-09-13',
    raw_counterparty: 'Raj Kapoor',
    canonical_latin_name: 'Raj Kapoor',
    counterparty_masked: 'Raj Kapoor',
    raw_item_note: 'PhonePe Paid to Raj Kapoor',
    amount_inr: 180,
    category: 'OPERATING_EXPENSE',
    payment_channel: 'UPI',
    upi_utr: '289329235174',
    confidence: 0.99,
    needs_review: false,
    box_2d: [180, 50, 550, 940],
  },
];
const expenseRes = reconcileTransactions(expenseBundle, SAMPLE_PROFILE);
assert.equal(expenseRes.metrics.operating_expenses_inr, 180, 'Supplier expense must not be double-counted');
assert.equal(expenseRes.metrics.duplicate_prevented_inr, 180, 'Prevented expense double-counting must be counted');
assert.equal(expenseRes.metrics.verified_inflow_inr, 0, 'Paid-to supplier screenshot must not inflate revenue');
const expUpi = expenseRes.transactions.find((t) => t.tx_id === 'EXP_UPI_1');
assert.equal(expUpi?.proof_tier, 'TIER_1_CORROBORATED');
assert.equal(expUpi?.linked_boxes.length, 2, 'Corroborated expense must keep both visual boxes');
const utrCheck = expenseRes.metrics.forensic_report.checks.find((c) => c.id === 'utr_integrity');
assert.equal(utrCheck?.status, 'PASS', 'Supplier UTR must pass forensic UTR integrity check');

// 10. Deterministic Line-Item Arithmetic Consistency Guardrail (Marathi digit misread catch)
const mathMismatchRes = reconcileTransactions(
  [
    {
      tx_id: 'MISMATCH_1',
      source_id: 'SRC_KHATA_01',
      source_type: 'KHATA_IMAGE',
      date: '2026-11-21',
      raw_counterparty: 'ऑफिस व्हेज थाळी',
      canonical_latin_name: 'Office Veg Thali',
      counterparty_masked: 'Office Veg Thali',
      raw_item_note: '३० डबे × ₹९० रोख जमा',
      quantity: 30,
      unit_price_inr: 90,
      amount_inr: 2900,
      category: 'INFLOW_SETTLED',
      payment_channel: 'CASH',
      confidence: 0.96,
      needs_review: false,
    },
  ],
  SAMPLE_PROFILE
);
const flaggedRow = mathMismatchRes.transactions[0];
assert.equal(flaggedRow.needs_review, true, 'Qty x price != total must auto-flag needs_review');
assert.equal(flaggedRow.user_confirmed, false, 'Flagged arithmetic mismatch must require founder check');
assert.ok(flaggedRow.review_reason?.includes('Math guardrail'));

// 11. Family Proxy-Payer Detection (Babu Kaka ₹600 udhaar <-> Son Rohan Deshmukh ₹600 GPay)
const proxyCandidate = result.possible_matches.find((m) => m.match_kind === 'UDHAAR_FULL_PROXY');
assert.ok(proxyCandidate, 'Sample dataset must surface Babu Kaka <-> Rohan Deshmukh proxy candidate');
const appliedProxy = applyConfirmedProxyMatch(result.transactions, proxyCandidate, SAMPLE_PROFILE);
const babuAfter = appliedProxy.transactions.find((t) => t.tx_id === 'TX_015');
assert.equal(babuAfter?.reconciliation_status, 'UDHAAR_SETTLED', 'Confirming proxy match must settle Babu udhaar');

// 12. Saved Shop Alias Auto-Settlement (no prompt needed once learned!)
const learnedRes = reconcileTransactions(SAMPLE_EXTRACTED_TRANSACTIONS, SAMPLE_PROFILE, [
  ...SEED_SHOP_ALIASES,
  {
    alias_id: 'ALIAS_BABU',
    khata_alias: 'Babu Kaka',
    canonical_alias: 'Babu Kaka',
    upi_name: 'Rohan Deshmukh',
    canonical_upi: 'Rohan Deshmukh',
    relation_type: 'FAMILY_PROXY',
    created_at: '2026-12-17T10:00:00Z',
  },
]);
const babuAuto = learnedRes.transactions.find((t) => t.tx_id === 'TX_015');
assert.equal(babuAuto?.reconciliation_status, 'UDHAAR_SETTLED', 'Saved alias must auto-settle future payments');

// 13. Unsaved Phone Fingerprint Reconciliation (WhatsApp 98XXXXXX42 <-> GPay 98XXXXXX42)
const phoneMatchRes = reconcileTransactions(
  [
    {
      tx_id: 'P1',
      source_id: 'SRC_WA_1',
      source_type: 'WHATSAPP_CHAT',
      date: '2026-12-15',
      raw_counterparty: '+91 9876543242',
      canonical_latin_name: 'Unsaved Contact',
      counterparty_masked: '98XXXXXX42',
      raw_item_note: '10 tiffins udhaar',
      amount_inr: 700,
      category: 'PENDING_UDHAAR',
      payment_channel: 'UDHAAR',
      confidence: 0.9,
      needs_review: false,
    },
    {
      tx_id: 'P2',
      source_id: 'SRC_UPI_9',
      source_type: 'UPI_SCREENSHOT',
      date: '2026-12-16',
      raw_counterparty: 'Suresh Kale',
      canonical_latin_name: 'Suresh Kale',
      counterparty_masked: 'Suresh Kale (98XXXXXX42)',
      raw_item_note: 'GPay paid',
      amount_inr: 700,
      category: 'INFLOW_SETTLED',
      payment_channel: 'UPI',
      upi_utr: '435099887766',
      confidence: 0.99,
      needs_review: false,
    },
  ],
  SAMPLE_PROFILE
);
assert.equal(phoneMatchRes.metrics.pending_udhaar_inr, 0, 'Masked phone fingerprint must settle udhaar');

// 14. Bundled Multi-Day Udhaar + Partial Udhaar Detection
const bundledRes = reconcileTransactions(
  [
    {
      tx_id: 'B1',
      source_id: 'SRC_KHATA_1',
      source_type: 'KHATA_IMAGE',
      date: '2026-12-10',
      raw_counterparty: 'Mandir Bhabhi',
      canonical_latin_name: 'Mandir Bhabhi',
      counterparty_masked: 'Mandir Bhabhi',
      raw_item_note: 'tiffin',
      amount_inr: 250,
      category: 'PENDING_UDHAAR',
      payment_channel: 'UDHAAR',
      confidence: 0.9,
      needs_review: false,
    },
    {
      tx_id: 'B2',
      source_id: 'SRC_KHATA_1',
      source_type: 'KHATA_IMAGE',
      date: '2026-12-11',
      raw_counterparty: 'Mandir Bhabhi',
      canonical_latin_name: 'Mandir Bhabhi',
      counterparty_masked: 'Mandir Bhabhi',
      raw_item_note: 'tiffin',
      amount_inr: 250,
      category: 'PENDING_UDHAAR',
      payment_channel: 'UDHAAR',
      confidence: 0.9,
      needs_review: false,
    },
    {
      tx_id: 'B3',
      source_id: 'SRC_UPI_1',
      source_type: 'UPI_SCREENSHOT',
      date: '2026-12-12',
      raw_counterparty: 'Anil Mehta',
      canonical_latin_name: 'Anil Mehta',
      counterparty_masked: 'Anil Mehta',
      raw_item_note: 'GPay paid',
      amount_inr: 500,
      category: 'INFLOW_SETTLED',
      payment_channel: 'UPI',
      upi_utr: '435011223344',
      confidence: 0.99,
      needs_review: false,
    },
  ],
  SAMPLE_PROFILE
);
const bundledCand = bundledRes.possible_matches.find((m) => m.match_kind === 'UDHAAR_BUNDLED_PROXY');
assert.ok(bundledCand && bundledCand.secondary_tx_ids.length === 2, 'Should detect bundled multi-day udhaar');

const partialRes = reconcileTransactions(
  [
    {
      tx_id: 'PT1',
      source_id: 'SRC_KHATA_1',
      source_type: 'KHATA_IMAGE',
      date: '2026-12-10',
      raw_counterparty: 'Babu Kaka',
      canonical_latin_name: 'Babu Kaka',
      counterparty_masked: 'Babu Kaka',
      raw_item_note: 'Monthly dues',
      amount_inr: 1400,
      category: 'PENDING_UDHAAR',
      payment_channel: 'UDHAAR',
      confidence: 0.92,
      needs_review: false,
    },
    {
      tx_id: 'PT2',
      source_id: 'SRC_UPI_1',
      source_type: 'UPI_SCREENSHOT',
      date: '2026-12-12',
      raw_counterparty: 'Babu Kaka',
      canonical_latin_name: 'Babu Kaka',
      counterparty_masked: 'Babu Kaka',
      raw_item_note: 'Partial payment',
      amount_inr: 1000,
      category: 'INFLOW_SETTLED',
      payment_channel: 'UPI',
      upi_utr: '435055667788',
      confidence: 0.99,
      needs_review: false,
    },
  ],
  SAMPLE_PROFILE
);
const partialCand = partialRes.possible_matches.find((m) => m.match_kind === 'UDHAAR_PARTIAL_PROXY');
assert.equal(partialCand?.remaining_udhaar_after_inr, 400, 'Partial udhaar must compute remaining ₹400');

// 15. Kannada (kn) Q&A and WhatsApp nudge check
const knQa = answerCoFounderQuestionDeterministically('ಮುದ್ರಾ ಸಾಲ ಸಿಗುತ್ತದೆಯೇ?', SAMPLE_PROFILE, result.metrics, result.transactions, 'kn');
assert.ok(knQa.answer.includes('EMI') && knQa.cited_tx_ids.length > 0);
const knNudge = buildWhatsAppNudge(result.metrics.udhaar_customers[0], SAMPLE_PROFILE, 'kn', 'polite');
assert.ok(knNudge.message.includes('ನಮಸ್ಕಾರ'));

// 16. Khata <-> WhatsApp Same-Order Corroboration (prevent double-counting cash orders logged in both places!)
const khataWaRes = reconcileTransactions(
  [
    {
      tx_id: 'KW_KHATA',
      source_id: 'SRC_KHATA_01',
      source_type: 'KHATA_IMAGE',
      date: '2026-12-15',
      raw_counterparty: 'राहुल पाटील',
      canonical_latin_name: 'Rahul Patil',
      counterparty_masked: 'राहुल पाटील',
      raw_item_note: '20 thali x 70 cash',
      amount_inr: 1400,
      category: 'INFLOW_SETTLED',
      payment_channel: 'CASH',
      confidence: 0.94,
      needs_review: false,
    },
    {
      tx_id: 'KW_WA',
      source_id: 'SRC_WA_01',
      source_type: 'WHATSAPP_CHAT',
      date: '2026-12-15',
      raw_counterparty: 'Rahul Patil',
      canonical_latin_name: 'Rahul Patil',
      counterparty_masked: 'Rahul Patil (98XXXXXX12)',
      raw_item_note: '20 veg thali ₹1400',
      amount_inr: 1400,
      category: 'INFLOW_SETTLED',
      payment_channel: 'CASH',
      confidence: 0.96,
      needs_review: false,
    },
  ],
  SAMPLE_PROFILE
);
const kwWaActive = khataWaRes.transactions.find((t) => t.tx_id === 'KW_WA');
const kwKhataMerged = khataWaRes.transactions.find((t) => t.tx_id === 'KW_KHATA');
assert.equal(khataWaRes.metrics.verified_inflow_inr, 1400, 'Khata + WhatsApp same-day order must be counted once');
assert.equal(khataWaRes.metrics.duplicate_prevented_inr, 1400, 'Should record ₹1,400 double-counting prevented');
assert.equal(kwWaActive?.proof_tier, 'TIER_2_ORDER_BACKED', 'WhatsApp canonical row must keep Tier-2 Order-Backed proof');
assert.equal(kwWaActive?.linked_boxes.length, 2, 'Corroborated WhatsApp order must link both WhatsApp & Khata proofs');
assert.equal(kwKhataMerged?.reconciliation_status, 'CORROBORATED_MERGED', 'Khata duplicate row must mark CORROBORATED_MERGED');

// 17. Expanded 10 business categories + custom "Other" business label & NIC mapping
const salonProfile = { ...SAMPLE_PROFILE, category: 'beauty_salon' as const };
const salonPacket = buildPaperworkPacket(salonProfile, result.metrics, 'en');
assert.equal(salonPacket.udyam_nic_code, '96020', 'Beauty salon must map to NIC 96020');
assert.equal(formatBusinessCategoryLabel(salonProfile), 'Beauty Parlour & Salon');

const otherProfile = {
  ...SAMPLE_PROFILE,
  category: 'other' as const,
  custom_category_label: 'Stationery & Xerox',
};
const otherPacket = buildPaperworkPacket(otherProfile, result.metrics, 'en');
assert.equal(otherPacket.udyam_nic_code, '96098', 'Custom business must map safely to NIC 96098');
assert.ok(otherPacket.udyam_nic_description.includes('Stationery & Xerox'));
assert.equal(formatBusinessCategoryLabel(otherProfile), 'Stationery & Xerox');

console.log('✅ All deterministic neuro-symbolic engine tests passed!');
console.log({
  verified_inflow_inr: result.metrics.verified_inflow_inr,
  duplicate_prevented_inr: result.metrics.duplicate_prevented_inr,
  operating_expenses_inr: result.metrics.operating_expenses_inr,
  net_surplus_inr: result.metrics.net_surplus_inr,
  pending_udhaar_inr: result.metrics.pending_udhaar_inr,
  forensic_score: result.metrics.forensic_report.score,
  forensic_grade: result.metrics.forensic_report.grade,
  tier_1_pct: result.metrics.tier_1_pct,
  margin_leak_item: result.metrics.margin_leak?.item_label,
});
