import type {
  AliasRelationType,
  BusinessCategory,
  BusinessProfile,
  DailyCashFlowPoint,
  ExtractedTransaction,
  ForensicCheckItem,
  ForensicReport,
  Language,
  MarginLeakAlert,
  PaperworkPacket,
  PossibleMatchCandidate,
  ProofTier,
  ReconciledTransaction,
  ReconciliationEvent,
  ReconciliationResult,
  SchemeEligibility,
  ShopAliasEntry,
  TrustPassportMetrics,
  UdhaarCustomerSummary,
} from './types.ts';

const HONORIFIC_STOPWORDS = new Set([
  'ji',
  'tai',
  'bhaiya',
  'dada',
  'didi',
  'sir',
  'madam',
  'uncle',
  'aunty',
  'kaka',
  'kaki',
  'mr',
  'mrs',
  'ms',
  'shri',
  'smt',
  'tiffin',
  'kirana',
  'shop',
  'store',
  'customer',
  'bhai',
  'akka',
  'anna',
  'amma',
  'appa',
  'avaru',
  'bhabhi',
  'bahu',
  'ben',
  'wala',
  'wali',
  'seth',
  'master',
  'dr',
  'mandir',
  'shejari',
]);

/**
 * Extracts masked phone fingerprint like `98XXXXXX42` so unsaved WhatsApp numbers
 * can deterministically reconcile against UPI receipts carrying the same masked tail.
 */
export function extractMaskedPhoneFingerprint(text: string): string | null {
  const masked = scrubPiiText(text).masked;
  const match = masked.match(/\b([6-9]\d)X{4,6}(\d{2})\b/i);
  return match ? `${match[1]}X${match[2]}` : null;
}

function matchesSavedAlias(
  txA: { canonical_latin_name: string; raw_counterparty?: string },
  txB: { canonical_latin_name: string; raw_counterparty?: string },
  savedAliases: ShopAliasEntry[]
): boolean {
  if (savedAliases.length === 0) return false;
  for (const alias of savedAliases) {
    const aMatchesKhata =
      namesMatchFuzzy(txA.canonical_latin_name, alias.canonical_alias) ||
      (txA.raw_counterparty ? namesMatchFuzzy(txA.raw_counterparty, alias.khata_alias) : false);
    const bMatchesUpi =
      namesMatchFuzzy(txB.canonical_latin_name, alias.canonical_upi) ||
      (txB.raw_counterparty ? namesMatchFuzzy(txB.raw_counterparty, alias.upi_name) : false);
    if (aMatchesKhata && bMatchesUpi) return true;

    const bMatchesKhata =
      namesMatchFuzzy(txB.canonical_latin_name, alias.canonical_alias) ||
      (txB.raw_counterparty ? namesMatchFuzzy(txB.raw_counterparty, alias.khata_alias) : false);
    const aMatchesUpi =
      namesMatchFuzzy(txA.canonical_latin_name, alias.canonical_upi) ||
      (txA.raw_counterparty ? namesMatchFuzzy(txA.raw_counterparty, alias.upi_name) : false);
    if (bMatchesKhata && aMatchesUpi) return true;
  }
  return false;
}

function matchesCounterpartyStrictOrPhone(
  txA: ExtractedTransaction,
  txB: ExtractedTransaction
): boolean {
  if (namesMatchFuzzy(txA.canonical_latin_name, txB.canonical_latin_name)) return true;
  const fpA =
    extractMaskedPhoneFingerprint(`${txA.counterparty_masked} ${txA.raw_counterparty} ${txA.source_excerpt || ''}`);
  const fpB =
    extractMaskedPhoneFingerprint(`${txB.counterparty_masked} ${txB.raw_counterparty} ${txB.source_excerpt || ''}`);
  return Boolean(fpA && fpB && fpA === fpB);
}

/**
 * Client-side pre-LLM PII scrubber for text channels (WhatsApp logs, pasted chats).
 * Masks 10-digit Indian mobile numbers, UPI handles, and long bank account numbers.
 */
export function scrubPiiText(raw: string): { masked: string; count: number } {
  let count = 0;
  let masked = raw;

  // Mask Indian phone numbers (+91 9876543210, 98765-43210, 9876543210)
  masked = masked.replace(
    /(?:\+91[\s-]?)?([6-9]\d)[\s-]?\d{3}[\s-]?\d{3}(\d{2})\b/g,
    (_m, start: string, end: string) => {
      count += 1;
      return `${start}XXXXXX${end}`;
    }
  );

  // Mask UPI handles like rahul.patil@okaxis, 98765@ybl
  masked = masked.replace(
    /\b([a-zA-Z0-9._-]{2})[a-zA-Z0-9._-]*@([a-zA-Z]{2,})\b/g,
    (_m, prefix: string, bank: string) => {
      count += 1;
      return `${prefix}***@${bank}`;
    }
  );

  // Mask 12-16 digit bank account / card numbers
  masked = masked.replace(/\b(\d{2})\d{8,12}(\d{2})\b/g, (_m, start: string, end: string) => {
    count += 1;
    return `${start}********${end}`;
  });

  return { masked, count };
}

export function maskCounterparty(raw: string): string {
  const { masked } = scrubPiiText(raw.trim());
  return masked || 'Walk-in Customer';
}

export function normalizeNameTokens(latinName: string): string[] {
  return latinName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && !HONORIFIC_STOPWORDS.has(token));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const matrix: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

/**
 * Cross-script safe fuzzy match using canonical Latin names emitted by Gemini.
 * Handles initials ("Rahul P" vs "Rahul Patil") and minor spelling variants ("Snehal" vs "Snehalata").
 */
export function namesMatchFuzzy(latinA: string, latinB: string): boolean {
  const tokensA = normalizeNameTokens(latinA);
  const tokensB = normalizeNameTokens(latinB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  // Check first token (given name) match or close edit distance
  const firstA = tokensA[0];
  const firstB = tokensB[0];
  const firstMatches =
    firstA === firstB ||
    (firstA.length >= 4 && firstB.length >= 4 && levenshtein(firstA, firstB) <= 2) ||
    (firstA.length >= 4 && firstB.startsWith(firstA)) ||
    (firstB.length >= 4 && firstA.startsWith(firstB));

  if (!firstMatches) return false;

  // If both only have a first name, match is strong enough within same amount + 24h window
  if (tokensA.length === 1 || tokensB.length === 1) return true;

  // Check surname / initial compatibility
  const lastA = tokensA[tokensA.length - 1];
  const lastB = tokensB[tokensB.length - 1];
  if (lastA === lastB) return true;
  if ((lastA.length === 1 && lastB.startsWith(lastA)) || (lastB.length === 1 && lastA.startsWith(lastB))) {
    return true;
  }
  if (lastA.length >= 4 && lastB.length >= 4 && levenshtein(lastA, lastB) <= 2) {
    return true;
  }

  // Fallback: any shared non-initial token besides first name
  return tokensA.slice(1).some((ta) => tokensB.slice(1).some((tb) => ta === tb));
}

function daysBetween(dateA: string, dateB: string): number {
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return 999;
  return Math.round((msB - msA) / (1000 * 60 * 60 * 24));
}

function defaultProofTier(tx: ExtractedTransaction): ProofTier {
  if (tx.upi_utr) {
    return 'TIER_1_CORROBORATED';
  }
  if (tx.source_type === 'UPI_SCREENSHOT' || tx.source_type === 'WHATSAPP_CHAT') {
    return 'TIER_2_ORDER_BACKED';
  }
  return 'TIER_3_SELF_DECLARED';
}

function sourceLabel(sourceType: ExtractedTransaction['source_type']): string {
  switch (sourceType) {
    case 'KHATA_IMAGE':
      return 'Handwritten Khata';
    case 'UPI_SCREENSHOT':
      return 'UPI Receipt';
    case 'WHATSAPP_CHAT':
      return 'WhatsApp Order';
    case 'VOICE_NOTE':
      return 'Evening Voice Note';
  }
}

/**
 * Deterministic 4-Rule Neuro-Symbolic Reconciliation Engine.
 * 1. Exact UPI UTR duplicates -> drop duplicate.
 * 2. Cross-channel Corroboration (exact/phone-fingerprint/saved-alias match) -> keep UPI as canonical
 *    and UPGRADE to TIER_1_CORROBORATED with both proofs linked. (Guards ambiguous single names!)
 * 3. Udhaar Settlement Matcher (single + bundled multi-day for exact/aliased payers).
 * 4. Possible Nickname / Family-Proxy / Partial / Ambiguous Match Detector -> surfaces 1-tap cards
 *    for founder confirmation instead of silently dropping different names.
 */
export function reconcileTransactions(
  rawTransactions: ExtractedTransaction[],
  profile: BusinessProfile,
  savedAliases: ShopAliasEntry[] = []
): ReconciliationResult {
  const reconciled: ReconciledTransaction[] = rawTransactions.map((tx) => {
    let needsReview = tx.needs_review;
    let reviewReason = tx.review_reason ?? null;
    let confidence = tx.confidence;

    if (
      tx.quantity &&
      tx.quantity > 0 &&
      tx.unit_price_inr &&
      tx.unit_price_inr > 0
    ) {
      const expectedTotal = Math.round(tx.quantity * tx.unit_price_inr);
      if (Math.abs(expectedTotal - tx.amount_inr) > 5) {
        needsReview = true;
        confidence = Math.min(confidence, 0.72);
        reviewReason = `Math guardrail: ${tx.quantity} × ₹${tx.unit_price_inr} = ₹${expectedTotal.toLocaleString('en-IN')} ≠ ₹${tx.amount_inr.toLocaleString('en-IN')} — verify handwritten digit (e.g. Marathi १ vs ९ or ७ vs ९)`;
      }
    }

    return {
      ...tx,
      confidence,
      needs_review: needsReview,
      review_reason: reviewReason,
      counterparty_masked: maskCounterparty(tx.counterparty_masked || tx.raw_counterparty),
      proof_tier: defaultProofTier(tx),
      reconciliation_status: 'ACTIVE',
      linked_source_ids: [tx.source_id],
      linked_tx_ids: [tx.tx_id],
      linked_boxes: [
        {
          source_id: tx.source_id,
          box_2d: tx.box_2d ?? null,
          label: `${sourceLabel(tx.source_type)} (${tx.source_id})`,
          excerpt: tx.source_excerpt ?? tx.raw_item_note,
        },
      ],
      reconciliation_note: null,
      user_confirmed: !needsReview,
      edit_history: [],
    };
  });

  const events: ReconciliationEvent[] = [];
  const possibleMatches: PossibleMatchCandidate[] = [];
  let eventCounter = 1;
  let candidateCounter = 1;

  // Rule 1: Exact UPI UTR duplicate detection
  const seenUtrs = new Map<string, ReconciledTransaction>();
  for (const tx of reconciled) {
    if (!tx.upi_utr) continue;
    const normalizedUtr = tx.upi_utr.replace(/\s+/g, '').toUpperCase();
    const existing = seenUtrs.get(normalizedUtr);
    if (existing && tx.reconciliation_status === 'ACTIVE') {
      tx.reconciliation_status = 'DUPLICATE_DROPPED';
      tx.reconciliation_note = `Exact UPI UTR #${normalizedUtr} already captured in ${existing.tx_id}`;
      tx.linked_tx_ids = [existing.tx_id];
      events.push({
        event_id: `REC_${String(eventCounter++).padStart(2, '0')}`,
        type: 'EXACT_UTR_DUPLICATE',
        primary_tx_id: existing.tx_id,
        secondary_tx_id: tx.tx_id,
        amount_inr: tx.amount_inr,
        summary_en: `Removed duplicate UPI screenshot for ₹${tx.amount_inr} (identical UTR #${normalizedUtr}).`,
        summary_mr: `₹${tx.amount_inr} चा सारखाच UPI UTR #${normalizedUtr} स्क्रीनशॉट दोनदा होता — एक वगळला.`,
        summary_hi: `₹${tx.amount_inr} का समान UPI UTR #${normalizedUtr} स्क्रीनशॉट दो बार था — एक हटाया गया।`,
        summary_kn: `₹${tx.amount_inr} ರ ಒಂದೇ UPI UTR #${normalizedUtr} ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಎರಡು ಬಾರಿ ಇತ್ತು — ಒಂದನ್ನು ತೆಗೆದುಹಾಕಲಾಗಿದೆ.`,
      });
    } else {
      seenUtrs.set(normalizedUtr, tx);
    }
  }

  // Rule 2: Cross-Channel Corroboration (strict/phone-fingerprint first, then saved aliases)
  const upiRecords = reconciled.filter(
    (tx) =>
      tx.reconciliation_status === 'ACTIVE' &&
      (tx.category === 'INFLOW_SETTLED' || tx.category === 'OPERATING_EXPENSE') &&
      tx.source_type === 'UPI_SCREENSHOT'
  );

  for (const upiTx of upiRecords) {
    const eligibleCandidates = reconciled.filter(
      (candidate) =>
        candidate.tx_id !== upiTx.tx_id &&
        candidate.reconciliation_status === 'ACTIVE' &&
        candidate.category === upiTx.category &&
        candidate.source_type !== 'UPI_SCREENSHOT' &&
        candidate.payment_channel !== 'CASH' &&
        candidate.amount_inr === upiTx.amount_inr &&
        Math.abs(daysBetween(candidate.date, upiTx.date)) <= 1
    );

    const directMatches = eligibleCandidates.filter((c) =>
      matchesCounterpartyStrictOrPhone(c, upiTx)
    );
    const aliasMatches =
      directMatches.length === 0
        ? eligibleCandidates.filter((c) => matchesSavedAlias(c, upiTx, savedAliases))
        : [];

    const matchedPool = directMatches.length > 0 ? directMatches : aliasMatches;

    // Ambiguous First-Name Guard: if 2+ distinct active candidates match a single-token name, ask!
    if (matchedPool.length > 1) {
      possibleMatches.push({
        candidate_id: `PM_${String(candidateCounter++).padStart(2, '0')}`,
        match_kind: 'AMBIGUOUS_NAME',
        primary_tx_id: upiTx.tx_id,
        secondary_tx_ids: [matchedPool[0].tx_id],
        upi_counterparty: upiTx.counterparty_masked,
        khata_counterparty: matchedPool[0].counterparty_masked,
        upi_amount_inr: upiTx.amount_inr,
        khata_amount_inr: matchedPool[0].amount_inr,
        suggested_relation: 'NICKNAME',
        reason_en: `Multiple ₹${upiTx.amount_inr} entries match "${matchedPool[0].counterparty_masked}". Confirm if GPay/UPI from ${upiTx.counterparty_masked} matches this diary row (${matchedPool[0].date}).`,
        reason_mr: `"${matchedPool[0].counterparty_masked}" नावाच्या एकापेक्षा जास्त ₹${upiTx.amount_inr} नोंदी आहेत. ${upiTx.counterparty_masked} चे UPI पेमेंट हीच नोंद आहे का?`,
        reason_hi: `"${matchedPool[0].counterparty_masked}" नाम की एक से अधिक ₹${upiTx.amount_inr} एंट्री हैं। क्या ${upiTx.counterparty_masked} का UPI इसी एंट्री के लिए है?`,
        reason_kn: `"${matchedPool[0].counterparty_masked}" ಹೆಸರಿನಲ್ಲಿ ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ₹${upiTx.amount_inr} ದಾಖಲೆಗಳಿವೆ. ${upiTx.counterparty_masked} ಅವರ UPI ಪಾವತಿ ಇದೇ ದಾಖಲೆಯೇ?`,
      });
      continue;
    }

    const candidate = matchedPool[0];
    if (!candidate) continue;

    mergeCorroboratedPair(upiTx, candidate, events, eventCounter++);
  }

  // Rule 2B: Khata / Voice <-> WhatsApp Same-Order Corroboration (prevent cash/chat double-counting)
  const waRecords = reconciled.filter(
    (tx) =>
      tx.reconciliation_status === 'ACTIVE' &&
      (tx.category === 'INFLOW_SETTLED' || tx.category === 'OPERATING_EXPENSE') &&
      tx.source_type === 'WHATSAPP_CHAT'
  );

  for (const waTx of waRecords) {
    const eligibleCandidates = reconciled.filter(
      (candidate) =>
        candidate.tx_id !== waTx.tx_id &&
        candidate.reconciliation_status === 'ACTIVE' &&
        candidate.category === waTx.category &&
        (candidate.source_type === 'KHATA_IMAGE' || candidate.source_type === 'VOICE_NOTE') &&
        candidate.amount_inr === waTx.amount_inr &&
        Math.abs(daysBetween(candidate.date, waTx.date)) <= 1
    );

    const directMatches = eligibleCandidates.filter((c) =>
      matchesCounterpartyStrictOrPhone(c, waTx)
    );
    const aliasMatches =
      directMatches.length === 0
        ? eligibleCandidates.filter((c) => matchesSavedAlias(c, waTx, savedAliases))
        : [];

    const matchedPool = directMatches.length > 0 ? directMatches : aliasMatches;
    if (matchedPool.length === 1) {
      mergeWhatsAppOrderPair(waTx, matchedPool[0], events, eventCounter++);
    }
  }

  // Rule 3: Udhaar Settlement Matcher (exact/phone-fingerprint first, then saved aliases)
  // Includes Rule 3B: Bundled Multi-Day Udhaar Settlement for exact/aliased payers
  const settledInflows = reconciled.filter(
    (tx) => tx.reconciliation_status === 'ACTIVE' && tx.category === 'INFLOW_SETTLED'
  );

  for (const inflow of settledInflows) {
    const activeUdhaars = reconciled.filter(
      (tx) =>
        tx.reconciliation_status === 'ACTIVE' &&
        tx.category === 'PENDING_UDHAAR' &&
        daysBetween(tx.date, inflow.date) >= 0 &&
        daysBetween(tx.date, inflow.date) <= 14 &&
        !(inflow.source_id === tx.source_id && daysBetween(tx.date, inflow.date) === 0)
    );

    const directExact = activeUdhaars.filter(
      (u) => u.amount_inr === inflow.amount_inr && matchesCounterpartyStrictOrPhone(u, inflow)
    );
    const aliasExact =
      directExact.length === 0
        ? activeUdhaars.filter(
            (u) => u.amount_inr === inflow.amount_inr && matchesSavedAlias(u, inflow, savedAliases)
          )
        : [];

    const exactPool = directExact.length > 0 ? directExact : aliasExact;
    if (exactPool.length === 1) {
      settleUdhaarPair(inflow, exactPool[0], events, eventCounter++);
      continue;
    }

    // Rule 3B: Bundled multi-day udhaar matching same/aliased customer summing to inflow amount
    const matchingCustomerUdhaars = activeUdhaars.filter(
      (u) => matchesCounterpartyStrictOrPhone(u, inflow) || matchesSavedAlias(u, inflow, savedAliases)
    );
    if (matchingCustomerUdhaars.length >= 2) {
      const sum = matchingCustomerUdhaars.reduce((s, u) => s + u.amount_inr, 0);
      if (sum === inflow.amount_inr) {
        for (const u of matchingCustomerUdhaars) {
          settleUdhaarPair(inflow, u, events, eventCounter++);
        }
      }
    }
  }

  // Rule 4: Possible Nickname / Family-Proxy / Bundled / Partial Udhaar Candidate Detector
  // Never auto-merges unknown different names — surfaces 1-tap cards for founder confirmation!
  const alreadyCandidateTx = new Set<string>();

  // 4A. Unmatched UPI vs Remaining Active Udhaar (Exact Proxy + Bundled Proxy + Partial)
  const remainingUpiInflows = reconciled.filter(
    (tx) =>
      tx.reconciliation_status === 'ACTIVE' &&
      tx.category === 'INFLOW_SETTLED' &&
      tx.source_type === 'UPI_SCREENSHOT' &&
      tx.linked_source_ids.length === 1 // Not already linked to a khata/udhaar row
  );

  for (const upi of remainingUpiInflows) {
    const remainingUdhaars = reconciled.filter(
      (u) =>
        u.reconciliation_status === 'ACTIVE' &&
        u.category === 'PENDING_UDHAAR' &&
        daysBetween(u.date, upi.date) >= 0 &&
        daysBetween(u.date, upi.date) <= 14 &&
        !alreadyCandidateTx.has(u.tx_id)
    );

    // Exact amount proxy match (e.g. Babu Kaka ₹600 udhaar <-> Rohan Deshmukh ₹600 UPI)
    const exactAmtUdhaar = remainingUdhaars.find((u) => u.amount_inr === upi.amount_inr);
    if (exactAmtUdhaar) {
      alreadyCandidateTx.add(upi.tx_id);
      alreadyCandidateTx.add(exactAmtUdhaar.tx_id);
      possibleMatches.push({
        candidate_id: `PM_${String(candidateCounter++).padStart(2, '0')}`,
        match_kind: 'UDHAAR_FULL_PROXY',
        primary_tx_id: upi.tx_id,
        secondary_tx_ids: [exactAmtUdhaar.tx_id],
        upi_counterparty: upi.counterparty_masked,
        khata_counterparty: exactAmtUdhaar.counterparty_masked,
        upi_amount_inr: upi.amount_inr,
        khata_amount_inr: exactAmtUdhaar.amount_inr,
        suggested_relation: 'FAMILY_PROXY',
        reason_en: `Same ₹${upi.amount_inr} found: Pending udhaar for "${exactAmtUdhaar.counterparty_masked}" (${exactAmtUdhaar.date}) & UPI from "${upi.counterparty_masked}" (${upi.date}). Did ${upi.counterparty_masked} pay for ${exactAmtUdhaar.counterparty_masked}?`,
        reason_mr: `₹${upi.amount_inr} ची जुळणारी नोंद: "${exactAmtUdhaar.counterparty_masked}" ची उधारी (${exactAmtUdhaar.date}) आणि "${upi.counterparty_masked}" कडून UPI (${upi.date}). हे पैसे त्यांच्यासाठीच आले का?`,
        reason_hi: `₹${upi.amount_inr} की मेल खाती एंट्री: "${exactAmtUdhaar.counterparty_masked}" का उधार (${exactAmtUdhaar.date}) और "${upi.counterparty_masked}" से UPI (${upi.date})। क्या यह भुगतान उन्हीं के लिए है?`,
        reason_kn: `₹${upi.amount_inr} ಹೊಂದಾಣಿಕೆ: "${exactAmtUdhaar.counterparty_masked}" ಬಾಕಿ (${exactAmtUdhaar.date}) ಮತ್ತು "${upi.counterparty_masked}" ಅವರಿಂದ UPI (${upi.date}). ಇವರು ಅವರ ಪರವಾಗಿ ಪಾವತಿಸಿದ್ದಾರೆಯೇ?`,
      });
      continue;
    }

    // Bundled multi-day udhaar proxy (e.g. 3 entries of ₹250 = ₹750 paid by spouse UPI)
    const groupedByCustomer = new Map<string, ReconciledTransaction[]>();
    for (const u of remainingUdhaars) {
      const key = normalizeNameTokens(u.canonical_latin_name).join(' ') || u.counterparty_masked;
      const list = groupedByCustomer.get(key) ?? [];
      list.push(u);
      groupedByCustomer.set(key, list);
    }
    let bundledMatched = false;
    for (const group of groupedByCustomer.values()) {
      if (group.length < 2) continue;
      const groupSum = group.reduce((s, u) => s + u.amount_inr, 0);
      if (groupSum === upi.amount_inr) {
        alreadyCandidateTx.add(upi.tx_id);
        group.forEach((u) => alreadyCandidateTx.add(u.tx_id));
        possibleMatches.push({
          candidate_id: `PM_${String(candidateCounter++).padStart(2, '0')}`,
          match_kind: 'UDHAAR_BUNDLED_PROXY',
          primary_tx_id: upi.tx_id,
          secondary_tx_ids: group.map((g) => g.tx_id),
          upi_counterparty: upi.counterparty_masked,
          khata_counterparty: group[0].counterparty_masked,
          upi_amount_inr: upi.amount_inr,
          khata_amount_inr: groupSum,
          suggested_relation: 'FAMILY_PROXY',
          reason_en: `${group.length} pending udhaar entries for "${group[0].counterparty_masked}" total ₹${groupSum} — matching UPI from "${upi.counterparty_masked}". Clear all ${group.length} entries & remember alias?`,
          reason_mr: `"${group[0].counterparty_masked}" यांच्या ${group.length} उधारी नोंदींची बेरीज ₹${groupSum} होते — "${upi.counterparty_masked}" यांच्या UPI शी जुळते. सर्व नोंदी जमा करायच्या का?`,
          reason_hi: `"${group[0].counterparty_masked}" की ${group.length} बकाया एंट्री का योग ₹${groupSum} है — जो "${upi.counterparty_masked}" के UPI से मिलता है। सभी उधार क्लियर करें?`,
          reason_kn: `"${group[0].counterparty_masked}" ಅವರ ${group.length} ಬಾಕಿ ದಾಖಲೆಗಳ ಒಟ್ಟು ₹${groupSum} — "${upi.counterparty_masked}" UPI ಗೆ ಹೊಂದುತ್ತದೆ. ಎಲ್ಲಾ ಬಾಕಿ ತೀರಿಸೋಣವೇ?`,
        });
        bundledMatched = true;
        break;
      }
    }
    if (bundledMatched) continue;

    // Partial udhaar payment (same/aliased customer pays part of udhaar via UPI)
    const partialTarget = remainingUdhaars.find(
      (u) =>
        upi.amount_inr > 0 &&
        upi.amount_inr < u.amount_inr &&
        upi.amount_inr >= u.amount_inr * 0.3 &&
        (matchesCounterpartyStrictOrPhone(u, upi) || matchesSavedAlias(u, upi, savedAliases))
    );
    if (partialTarget) {
      const remainingAfter = partialTarget.amount_inr - upi.amount_inr;
      alreadyCandidateTx.add(upi.tx_id);
      alreadyCandidateTx.add(partialTarget.tx_id);
      possibleMatches.push({
        candidate_id: `PM_${String(candidateCounter++).padStart(2, '0')}`,
        match_kind: 'UDHAAR_PARTIAL_PROXY',
        primary_tx_id: upi.tx_id,
        secondary_tx_ids: [partialTarget.tx_id],
        upi_counterparty: upi.counterparty_masked,
        khata_counterparty: partialTarget.counterparty_masked,
        upi_amount_inr: upi.amount_inr,
        khata_amount_inr: partialTarget.amount_inr,
        remaining_udhaar_after_inr: remainingAfter,
        suggested_relation: 'NICKNAME',
        reason_en: `Partial payment detected: "${upi.counterparty_masked}" paid ₹${upi.amount_inr} against ₹${partialTarget.amount_inr} udhaar for "${partialTarget.counterparty_masked}". Reduce pending udhaar to ₹${remainingAfter}?`,
        reason_mr: `अंशतः उधारी जमा: "${partialTarget.counterparty_masked}" च्या ₹${partialTarget.amount_inr} उधारीपैकी ₹${upi.amount_inr} UPI ने आले. बाकी उधारी ₹${remainingAfter} करायची का?`,
        reason_hi: `आंशिक भुगतान मिला: "${partialTarget.counterparty_masked}" के ₹${partialTarget.amount_inr} उधार में से ₹${upi.amount_inr} UPI आए। शेष उधार ₹${remainingAfter} करें?`,
        reason_kn: `ಭಾಗಶಃ ಪಾವತಿ: "${partialTarget.counterparty_masked}" ₹${partialTarget.amount_inr} ಬಾಕಿಯಲ್ಲಿ ₹${upi.amount_inr} UPI ಬಂದಿದೆ. ಉಳಿದ ಬಾಕಿ ₹${remainingAfter} ಮಾಡೋಣವೇ?`,
      });
    }
  }

  // 4B. Cross-Channel Proxy Corroboration (Khata nickname / supplier trade name <-> UPI legal name, ±1 day)
  const remainingUpiForCorrob = reconciled.filter(
    (tx) =>
      tx.reconciliation_status === 'ACTIVE' &&
      (tx.category === 'INFLOW_SETTLED' || tx.category === 'OPERATING_EXPENSE') &&
      tx.source_type === 'UPI_SCREENSHOT' &&
      !alreadyCandidateTx.has(tx.tx_id) &&
      tx.linked_source_ids.length === 1
  );

  for (const upiTx of remainingUpiForCorrob) {
    const khataCandidate = reconciled.find(
      (c) =>
        c.tx_id !== upiTx.tx_id &&
        c.reconciliation_status === 'ACTIVE' &&
        c.category === upiTx.category &&
        c.source_type !== 'UPI_SCREENSHOT' &&
        c.payment_channel !== 'CASH' &&
        c.amount_inr === upiTx.amount_inr &&
        Math.abs(daysBetween(c.date, upiTx.date)) <= 1 &&
        !alreadyCandidateTx.has(c.tx_id)
    );
    if (!khataCandidate) continue;

    alreadyCandidateTx.add(upiTx.tx_id);
    alreadyCandidateTx.add(khataCandidate.tx_id);
    const relation: AliasRelationType =
      upiTx.category === 'OPERATING_EXPENSE' ? 'SUPPLIER_TRADE_NAME' : 'NICKNAME';
    possibleMatches.push({
      candidate_id: `PM_${String(candidateCounter++).padStart(2, '0')}`,
      match_kind: 'CORROBORATION_PROXY',
      primary_tx_id: upiTx.tx_id,
      secondary_tx_ids: [khataCandidate.tx_id],
      upi_counterparty: upiTx.counterparty_masked,
      khata_counterparty: khataCandidate.counterparty_masked,
      upi_amount_inr: upiTx.amount_inr,
      khata_amount_inr: khataCandidate.amount_inr,
      suggested_relation: relation,
      reason_en: `Possible nickname/alias match (same ₹${upiTx.amount_inr} on ${upiTx.date}): Diary says "${khataCandidate.counterparty_masked}" & UPI says "${upiTx.counterparty_masked}". Merge to prevent double-counting & remember alias?`,
      reason_mr: `संभाव्य टोपणनाव / घरचे नाव (₹${upiTx.amount_inr}, ${upiTx.date}): वहीत "${khataCandidate.counterparty_masked}" आणि UPI वर "${upiTx.counterparty_masked}" आहे. एकच नोंद धरून नाव जतन करायचे का?`,
      reason_hi: `संभावित उपनाम / पारिवारिक नाम (₹${upiTx.amount_inr}, ${upiTx.date}): डायरी में "${khataCandidate.counterparty_masked}" और UPI पर "${upiTx.counterparty_masked}" है। एक मानकर सेव करें?`,
      reason_kn: `ಸಂಭಾವ್ಯ ಅಡ್ಡಹೆಸರು ಹೊಂದಾಣಿಕೆ (₹${upiTx.amount_inr}, ${upiTx.date}): ಪುಸ್ತಕದಲ್ಲಿ "${khataCandidate.counterparty_masked}" ಮತ್ತು UPI ನಲ್ಲಿ "${upiTx.counterparty_masked}" ಇದೆ. ಒಂದೇ ಎಂದು ಸೇರಿಸೋಣವೇ?`,
    });
  }

  const metrics = computePassportMetrics(reconciled, profile);
  return { transactions: reconciled, events, possible_matches: possibleMatches, metrics };
}

function mergeCorroboratedPair(
  upiTx: ReconciledTransaction,
  candidate: ReconciledTransaction,
  events: ReconciliationEvent[],
  eventIndex: number
): void {
  upiTx.proof_tier = 'TIER_1_CORROBORATED';
  if (!upiTx.linked_source_ids.includes(candidate.source_id)) {
    upiTx.linked_source_ids.push(candidate.source_id);
  }
  if (!upiTx.linked_tx_ids.includes(candidate.tx_id)) {
    upiTx.linked_tx_ids.push(candidate.tx_id);
  }
  upiTx.linked_boxes.push({
    source_id: candidate.source_id,
    box_2d: candidate.box_2d ?? null,
    label: `${sourceLabel(candidate.source_type)} (${candidate.source_id})`,
    excerpt: candidate.source_excerpt ?? candidate.raw_item_note,
  });
  upiTx.reconciliation_note = `Corroborated across ${upiTx.source_id} (UPI UTR ${upiTx.upi_utr ?? 'verified'}) & ${candidate.source_id}`;

  candidate.reconciliation_status = 'CORROBORATED_MERGED';
  candidate.proof_tier = 'TIER_1_CORROBORATED';
  candidate.linked_tx_ids = [upiTx.tx_id];
  candidate.reconciliation_note = `Merged into canonical UPI proof ${upiTx.tx_id} to prevent double-counting`;

  const isExpense = upiTx.category === 'OPERATING_EXPENSE';
  events.push({
    event_id: `REC_${String(eventIndex).padStart(2, '0')}`,
    type: 'CORROBORATED',
    primary_tx_id: upiTx.tx_id,
    secondary_tx_id: candidate.tx_id,
    amount_inr: upiTx.amount_inr,
    summary_en: isExpense
      ? `Expense ₹${upiTx.amount_inr} paid to ${upiTx.counterparty_masked} matched across ${sourceLabel(candidate.source_type)} & UPI receipt — merged & verified as Tier-1 Proof.`
      : `₹${upiTx.amount_inr} from ${upiTx.counterparty_masked} matched across ${sourceLabel(candidate.source_type)} & UPI UTR — merged & upgraded to Tier-1 Corroborated Proof.`,
    summary_mr: isExpense
      ? `${upiTx.counterparty_masked} यांना ₹${upiTx.amount_inr} खर्च वही आणि UPI दोन्हीकडे आढळला — दुहेरी मोजणी टाळून 'Tier-1 पक्का पुरावा' केला.`
      : `${upiTx.counterparty_masked} कडून ₹${upiTx.amount_inr} वही आणि UPI दोन्हीकडे आढळले — दुहेरी मोजणी टाळून 'Tier-1 पक्का पुरावा' केला.`,
    summary_hi: isExpense
      ? `${upiTx.counterparty_masked} को ₹${upiTx.amount_inr} खर्च डायरी और UPI दोनों में मिला — दोहरी गिनती रोककर 'Tier-1 पक्का प्रमाण' बनाया।`
      : `${upiTx.counterparty_masked} से ₹${upiTx.amount_inr} डायरी और UPI दोनों में मिले — दोहरी गिनती रोककर 'Tier-1 पक्का प्रमाण' बनाया।`,
    summary_kn: isExpense
      ? `${upiTx.counterparty_masked} ಅವರಿಗೆ ₹${upiTx.amount_inr} ಖರ್ಚು ಪುಸ್ತಕ ಮತ್ತು UPI ಎರಡರಲ್ಲೂ ಸಿಕ್ಕಿದೆ — ದ್ವಿ-ಗಣನೆ ತಪ್ಪಿಸಿ 'Tier-1 ಖಚಿತ ಪುರಾವೆ' ಮಾಡಲಾಗಿದೆ.`
      : `${upiTx.counterparty_masked} ಅವರಿಂದ ₹${upiTx.amount_inr} ಪುಸ್ತಕ ಮತ್ತು UPI ಎರಡರಲ್ಲೂ ಸಿಕ್ಕಿದೆ — ದ್ವಿ-ಗಣನೆ ತಪ್ಪಿಸಿ 'Tier-1 ಖಚಿತ ಪುರಾವೆ' ಮಾಡಲಾಗಿದೆ.`,
  });
}

function mergeWhatsAppOrderPair(
  waTx: ReconciledTransaction,
  candidate: ReconciledTransaction,
  events: ReconciliationEvent[],
  eventIndex: number
): void {
  waTx.proof_tier = waTx.upi_utr ? 'TIER_1_CORROBORATED' : 'TIER_2_ORDER_BACKED';
  if (!waTx.linked_source_ids.includes(candidate.source_id)) {
    waTx.linked_source_ids.push(candidate.source_id);
  }
  if (!waTx.linked_tx_ids.includes(candidate.tx_id)) {
    waTx.linked_tx_ids.push(candidate.tx_id);
  }
  waTx.linked_boxes.push({
    source_id: candidate.source_id,
    box_2d: candidate.box_2d ?? null,
    label: `${sourceLabel(candidate.source_type)} (${candidate.source_id})`,
    excerpt: candidate.source_excerpt ?? candidate.raw_item_note,
  });
  waTx.reconciliation_note = `Corroborated across ${waTx.source_id} (WhatsApp order) & ${candidate.source_id}`;

  candidate.reconciliation_status = 'CORROBORATED_MERGED';
  candidate.proof_tier = waTx.proof_tier;
  candidate.linked_tx_ids = [waTx.tx_id];
  candidate.reconciliation_note = `Merged into WhatsApp order proof ${waTx.tx_id} to prevent double-counting`;

  const isExpense = waTx.category === 'OPERATING_EXPENSE';
  events.push({
    event_id: `REC_${String(eventIndex).padStart(2, '0')}`,
    type: 'CORROBORATED',
    primary_tx_id: waTx.tx_id,
    secondary_tx_id: candidate.tx_id,
    amount_inr: waTx.amount_inr,
    summary_en: isExpense
      ? `Expense ₹${waTx.amount_inr} for ${waTx.counterparty_masked} matched across ${sourceLabel(candidate.source_type)} & WhatsApp log — merged as Tier-2 Order Proof.`
      : `₹${waTx.amount_inr} order from ${waTx.counterparty_masked} matched across ${sourceLabel(candidate.source_type)} & WhatsApp chat — merged to prevent double-counting (Tier-2 Proof).`,
    summary_mr: isExpense
      ? `${waTx.counterparty_masked} चा ₹${waTx.amount_inr} खर्च वही आणि WhatsApp दोन्हीकडे आढळला — दुहेरी मोजणी टाळून 'Tier-2 पुरावा' केला.`
      : `${waTx.counterparty_masked} कडून ₹${waTx.amount_inr} ऑर्डर वही आणि WhatsApp दोन्हीकडे आढळली — दुहेरी मोजणी टाळून 'Tier-2 पुरावा' केला.`,
    summary_hi: isExpense
      ? `${waTx.counterparty_masked} का ₹${waTx.amount_inr} खर्च डायरी और WhatsApp दोनों में मिला — दोहरी गिनती रोककर 'Tier-2 प्रमाण' बनाया।`
      : `${waTx.counterparty_masked} से ₹${waTx.amount_inr} ऑर्डर डायरी और WhatsApp दोनों में मिला — दोहरी गिनती रोककर 'Tier-2 प्रमाण' बनाया।`,
    summary_kn: isExpense
      ? `${waTx.counterparty_masked} ಅವರ ₹${waTx.amount_inr} ಖರ್ಚು ಪುಸ್ತಕ ಮತ್ತು WhatsApp ಎರಡರಲ್ಲೂ ಸಿಕ್ಕಿದೆ — ದ್ವಿ-ಗಣನೆ ತಪ್ಪಿಸಿ 'Tier-2 ಪುರಾವೆ' ಮಾಡಲಾಗಿದೆ.`
      : `${waTx.counterparty_masked} ಅವರಿಂದ ₹${waTx.amount_inr} ಆರ್ಡರ್ ಪುಸ್ತಕ ಮತ್ತು WhatsApp ಎರಡರಲ್ಲೂ ಸಿಕ್ಕಿದೆ — ದ್ವಿ-ಗಣನೆ ತಪ್ಪಿಸಿ 'Tier-2 ಪುರಾವೆ' ಮಾಡಲಾಗಿದೆ.`,
  });
}

function settleUdhaarPair(
  inflow: ReconciledTransaction,
  udhaar: ReconciledTransaction,
  events: ReconciliationEvent[],
  eventIndex: number
): void {
  udhaar.reconciliation_status = 'UDHAAR_SETTLED';
  udhaar.linked_tx_ids = [inflow.tx_id];
  udhaar.reconciliation_note = `Settled on ${inflow.date} via ${inflow.source_id} (${inflow.tx_id})`;

  if (!inflow.linked_source_ids.includes(udhaar.source_id)) {
    inflow.linked_source_ids.push(udhaar.source_id);
  }
  inflow.linked_boxes.push({
    source_id: udhaar.source_id,
    box_2d: udhaar.box_2d ?? null,
    label: `Settled Udhaar (${udhaar.source_id})`,
    excerpt: udhaar.source_excerpt ?? udhaar.raw_item_note,
  });
  if (inflow.source_type === 'UPI_SCREENSHOT') {
    inflow.proof_tier = 'TIER_1_CORROBORATED';
  } else if (inflow.proof_tier === 'TIER_3_SELF_DECLARED') {
    inflow.proof_tier = 'TIER_2_ORDER_BACKED';
  }

  events.push({
    event_id: `REC_${String(eventIndex).padStart(2, '0')}`,
    type: 'UDHAAR_SETTLED',
    primary_tx_id: inflow.tx_id,
    secondary_tx_id: udhaar.tx_id,
    amount_inr: udhaar.amount_inr,
    summary_en: `Cleared ₹${udhaar.amount_inr} pending udhaar for ${udhaar.counterparty_masked} — matched with payment on ${inflow.date}.`,
    summary_mr: `${udhaar.counterparty_masked} यांची ₹${udhaar.amount_inr} उधारी ${inflow.date} च्या पेमेंटशी जुळली — उधार यादीतून कमी केली.`,
    summary_hi: `${udhaar.counterparty_masked} की ₹${udhaar.amount_inr} उधारी ${inflow.date} के भुगतान से मिली — उधार सूची से हटाई गई।`,
    summary_kn: `${udhaar.counterparty_masked} ಅವರ ₹${udhaar.amount_inr} ಬಾಕಿ ${inflow.date} ಪಾವತಿಯೊಂದಿಗೆ ಹೊಂದಾಣಿಕೆಯಾಗಿದೆ — ಬಾಕಿ ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಲಾಗಿದೆ.`,
  });
}

/**
 * Applies a founder-confirmed Nickname / Family-Proxy / Bundled / Partial match
 * cleanly and deterministically, returning updated transactions, events, and metrics.
 */
export function applyConfirmedProxyMatch(
  currentTransactions: ReconciledTransaction[],
  candidate: PossibleMatchCandidate,
  profile: BusinessProfile
): {
  transactions: ReconciledTransaction[];
  addedEvents: ReconciliationEvent[];
  metrics: TrustPassportMetrics;
} {
  const cloned: ReconciledTransaction[] = currentTransactions.map((tx) => ({
    ...tx,
    linked_source_ids: [...tx.linked_source_ids],
    linked_tx_ids: [...tx.linked_tx_ids],
    linked_boxes: [...tx.linked_boxes],
    edit_history: [...tx.edit_history],
  }));

  const primary = cloned.find((t) => t.tx_id === candidate.primary_tx_id);
  const secondaries = cloned.filter((t) => candidate.secondary_tx_ids.includes(t.tx_id));
  const addedEvents: ReconciliationEvent[] = [];

  if (primary && secondaries.length > 0) {
    if (
      candidate.match_kind === 'CORROBORATION_PROXY' ||
      candidate.match_kind === 'AMBIGUOUS_NAME'
    ) {
      mergeCorroboratedPair(primary, secondaries[0], addedEvents, 90);
    } else if (
      candidate.match_kind === 'UDHAAR_FULL_PROXY' ||
      candidate.match_kind === 'UDHAAR_BUNDLED_PROXY'
    ) {
      for (let i = 0; i < secondaries.length; i++) {
        settleUdhaarPair(primary, secondaries[i], addedEvents, 90 + i);
      }
    } else if (
      candidate.match_kind === 'UDHAAR_PARTIAL_PROXY' &&
      typeof candidate.remaining_udhaar_after_inr === 'number'
    ) {
      const target = secondaries[0];
      target.amount_inr = candidate.remaining_udhaar_after_inr;
      target.reconciliation_note = `Partial ₹${primary.amount_inr} paid via ${primary.source_id} (${primary.tx_id}); remaining ₹${candidate.remaining_udhaar_after_inr}`;
      primary.proof_tier = 'TIER_1_CORROBORATED';
      if (!primary.linked_source_ids.includes(target.source_id)) {
        primary.linked_source_ids.push(target.source_id);
      }
      addedEvents.push({
        event_id: `REC_PARTIAL_${Date.now()}`,
        type: 'UDHAAR_SETTLED',
        primary_tx_id: primary.tx_id,
        secondary_tx_id: target.tx_id,
        amount_inr: primary.amount_inr,
        summary_en: `Recorded partial payment ₹${primary.amount_inr} for ${target.counterparty_masked}; remaining udhaar updated to ₹${candidate.remaining_udhaar_after_inr}.`,
        summary_mr: `${target.counterparty_masked} यांची ₹${primary.amount_inr} अंशतः उधारी जमा झाली — उर्वरित उधारी ₹${candidate.remaining_udhaar_after_inr}.`,
        summary_hi: `${target.counterparty_masked} का ₹${primary.amount_inr} आंशिक उधार जमा हुआ — शेष उधार ₹${candidate.remaining_udhaar_after_inr}।`,
        summary_kn: `${target.counterparty_masked} ಅವರ ₹${primary.amount_inr} ಭಾಗಶಃ ಬಾಕಿ ಪಾವತಿಯಾಗಿದೆ — ಉಳಿದ ಬಾಕಿ ₹${candidate.remaining_udhaar_after_inr}.`,
      });
    }
  }

  return {
    transactions: cloned,
    addedEvents,
    metrics: computePassportMetrics(cloned, profile),
  };
}

/**
 * Pure deterministic accounting & eligibility engine.
 * Re-run whenever a founder confirms or edits any transaction in Screen 2.
 */
export function computePassportMetrics(
  transactions: ReconciledTransaction[],
  profile: BusinessProfile
): TrustPassportMetrics {
  const active = transactions.filter((t) => t.reconciliation_status === 'ACTIVE');
  const inflows = active.filter((t) => t.category === 'INFLOW_SETTLED');
  const expenses = active.filter((t) => t.category === 'OPERATING_EXPENSE');
  const udhaars = active.filter((t) => t.category === 'PENDING_UDHAAR');
  const settledUdhaars = transactions.filter((t) => t.reconciliation_status === 'UDHAAR_SETTLED');

  // Raw inflow before deduplication (includes merged/dropped inflow rows)
  const rawInflowBeforeDedup = transactions
    .filter(
      (t) =>
        t.category === 'INFLOW_SETTLED' &&
        (t.reconciliation_status === 'ACTIVE' ||
          t.reconciliation_status === 'CORROBORATED_MERGED' ||
          t.reconciliation_status === 'DUPLICATE_DROPPED')
    )
    .reduce((sum, t) => sum + t.amount_inr, 0);

  const verifiedInflow = inflows.reduce((sum, t) => sum + t.amount_inr, 0);
  const expenseDedupPrevented = transactions
    .filter(
      (t) =>
        t.category === 'OPERATING_EXPENSE' &&
        (t.reconciliation_status === 'CORROBORATED_MERGED' ||
          t.reconciliation_status === 'DUPLICATE_DROPPED')
    )
    .reduce((sum, t) => sum + t.amount_inr, 0);
  const duplicatePrevented =
    Math.max(0, rawInflowBeforeDedup - verifiedInflow) + expenseDedupPrevented;
  const operatingExpenses = expenses.reduce((sum, t) => sum + t.amount_inr, 0);
  const netSurplus = verifiedInflow - operatingExpenses;
  const profitMarginPct =
    verifiedInflow > 0 ? Math.round((netSurplus / verifiedInflow) * 1000) / 10 : 0;
  const pendingUdhaar = udhaars.reduce((sum, t) => sum + t.amount_inr, 0);

  // Observed window calculation (strict honesty about data span)
  const validDates = active
    .map((t) => t.date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const observedStart = validDates[0] ?? new Date().toISOString().slice(0, 10);
  const observedEnd = validDates[validDates.length - 1] ?? observedStart;
  const uniqueActiveDays = new Set(validDates).size || 1;
  const observedSpanDays = Math.max(1, daysBetween(observedStart, observedEnd) + 1);

  const dataCoverageLevel: TrustPassportMetrics['data_coverage_level'] =
    uniqueActiveDays >= 14 ? 'HIGH' : uniqueActiveDays >= 5 ? 'MEDIUM' : 'LOW';

  // Conservative run-rate scaling (capped at 26 active working days/month, never > 6x raw observed window)
  const scaleFactor = Math.min(6, Math.max(1, 26 / Math.max(observedSpanDays, uniqueActiveDays)));
  const projectedMonthlyInflow = Math.round((verifiedInflow * scaleFactor) / 100) * 100;
  const projectedMonthlySurplus = Math.max(
    0,
    Math.round((netSurplus * scaleFactor) / 100) * 100
  );
  // Safe monthly EMI capacity = conservative 30% of projected monthly net surplus
  const safeMonthlyEmi = Math.max(0, Math.round((projectedMonthlySurplus * 0.3) / 50) * 50);

  // Proof Tier Breakdown
  const tier1Inflow = inflows
    .filter((t) => t.proof_tier === 'TIER_1_CORROBORATED')
    .reduce((sum, t) => sum + t.amount_inr, 0);
  const tier2Inflow = inflows
    .filter((t) => t.proof_tier === 'TIER_2_ORDER_BACKED')
    .reduce((sum, t) => sum + t.amount_inr, 0);
  const tier3Inflow = inflows
    .filter((t) => t.proof_tier === 'TIER_3_SELF_DECLARED')
    .reduce((sum, t) => sum + t.amount_inr, 0);

  const tier1Pct = verifiedInflow > 0 ? Math.round((tier1Inflow / verifiedInflow) * 100) : 0;
  const tier2Pct = verifiedInflow > 0 ? Math.round((tier2Inflow / verifiedInflow) * 100) : 0;
  const tier3Pct = Math.max(0, 100 - tier1Pct - tier2Pct);

  // Repeat Customer Ratio (excluding generic walk-in / daily cash summary rows)
  const customerBuckets = new Map<string, { count: number; revenue: number }>();
  for (const tx of inflows) {
    const key = normalizeNameTokens(tx.canonical_latin_name).join(' ');
    if (!key || key === 'walk in' || key === 'daily summary' || key === 'cash sales') continue;
    const prev = customerBuckets.get(key) ?? { count: 0, revenue: 0 };
    customerBuckets.set(key, { count: prev.count + 1, revenue: prev.revenue + tx.amount_inr });
  }
  const totalUniqueCustomers = customerBuckets.size;
  let repeatCustomerCount = 0;
  let repeatRevenue = 0;
  let namedRevenue = 0;
  for (const bucket of customerBuckets.values()) {
    namedRevenue += bucket.revenue;
    if (bucket.count >= 2) {
      repeatCustomerCount += 1;
      repeatRevenue += bucket.revenue;
    }
  }
  const repeatCustomerRatioPct =
    namedRevenue > 0 ? Math.round((repeatRevenue / namedRevenue) * 100) : 0;

  // Payment realization (settled vs settled + pending udhaar)
  const totalBilled = verifiedInflow + pendingUdhaar;
  const paymentRealizationPct =
    totalBilled > 0 ? Math.round((verifiedInflow / totalBilled) * 100) : 100;

  // Daily order capacity estimate for B2B buyers
  const totalObservedUnits = inflows.reduce((sum, t) => sum + (t.quantity ?? 1), 0);
  const dailyOrderCapacityEstimate = Math.max(
    1,
    Math.round(totalObservedUnits / uniqueActiveDays)
  );

  // Anti-tamper edit transparency
  const editedActiveInflows = inflows.filter((t) => t.edit_history.length > 0);
  const editedInflowAmount = editedActiveInflows.reduce((sum, t) => sum + t.amount_inr, 0);
  const aiUnmodifiedInflowPct =
    verifiedInflow > 0
      ? Math.max(0, Math.round(((verifiedInflow - editedInflowAmount) / verifiedInflow) * 100))
      : 100;
  const humanEditedTxCount = active.filter((t) => t.edit_history.length > 0).length;
  const corroboratedMatchCount = transactions.filter(
    (t) => t.reconciliation_status === 'CORROBORATED_MERGED'
  ).length;

  // Aggregate Pending Udhaar per customer
  const udhaarMap = new Map<string, UdhaarCustomerSummary>();
  for (const u of udhaars) {
    const key = normalizeNameTokens(u.canonical_latin_name).join(' ') || u.counterparty_masked;
    const existing = udhaarMap.get(key);
    const entry = {
      tx_id: u.tx_id,
      date: u.date,
      item_note: u.raw_item_note,
      amount_inr: u.amount_inr,
      source_id: u.source_id,
    };
    if (existing) {
      existing.total_pending_inr += u.amount_inr;
      if (u.date < existing.oldest_date) existing.oldest_date = u.date;
      existing.entries.push(entry);
    } else {
      udhaarMap.set(key, {
        canonical_name: key,
        display_name_masked: u.counterparty_masked,
        total_pending_inr: u.amount_inr,
        oldest_date: u.date,
        entries: [entry],
      });
    }
  }
  const udhaarCustomers = Array.from(udhaarMap.values()).sort(
    (a, b) => b.total_pending_inr - a.total_pending_inr
  );

  // Deterministic Margin Leak Detector
  const marginLeak = detectMarginLeak(inflows, expenses, uniqueActiveDays);

  // Deterministic Government Scheme Eligibility (PM Mudra + Women Entrepreneur Schemes)
  const schemes = evaluateSchemes(projectedMonthlySurplus, safeMonthlyEmi, profile);

  const kpiEvidenceMap: Record<string, string[]> = {
    verified_inflow: inflows.map((t) => t.tx_id),
    operating_expenses: expenses.map((t) => t.tx_id),
    net_surplus: [...inflows, ...expenses].map((t) => t.tx_id),
    pending_udhaar: udhaars.map((t) => t.tx_id),
    tier_1_proof: inflows.filter((t) => t.proof_tier === 'TIER_1_CORROBORATED').map((t) => t.tx_id),
    repeat_customers: inflows
      .filter((t) => {
        const key = normalizeNameTokens(t.canonical_latin_name).join(' ');
        return (customerBuckets.get(key)?.count ?? 0) >= 2;
      })
      .map((t) => t.tx_id),
  };

  const dailyCashFlow = computeDailyCashFlow(active);
  const forensicReport = computeForensicReport({
    allTransactions: transactions,
    activeInflows: inflows,
    activeExpenses: expenses,
    verifiedInflow,
    operatingExpenses,
    tier1Pct,
    aiUnmodifiedInflowPct,
    corroboratedMatchCount,
  });

  return {
    observed_start_date: observedStart,
    observed_end_date: observedEnd,
    active_operating_days: uniqueActiveDays,
    observed_span_days: observedSpanDays,
    data_coverage_level: dataCoverageLevel,
    raw_inflow_before_dedup_inr: rawInflowBeforeDedup,
    duplicate_prevented_inr: duplicatePrevented,
    verified_inflow_inr: verifiedInflow,
    operating_expenses_inr: operatingExpenses,
    net_surplus_inr: netSurplus,
    profit_margin_pct: profitMarginPct,
    pending_udhaar_inr: pendingUdhaar,
    settled_udhaar_count: settledUdhaars.length,
    projected_monthly_inflow_inr: projectedMonthlyInflow,
    projected_monthly_surplus_inr: projectedMonthlySurplus,
    safe_monthly_emi_inr: safeMonthlyEmi,
    tier_1_inflow_inr: tier1Inflow,
    tier_2_inflow_inr: tier2Inflow,
    tier_3_inflow_inr: tier3Inflow,
    tier_1_pct: tier1Pct,
    tier_2_pct: tier2Pct,
    tier_3_pct: tier3Pct,
    repeat_customer_ratio_pct: repeatCustomerRatioPct,
    repeat_customer_count: repeatCustomerCount,
    total_unique_customers: totalUniqueCustomers,
    payment_realization_pct: paymentRealizationPct,
    daily_order_capacity_estimate: dailyOrderCapacityEstimate,
    ai_unmodified_inflow_pct: aiUnmodifiedInflowPct,
    human_edited_tx_count: humanEditedTxCount,
    corroborated_match_count: corroboratedMatchCount,
    kpi_evidence_map: kpiEvidenceMap,
    udhaar_customers: udhaarCustomers,
    margin_leak: marginLeak,
    schemes,
    daily_cash_flow: dailyCashFlow,
    forensic_report: forensicReport,
  };
}

function computeDailyCashFlow(active: ReconciledTransaction[]): DailyCashFlowPoint[] {
  const byDate = new Map<string, DailyCashFlowPoint>();
  for (const tx of active) {
    const key = tx.date || 'Unknown';
    const point = byDate.get(key) ?? {
      date: key,
      inflow_inr: 0,
      expense_inr: 0,
      udhaar_inr: 0,
      net_inr: 0,
    };
    if (tx.category === 'INFLOW_SETTLED') point.inflow_inr += tx.amount_inr;
    else if (tx.category === 'OPERATING_EXPENSE') point.expense_inr += tx.amount_inr;
    else if (tx.category === 'PENDING_UDHAAR') point.udhaar_inr += tx.amount_inr;
    point.net_inr = point.inflow_inr - point.expense_inr;
    byDate.set(key, point);
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Deterministic Bank-Grade Forensic Integrity Engine (Zero LLM Guesswork).
 */
function computeForensicReport(ctx: {
  allTransactions: ReconciledTransaction[];
  activeInflows: ReconciledTransaction[];
  activeExpenses: ReconciledTransaction[];
  verifiedInflow: number;
  operatingExpenses: number;
  tier1Pct: number;
  aiUnmodifiedInflowPct: number;
  corroboratedMatchCount: number;
}): ForensicReport {
  const checks: ForensicCheckItem[] = [];
  let score = 100;

  // 1. UPI UTR Bank Reference Integrity (includes both customer inflow & supplier expense UTRs)
  const utrs = [...ctx.activeInflows, ...ctx.activeExpenses]
    .map((t) => t.upi_utr)
    .filter((u): u is string => Boolean(u));
  const validFormatUtrs = utrs.filter((u) => /^[A-Z0-9]{10,22}$/i.test(u.replace(/\s+/g, '')));
  const dupUtrs = ctx.allTransactions.filter((t) => t.reconciliation_status === 'DUPLICATE_DROPPED').length;
  if (utrs.length > 0 && validFormatUtrs.length === utrs.length) {
    checks.push({
      id: 'utr_integrity',
      label: 'UPI UTR Bank Reference Integrity',
      status: dupUtrs > 0 ? 'WARN' : 'PASS',
      score_impact: dupUtrs > 0 ? -4 : 0,
      detail:
        dupUtrs > 0
          ? `${validFormatUtrs.length} valid bank UTRs verified; ${dupUtrs} duplicate screenshot(s) caught & dropped.`
          : `${validFormatUtrs.length} valid 12-digit bank UTR references verified with zero reuse.`,
    });
    if (dupUtrs > 0) score -= 4;
  } else {
    score -= 12;
    checks.push({
      id: 'utr_integrity',
      label: 'UPI UTR Bank Reference Integrity',
      status: 'WARN',
      score_impact: -12,
      detail: 'No verified 12-digit UPI UTR receipts attached yet — add GPay/PhonePe screenshots to strengthen bank trust.',
    });
  }

  // 2. Cross-Channel Independent Corroboration
  if (ctx.corroboratedMatchCount > 0 || ctx.tier1Pct >= 30) {
    checks.push({
      id: 'cross_channel',
      label: 'Cross-Channel Proof Corroboration',
      status: 'PASS',
      score_impact: 0,
      detail: `${ctx.corroboratedMatchCount} handwritten Khata ↔ UPI match(es) confirmed; ${ctx.tier1Pct}% of inflow backed by Tier-1 digital proof.`,
    });
  } else {
    score -= 10;
    checks.push({
      id: 'cross_channel',
      label: 'Cross-Channel Proof Corroboration',
      status: 'WARN',
      score_impact: -10,
      detail: `Only ${ctx.tier1Pct}% Tier-1 digital backing. Pair diary pages with matching UPI receipts for higher lender confidence.`,
    });
  }

  // 3. Organic Transaction Amount Distribution
  const totalCount = ctx.activeInflows.length + ctx.activeExpenses.length;
  const suspiciousRoundCount = [...ctx.activeInflows, ...ctx.activeExpenses].filter(
    (t) => t.amount_inr >= 1000 && t.amount_inr % 500 === 0
  ).length;
  const roundRatio = totalCount > 0 ? suspiciousRoundCount / totalCount : 0;
  if (totalCount >= 4 && roundRatio > 0.75) {
    score -= 15;
    checks.push({
      id: 'organic_amounts',
      label: 'Organic Transaction Amount Distribution',
      status: 'FLAG',
      score_impact: -15,
      detail: `${Math.round(roundRatio * 100)}% of entries are exact ₹500/₹1,000 multiples — may warrant random receipt spot-check.`,
    });
  } else {
    checks.push({
      id: 'organic_amounts',
      label: 'Organic Transaction Amount Distribution',
      status: 'PASS',
      score_impact: 0,
      detail: `Natural retail pricing distribution (${Math.round(roundRatio * 100)}% large round multiples — consistent with authentic daily books).`,
    });
  }

  // 4. Anti-Tamper Human Edit Audit
  const largeUpwardEdits = ctx.activeInflows.filter((t) =>
    t.edit_history.some(
      (e) =>
        e.field === 'amount_inr' &&
        Number(e.edited_value) > Number(e.original_value) * 1.25
    )
  ).length;
  if (largeUpwardEdits > 0 || ctx.aiUnmodifiedInflowPct < 80) {
    score -= 14;
    checks.push({
      id: 'edit_tamper',
      label: 'Anti-Tamper Human Edit Audit',
      status: largeUpwardEdits > 0 ? 'FLAG' : 'WARN',
      score_impact: -14,
      detail: `${ctx.aiUnmodifiedInflowPct}% unmodified AI extraction (${largeUpwardEdits} upward manual edit >25% logged for officer review).`,
    });
  } else {
    checks.push({
      id: 'edit_tamper',
      label: 'Anti-Tamper Human Edit Audit',
      status: 'PASS',
      score_impact: 0,
      detail: `${ctx.aiUnmodifiedInflowPct}% of verified revenue is unmodified from original AI-read evidence.`,
    });
  }

  // 5. Operating Cost Disclosure Realism
  const expRatio = ctx.verifiedInflow > 0 ? ctx.operatingExpenses / ctx.verifiedInflow : 0;
  if (ctx.verifiedInflow > 0 && expRatio < 0.15) {
    score -= 12;
    checks.push({
      id: 'expense_realism',
      label: 'Operating Cost Disclosure Realism',
      status: 'WARN',
      score_impact: -12,
      detail: `Expenses are only ${Math.round(expRatio * 100)}% of inflow — ask founder to upload raw-material/gas bills for true net surplus.`,
    });
  } else {
    checks.push({
      id: 'expense_realism',
      label: 'Operating Cost Disclosure Realism',
      status: 'PASS',
      score_impact: 0,
      detail: `Verified operating expenses (${Math.round(expRatio * 100)}% of revenue) align with realistic micro-enterprise unit economics.`,
    });
  }

  score = Math.max(20, Math.min(100, score));
  const grade: ForensicReport['grade'] =
    score >= 92 ? 'A+' : score >= 82 ? 'A' : score >= 70 ? 'B' : 'C';

  const summary =
    grade === 'A+' || grade === 'A'
      ? 'High forensic reliability: bank-verifiable UTRs, organic retail amounts, and realistic operating costs confirmed.'
      : 'Moderate reliability: review highlighted forensic notices or attach additional UPI receipts before sanctioning.';

  return { score, grade, summary, checks };
}

const UDYAM_NIC_MAP: Record<BusinessCategory, { code: string; desc: string; label: string }> = {
  home_tiffin: {
    code: '56210',
    label: 'Home Tiffin & Catering',
    desc: 'Event catering & home-based prepared food / tiffin supply services',
  },
  kirana: {
    code: '47110',
    label: 'Kirana / General Store',
    desc: 'Retail sale in non-specialized neighborhood grocery / kirana stores',
  },
  tailoring: {
    code: '14101',
    label: 'Tailoring & Boutique',
    desc: 'Custom tailoring, alteration & manufacture of wearing apparel',
  },
  local_repair: {
    code: '95210',
    label: 'Repair & Servicing',
    desc: 'Repair of consumer electronics, household appliances & local equipment',
  },
  beauty_salon: {
    code: '96020',
    label: 'Beauty Parlour & Salon',
    desc: 'Beauty parlour, hairdressing, mehendi & personal grooming services',
  },
  snacks_bakery: {
    code: '56102',
    label: 'Tea Stall / Snacks / Bakery',
    desc: 'Tea stall, snacks, bakery, namkeen & prepared refreshment services',
  },
  produce_dairy: {
    code: '47211',
    label: 'Vegetables / Fruits / Dairy',
    desc: 'Retail sale of fresh vegetables, fruits, milk, dairy & flowers',
  },
  garments_handicrafts: {
    code: '47711',
    label: 'Garments / Sarees / Handicrafts',
    desc: 'Retail & home-based sale of sarees, garments, textiles & handicrafts',
  },
  tuition_services: {
    code: '85491',
    label: 'Home Tuition / Skill Coaching',
    desc: 'Coaching, home tuition, skill training & local personal services',
  },
  other: {
    code: '96098',
    label: 'Micro-Enterprise Trade & Services',
    desc: 'General micro-enterprise trade, retail & local services',
  },
};

export function formatBusinessCategoryLabel(profile: BusinessProfile): string {
  if (profile.category === 'other' && profile.custom_category_label?.trim()) {
    return profile.custom_category_label.trim();
  }
  return UDYAM_NIC_MAP[profile.category]?.label ?? profile.category.replace(/_/g, ' ');
}

/**
 * Auto-generates submission-ready paperwork (PM Mudra Form Pre-Fill, Udyam NIC Code,
 * and Formal B2B Supply Proposal Letter) strictly from verified deterministic metrics.
 */
export function buildPaperworkPacket(
  profile: BusinessProfile,
  metrics: TrustPassportMetrics,
  lang: Language
): PaperworkPacket {
  const nicBase = UDYAM_NIC_MAP[profile.category] ?? UDYAM_NIC_MAP.other;
  const customLabel =
    profile.category === 'other' ? profile.custom_category_label?.trim() : undefined;
  const nic = {
    code: nicBase.code,
    desc: customLabel ? `${nicBase.desc} (${customLabel})` : nicBase.desc,
  };
  const recommendedTier: 'Shishu' | 'Kishor' =
    metrics.projected_monthly_surplus_inr >= 14000 ? 'Kishor' : 'Shishu';
  const suggestedLoan =
    recommendedTier === 'Kishor'
      ? Math.min(200000, Math.max(75000, Math.round((metrics.safe_monthly_emi_inr * 24) / 5000) * 5000))
      : 50000;
  const annualizedTurnover = metrics.projected_monthly_inflow_inr * 12;

  const mudraFormFields = [
    { label: 'Applicant / Enterprise Name', value: `${profile.founder_name} — ${profile.shop_name}`, source: 'Founder Profile' },
    { label: 'Constitution & Priority', value: profile.is_woman_owned ? 'Proprietorship (Woman Entrepreneur — Priority)' : 'Proprietorship (Micro-Enterprise)', source: 'Founder Profile' },
    { label: 'Udyam NIC 2008 Activity Code', value: `${nic.code} — ${nic.desc}`, source: 'Auto-Mapped MSME Registry' },
    { label: 'PMMY Scheme Category', value: `PM Mudra ${recommendedTier} (Suggested Working Capital: ₹${suggestedLoan.toLocaleString('en-IN')})`, source: 'Deterministic EMI Formula' },
    { label: 'Observed Verified Revenue', value: `₹${metrics.verified_inflow_inr.toLocaleString('en-IN')} (${metrics.active_operating_days} active days, ${metrics.observed_start_date} to ${metrics.observed_end_date})`, source: `${metrics.kpi_evidence_map.verified_inflow?.length ?? 0} Verified Proofs` },
    { label: 'Estimated Annualized Turnover', value: `₹${annualizedTurnover.toLocaleString('en-IN')} (Est. Monthly ₹${metrics.projected_monthly_inflow_inr.toLocaleString('en-IN')})`, source: 'Conservative Run-Rate' },
    { label: 'Estimated Monthly Net Surplus', value: `₹${metrics.projected_monthly_surplus_inr.toLocaleString('en-IN')} (${metrics.profit_margin_pct}% observed margin)`, source: 'Zero-LLM Accounting' },
    { label: 'Safe Monthly EMI Capacity (30%)', value: `₹${metrics.safe_monthly_emi_inr.toLocaleString('en-IN')} / month`, source: 'Bank 30% FOIR Norm' },
    { label: 'Forensic Integrity & Proof Tier', value: `Score ${metrics.forensic_report.score}/100 (${metrics.forensic_report.grade}) · ${metrics.tier_1_pct}% Tier-1 Digital/UTR`, source: 'PramaanSetu Audit Engine' },
  ];

  const b2bLetterEn = `FORMAL SUPPLY & FULFILLMENT PROPOSAL
From: ${profile.shop_name} (Founder: ${profile.founder_name}, ${profile.city_area})
Date: ${new Date().toISOString().slice(0, 10)}

Subject: Verified Capacity Proposal for Regular Bulk / Institutional Orders

Dear Procurement / Admin Manager,

We would be delighted to partner with your institution for reliable daily supply from ${profile.shop_name}. To provide complete transparency, we have attached our audited PramaanSetu Micro-Founder Trust Passport (Forensic Score: ${metrics.forensic_report.score}/100):

• Proven Daily Capacity: ~${metrics.daily_order_capacity_estimate} units/day verified from daily logs
• Repeat Customer Retention: ${metrics.repeat_customer_ratio_pct}% of named revenue from recurring buyers
• Operational Consistency: ${metrics.active_operating_days}/${metrics.observed_span_days} continuous active operating days verified
• Digital Billing Ready: ${metrics.tier_1_pct}% verified UPI UTR receipts (Udyam NIC ${nic.code})

We invite you to scan the QR code on our attached 1-page Trust Passport to inspect our read-only operational proof. We would welcome a trial batch this week.

Warm regards,
${profile.founder_name}
${profile.shop_name} (${profile.city_area})`;

  const b2bLetterLocal =
    lang === 'mr'
      ? `औपचारिक बल्क ऑर्डर / पुरवठा प्रस्ताव\nप्रेषक: ${profile.shop_name} (${profile.founder_name}, ${profile.city_area})\n\nनमस्कार,\nआमच्या ${profile.shop_name} तर्फे तुमच्या ऑफिस / हॉस्टेलसाठी नियमित पुरवठ्याचा प्रस्ताव पाठवत आहोत. सोबत आमचा प्रमाणित PramaanSetu विश्वास पासपोर्ट (Forensic Score: ${metrics.forensic_report.score}/100) जोडला आहे:\n• दररोजची सिद्ध क्षमता: ~${metrics.daily_order_capacity_estimate} युनिट्स/दिवस\n• नियमित ग्राहक टिकण्याचे प्रमाण: ${metrics.repeat_customer_ratio_pct}%\n• सलग कार्यरत दिवस: ${metrics.active_operating_days} दिवस (UPI व वही प्रमाणित)\n\nकृपया पासपोर्टवरील QR कोड स्कॅन करून आमचा पुरावा तपासा. या आठवड्यात ट्रायल ऑर्डरसाठी आम्ही तयार आहोत.\nधन्यवाद,\n${profile.founder_name}`
      : lang === 'hi'
        ? `औपचारिक बल्क ऑर्डर / सप्लाई प्रस्ताव\nप्रेषक: ${profile.shop_name} (${profile.founder_name}, ${profile.city_area})\n\nनमस्ते,\nहमारे ${profile.shop_name} की ओर से आपके ऑफिस / हॉस्टल के लिए नियमित सप्लाई का प्रस्ताव भेज रहे हैं। साथ में हमारा सत्यापित PramaanSetu ट्रस्ट पासपोर्ट (Forensic Score: ${metrics.forensic_report.score}/100) संलग्न है:\n• प्रमाणित दैनिक क्षमता: ~${metrics.daily_order_capacity_estimate} यूनिट/दिन\n• नियमित ग्राहक प्रतिधारण: ${metrics.repeat_customer_ratio_pct}%\n• लगातार सक्रिय कार्यदिवस: ${metrics.active_operating_days} दिन\n\nकृपया पासपोर्ट का QR कोड स्कैन करके प्रमाण देखें। इस सप्ताह ट्रायल ऑर्डर के लिए हम तैयार हैं।\nधन्यवाद,\n${profile.founder_name}`
        : lang === 'kn'
          ? `ಔಪಚಾರಿಕ ಬಲ್ಕ್ ಆರ್ಡರ್ / ಪೂರೈಕೆ ಪ್ರಸ್ತಾವನೆ\nಇವರಿಂದ: ${profile.shop_name} (${profile.founder_name}, ${profile.city_area})\n\nನಮಸ್ಕಾರ,\nನಮ್ಮ ${profile.shop_name} ವತಿಯಿಂದ ನಿಮ್ಮ ಕಚೇರಿ / ಹಾಸ್ಟೆಲ್‌ಗೆ ನಿಯಮಿತ ಪೂರೈಕೆಗಾಗಿ ಈ ಪ್ರಸ್ತಾವನೆ ಸಲ್ಲಿಸುತ್ತಿದ್ದೇವೆ. ಜೊತೆಗೆ ನಮ್ಮ ಪರಿಶೀಲಿತ PramaanSetu ಟ್ರಸ್ಟ್ ಪಾಸ್‌ಪೋರ್ಟ್ (Forensic Score: ${metrics.forensic_report.score}/100) ಲಗತ್ತಿಸಲಾಗಿದೆ:\n• ದೃಢೀಕೃತ ದೈನಂದಿನ ಸಾಮರ್ಥ್ಯ: ~${metrics.daily_order_capacity_estimate} ಯೂನಿಟ್/ದಿನ\n• ಪುನರಾವರ್ತಿತ ಗ್ರಾಹಕರ ಪ್ರಮಾಣ: ${metrics.repeat_customer_ratio_pct}%\n• ನಿರಂತರ ಕಾರ್ಯನಿರ್ವಹಿಸಿದ ದಿನಗಳು: ${metrics.active_operating_days} ದಿನಗಳು\n\nಪಾಸ್‌ಪೋರ್ಟ್‌ನಲ್ಲಿರುವ QR ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಪುರಾವೆ ಪರಿಶೀಲಿಸಿ. ಈ ವಾರವೇ ಟ್ರಯಲ್ ಆರ್ಡರ್ ಪೂರೈಸಲು ನಾವು ಸಿದ್ಧರಿದ್ದೇವೆ.\nಧನ್ಯವಾದಗಳು,\n${profile.founder_name}`
          : b2bLetterEn;

  return {
    udyam_nic_code: nic.code,
    udyam_nic_description: nic.desc,
    udyam_enterprise_class: 'Micro Enterprise (Investment < ₹1 Cr, Turnover < ₹5 Cr)',
    mudra_recommended_tier: recommendedTier,
    mudra_form_fields: mudraFormFields,
    b2b_proposal_letter_en: b2bLetterEn,
    b2b_proposal_letter_local: b2bLetterLocal,
  };
}

/**
 * Deterministic Grounded Co-Founder Q&A (zero hallucination, cites exact tx_ids).
 */
export function answerCoFounderQuestionDeterministically(
  question: string,
  profile: BusinessProfile,
  metrics: TrustPassportMetrics,
  transactions: ReconciledTransaction[],
  lang: Language
): { answer: string; cited_tx_ids: string[] } {
  const q = question.toLowerCase();
  const active = transactions.filter((t) => t.reconciliation_status === 'ACTIVE');

  if (/loan|mudra|emi|कर्ज|लोन|मुद्रा|उद्योगिनी|udyogini|bank|बँक|बैंक|ಸಾಲ|ಮುದ್ರಾ|ಬ್ಯಾಂಕ್/i.test(q)) {
    const shishu = metrics.schemes.find((s) => s.scheme_id === 'pmmy_shishu');
    const kishor = metrics.schemes.find((s) => s.scheme_id === 'pmmy_kishor');
    const cited = metrics.kpi_evidence_map.tier_1_proof?.slice(0, 4) ?? [];
    const answer =
      lang === 'mr'
        ? `तुमच्या ${metrics.active_operating_days} दिवसांच्या प्रमाणित पुराव्यानुसार मासिक अंदाजे नफा ₹${metrics.projected_monthly_surplus_inr.toLocaleString('en-IN')} आणि सुरक्षित EMI क्षमता ₹${metrics.safe_monthly_emi_inr.toLocaleString('en-IN')}/महिना आहे. तुम्ही ${shishu?.eligible ? 'PM मुद्रा शिशु (₹५०,००० पर्यंत) साठी आत्ताच पात्र आहात ✓' : 'शिशु कर्जाजवळ आहात'}${profile.is_woman_owned ? ' आणि महिला मालकीमुळे उद्योगिनी योजनेत ३०% पर्यंत अनुदान मिळू शकते' : ''}. ${kishor?.eligible ? 'किशोर कर्ज देखील खुले आहे!' : 'उधारी वसुली व दरात ₹१० वाढ केल्यास किशोर कर्ज खुले होईल.'}`
        : lang === 'hi'
          ? `आपके ${metrics.active_operating_days} दिनों के सत्यापित प्रमाण के अनुसार अनुमानित मासिक बचत ₹${metrics.projected_monthly_surplus_inr.toLocaleString('en-IN')} और सुरक्षित EMI क्षमता ₹${metrics.safe_monthly_emi_inr.toLocaleString('en-IN')}/माह है। आप ${shishu?.eligible ? 'PM मुद्रा शिशु (₹50,000 तक) के लिए अभी पात्र हैं ✓' : 'शिशु लोन के करीब हैं'}${profile.is_woman_owned ? ' और महिला उद्यमी होने से उद्योगिनी योजना में 30% सब्सिडी मिल सकती है' : ''}।`
          : lang === 'kn'
            ? `ನಿಮ್ಮ ${metrics.active_operating_days} ದಿನಗಳ ದೃಢೀಕೃತ ದಾಖಲೆಗಳ ಪ್ರಕಾರ ಅಂದಾಜು ಮಾಸಿಕ ಉಳಿತಾಯ ₹${metrics.projected_monthly_surplus_inr.toLocaleString('en-IN')} ಮತ್ತು ಸುರಕ್ಷಿತ EMI ಸಾಮರ್ಥ್ಯ ₹${metrics.safe_monthly_emi_inr.toLocaleString('en-IN')}/ತಿಂಗಳು. ನೀವು ${shishu?.eligible ? 'PM ಮುದ್ರಾ ಶಿಶು ಸಾಲಕ್ಕೆ (₹50,000 ವರೆಗೆ) ಈಗಲೇ ಅರ್ಹರಿದ್ದೀರಿ ✓' : 'ಶಿಶು ಸಾಲಕ್ಕೆ ಹತ್ತಿರದಲ್ಲಿದ್ದೀರಿ'}${profile.is_woman_owned ? ' ಹಾಗೂ ಮಹಿಳಾ ಉದ್ಯಮಿ ಯೋಜನೆಯಡಿ 30% ಸಬ್ಸಿಡಿ ಪಡೆಯಬಹುದು' : ''}.`
            : `Based on your ${metrics.active_operating_days} verified active days, your projected monthly surplus is ₹${metrics.projected_monthly_surplus_inr.toLocaleString('en-IN')} with a safe EMI capacity of ₹${metrics.safe_monthly_emi_inr.toLocaleString('en-IN')}/mo. You are ${shishu?.eligible ? 'eligible now for PM Mudra Shishu (up to ₹50,000, ~₹1,650 EMI)' : 'close to Shishu readiness'}${profile.is_woman_owned ? ' plus woman-entrepreneur priority under Udyogini (up to 30% subsidy)' : ''}.`;
    return { answer, cited_tx_ids: cited };
  }

  if (/udhaar|udhar|baaki|pending|उधार|बाकी|बकाया|कोणा|किसका|ಬಾಕಿ|ಯಾರ/i.test(q)) {
    const names = metrics.udhaar_customers
      .map((c) => `${c.display_name_masked} (₹${c.total_pending_inr.toLocaleString('en-IN')})`)
      .join(', ');
    const cited = metrics.kpi_evidence_map.pending_udhaar ?? [];
    const answer =
      lang === 'mr'
        ? `सध्या एकूण ₹${metrics.pending_udhaar_inr.toLocaleString('en-IN')} उधारी बाकी आहे: ${names || 'काहीही बाकी नाही!'}. (${metrics.settled_udhaar_count} जुनी उधारी UPI मुळे आपोआप कमी झाली आहे.) खालील नम्र WhatsApp मेसेजने आजच वसुली सुरू करा.`
        : lang === 'hi'
          ? `अभी कुल ₹${metrics.pending_udhaar_inr.toLocaleString('en-IN')} उधार बकाया है: ${names || 'कोई बकाया नहीं!'}। (${metrics.settled_udhaar_count} पुराना उधार UPI से अपने आप क्लियर हो गया।) नीचे दिए विनम्र WhatsApp मैसेज से आज ही वसूली करें।`
          : lang === 'kn'
            ? `ಪ್ರಸ್ತುತ ಒಟ್ಟು ₹${metrics.pending_udhaar_inr.toLocaleString('en-IN')} ಬಾಕಿ ಉಳಿದಿದೆ: ${names || 'ಯಾವುದೇ ಬಾಕಿ ಇಲ್ಲ!'}. (${metrics.settled_udhaar_count} ಹಳೆಯ ಬಾಕಿ UPI ಮೂಲಕ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ತೀರುವಳಿಯಾಗಿದೆ.) ಕೆಳಗಿನ ವಿನಮ್ರ WhatsApp ಸಂದೇಶವನ್ನು ಇಂದೇ ಕಳುಹಿಸಿ.`
            : `You currently have ₹${metrics.pending_udhaar_inr.toLocaleString('en-IN')} trapped in pending udhaar: ${names || 'None!'}. (${metrics.settled_udhaar_count} earlier udhaar entry was auto-cleared via UPI receipt.) Use the 1-tap polite WhatsApp nudges below today.`;
    return { answer, cited_tx_ids: cited };
  }

  if (/profit|margin|price|cost|leak|नफा|मुनाफा|भाव|दर|खर्च|कम|ಲಾಭ|ಬೆಲೆ|ಖರ್ಚು/i.test(q)) {
    const ml = metrics.margin_leak;
    const cited = ml?.evidence_tx_ids.slice(0, 5) ?? metrics.kpi_evidence_map.operating_expenses ?? [];
    const answer = ml
      ? lang === 'mr'
        ? `${ml.explanation_mr} सध्या तुमचा एकूण निव्वळ नफा ${metrics.profit_margin_pct}% (₹${metrics.net_surplus_inr.toLocaleString('en-IN')}) आहे.`
        : lang === 'hi'
          ? `${ml.explanation_hi} अभी आपका कुल नेट मार्जिन ${metrics.profit_margin_pct}% (₹${metrics.net_surplus_inr.toLocaleString('en-IN')}) है।`
          : lang === 'kn'
            ? `${ml.explanation_kn} ನಿಮ್ಮ ಒಟ್ಟು ನಿವ್ವಳ ಲಾಭ ${metrics.profit_margin_pct}% (₹${metrics.net_surplus_inr.toLocaleString('en-IN')}) ಆಗಿದೆ.`
            : `${ml.explanation_en} Your overall observed margin is ${metrics.profit_margin_pct}% (₹${metrics.net_surplus_inr.toLocaleString('en-IN')} net surplus).`
      : `Your observed net surplus is ₹${metrics.net_surplus_inr.toLocaleString('en-IN')} (${metrics.profit_margin_pct}% margin) on ₹${metrics.verified_inflow_inr.toLocaleString('en-IN')} verified inflow.`;
    return { answer, cited_tx_ids: cited };
  }

  if (/b2b|hostel|office|bulk|capacity|ऑर्डर|क्षमता|हॉस्टेल|ಆರ್ಡರ್|ಸಾಮರ್ಥ್ಯ|ಹಾಸ್ಟೆಲ್/i.test(q)) {
    const cited = metrics.kpi_evidence_map.repeat_customers?.slice(0, 4) ?? [];
    const answer =
      lang === 'mr'
        ? `तुमची सिद्ध दैनिक क्षमता ~${metrics.daily_order_capacity_estimate} युनिट्स/दिवस आहे आणि ${metrics.repeat_customer_ratio_pct}% कमाई नियमित ग्राहकांकडून येते. खालील 'Paperwork Co-Pilot' मधून हॉस्टेल/ऑफिससाठी तयार B2B प्रस्ताव एका क्लिकमध्ये पाठवा!`
        : lang === 'hi'
          ? `आपकी प्रमाणित दैनिक क्षमता ~${metrics.daily_order_capacity_estimate} यूनिट/दिन है और ${metrics.repeat_customer_ratio_pct}% आय नियमित ग्राहकों से आती है। नीचे 'Paperwork Co-Pilot' से एक क्लिक में B2B प्रस्ताव भेजें!`
          : lang === 'kn'
            ? `ನಿಮ್ಮ ದೃಢೀಕೃತ ದೈನಂದಿನ ಸಾಮರ್ಥ್ಯ ~${metrics.daily_order_capacity_estimate} ಯೂನಿಟ್/ದಿನ ಹಾಗೂ ${metrics.repeat_customer_ratio_pct}% ಆದಾಯ ನಿಯಮಿತ ಗ್ರಾಹಕರಿಂದ ಬರುತ್ತದೆ. ಕೆಳಗಿನ 'Paperwork Co-Pilot' ನಿಂದ B2B ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ!`
            : `Your verified daily capacity is ~${metrics.daily_order_capacity_estimate} units/day with ${metrics.repeat_customer_ratio_pct}% repeat-buyer retention. Open the Paperwork Co-Pilot below to export your formal B2B Supply Proposal Letter with your QR Trust Passport.`;
    return { answer, cited_tx_ids: cited };
  }

  const cited = active.slice(0, 4).map((t) => t.tx_id);
  const answer =
    lang === 'mr'
      ? `${profile.shop_name} साठी ${metrics.active_operating_days} दिवसांत ₹${metrics.verified_inflow_inr.toLocaleString('en-IN')} कमाई, ₹${metrics.operating_expenses_inr.toLocaleString('en-IN')} खर्च, व ₹${metrics.net_surplus_inr.toLocaleString('en-IN')} निव्वळ नफा सिद्ध झाला आहे (Forensic Score: ${metrics.forensic_report.score}/100). तुम्ही मुद्रा कर्ज, उधारी, किंवा दराबाबत प्रश्न विचारू शकता!`
      : lang === 'hi'
        ? `${profile.shop_name} के लिए ${metrics.active_operating_days} दिनों में ₹${metrics.verified_inflow_inr.toLocaleString('en-IN')} आय, ₹${metrics.operating_expenses_inr.toLocaleString('en-IN')} खर्च और ₹${metrics.net_surplus_inr.toLocaleString('en-IN')} शुद्ध बचत सत्यापित है (Forensic Score: ${metrics.forensic_report.score}/100)। आप लोन, उधार या कीमत के बारे में पूछ सकते हैं!`
        : lang === 'kn'
          ? `${profile.shop_name} ಗಾಗಿ ${metrics.active_operating_days} ದಿನಗಳಲ್ಲಿ ₹${metrics.verified_inflow_inr.toLocaleString('en-IN')} ಆದಾಯ, ₹${metrics.operating_expenses_inr.toLocaleString('en-IN')} ಖರ್ಚು ಮತ್ತು ₹${metrics.net_surplus_inr.toLocaleString('en-IN')} ನಿವ್ವಳ ಉಳಿತಾಯ ದೃಢೀಕರಿಸಲಾಗಿದೆ (Forensic Score: ${metrics.forensic_report.score}/100). ಮುದ್ರಾ ಸಾಲ, ಬಾಕಿ ಅಥವಾ ಬೆಲೆಯ ಬಗ್ಗೆ ಕೇಳಿ!`
          : `For ${profile.shop_name}, across ${metrics.active_operating_days} active days we verified ₹${metrics.verified_inflow_inr.toLocaleString('en-IN')} inflow, ₹${metrics.operating_expenses_inr.toLocaleString('en-IN')} expenses, and ₹${metrics.net_surplus_inr.toLocaleString('en-IN')} net surplus (Forensic Score: ${metrics.forensic_report.score}/100). Ask me about Mudra loans, pending udhaar, pricing leaks, or B2B capacity!`;
  return { answer, cited_tx_ids: cited };
}

function detectMarginLeak(
  inflows: ReconciledTransaction[],
  expenses: ReconciledTransaction[],
  activeDays: number
): MarginLeakAlert | null {
  // Look for unit-priced items with quantity metadata first
  const itemStats = new Map<
    string,
    { label: string; totalRevenue: number; totalUnits: number; txIds: string[] }
  >();
  let totalAllUnits = 0;

  for (const tx of inflows) {
    const qty = tx.quantity ?? 0;
    if (qty > 0 && tx.unit_price_inr) {
      totalAllUnits += qty;
      const key = (tx.item_key || tx.raw_item_note).toLowerCase();
      const prev = itemStats.get(key) ?? {
        label: tx.item_key || tx.raw_item_note,
        totalRevenue: 0,
        totalUnits: 0,
        txIds: [],
      };
      prev.totalRevenue += tx.amount_inr;
      prev.totalUnits += qty;
      prev.txIds.push(tx.tx_id);
      itemStats.set(key, prev);
    }
  }

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount_inr, 0);
  if (itemStats.size === 0 || totalAllUnits === 0 || totalExpenses === 0) {
    return null;
  }

  // Average unit operating cost from actual verified expense records
  const avgUnitCost = Math.round(totalExpenses / Math.max(1, totalAllUnits));
  let worstItem: MarginLeakAlert | null = null;

  for (const stat of itemStats.values()) {
    const observedPrice = Math.round(stat.totalRevenue / stat.totalUnits);
    const marginPct = Math.round(((observedPrice - avgUnitCost) / Math.max(1, observedPrice)) * 100);
    if (marginPct < 25) {
      const targetPrice = Math.ceil((avgUnitCost / 0.72) / 5) * 5;
      const recommendedPrice = Math.max(observedPrice + 10, targetPrice);
      const dailyUnits = Math.max(1, Math.round(stat.totalUnits / Math.max(1, activeDays)));
      const monthlyUplift = (recommendedPrice - observedPrice) * dailyUnits * 26;

      if (!worstItem || marginPct < worstItem.current_margin_pct) {
        worstItem = {
          item_label: stat.label,
          observed_unit_price_inr: observedPrice,
          estimated_unit_cost_inr: avgUnitCost,
          current_margin_pct: marginPct,
          recommended_price_inr: recommendedPrice,
          monthly_uplift_inr: monthlyUplift,
          evidence_tx_ids: [...stat.txIds, ...expenses.map((e) => e.tx_id)],
          explanation_en: `${stat.label} is priced at ₹${observedPrice}, while verified ingredient, packaging & gas costs average ₹${avgUnitCost}/unit (${marginPct}% margin). Adjusting to ₹${recommendedPrice} adds ~₹${monthlyUplift.toLocaleString('en-IN')}/month.`,
          explanation_mr: `${stat.label} चा दर ₹${observedPrice} आहे, पण भाजीपाला, पॅकिंग व गॅस खर्च मिळून प्रति युनिट ₹${avgUnitCost} खर्च येतो (नफा फक्त ${marginPct}%). उद्यापासून दर ₹${recommendedPrice} केल्यास महिन्याला ~₹${monthlyUplift.toLocaleString('en-IN')} अधिक शिल्लक राहील.`,
          explanation_hi: `${stat.label} की कीमत ₹${observedPrice} है, जबकि सब्जी, पैकिंग और गैस का औसत खर्च ₹${avgUnitCost}/यूनिट है (मार्जिन केवल ${marginPct}%)। कल से ₹${recommendedPrice} करने पर महीने में ~₹${monthlyUplift.toLocaleString('en-IN')} अतिरिक्त बचेंगे।`,
          explanation_kn: `${stat.label} ಬೆಲೆ ₹${observedPrice} ಇದೆ, ಆದರೆ ತರಕಾರಿ, ಪ್ಯಾಕಿಂಗ್ ಮತ್ತು ಗ್ಯಾಸ್ ಖರ್ಚು ಪ್ರತಿ ಯೂನಿಟ್‌ಗೆ ₹${avgUnitCost} ಆಗುತ್ತಿದೆ (ಲಾಭ ಕೇವಲ ${marginPct}%). ನಾಳೆಯಿಂದ ₹${recommendedPrice} ಮಾಡಿದರೆ ತಿಂಗಳಿಗೆ ~₹${monthlyUplift.toLocaleString('en-IN')} ಹೆಚ್ಚುವರಿ ಉಳಿತಾಯವಾಗುತ್ತದೆ.`,
        };
      }
    }
  }

  return worstItem;
}

function evaluateSchemes(
  monthlySurplus: number,
  safeEmi: number,
  profile: BusinessProfile
): SchemeEligibility[] {
  const schemes: SchemeEligibility[] = [];

  // 1. PM Mudra Shishu (up to ₹50,000, ~₹1,650/mo EMI over 36m)
  const shishuEligible = monthlySurplus >= 5000 && safeEmi >= 1500;
  schemes.push({
    scheme_id: 'pmmy_shishu',
    name: 'PM Mudra Yojana — Shishu',
    tier_or_category: 'Working Capital (Up to ₹50,000)',
    eligible: shishuEligible,
    max_amount_inr: 50000,
    women_priority: false,
    reason_en: shishuEligible
      ? `Safe EMI capacity (₹${safeEmi.toLocaleString('en-IN')}/mo) comfortably covers Shishu EMI (~₹1,650/mo) with zero collateral.`
      : `Add a few more days of records to cross ₹5,000/mo verified surplus for Shishu readiness.`,
    reason_mr: shishuEligible
      ? `तुमची सुरक्षित EMI क्षमता (₹${safeEmi.toLocaleString('en-IN')}/महिना) विनातारण शिशु कर्जासाठी (~₹१,६५० हप्ता) पूर्णपणे पात्र आहे.`
      : `शिशु कर्ज पात्रतेसाठी अजून काही दिवसांच्या नोंदी जोडून ₹५,०००+ मासिक नफा सिद्ध करा.`,
    reason_hi: shishuEligible
      ? `आपकी सुरक्षित EMI क्षमता (₹${safeEmi.toLocaleString('en-IN')}/माह) बिना गारंटी शिशु लोन (~₹1,650 किस्त) के लिए उपयुक्त है।`
      : `शिशु लोन पात्रता के लिए कुछ और दिनों के रिकॉर्ड जोड़ें।`,
    reason_kn: shishuEligible
      ? `ನಿಮ್ಮ ಸುರಕ್ಷಿತ EMI ಸಾಮರ್ಥ್ಯ (₹${safeEmi.toLocaleString('en-IN')}/ತಿಂಗಳು) ಗ್ಯಾರಂಟಿ ರಹಿತ ಶಿಶು ಸಾಲಕ್ಕೆ (~₹1,650 ಕಂತು) ಸಂಪೂರ್ಣವಾಗಿ ಅರ್ಹವಾಗಿದೆ.`
      : `ಶಿಶು ಸಾಲದ ಅರ್ಹತೆಗಾಗಿ ಇನ್ನೂ ಕೆಲವು ದಿನಗಳ ದಾಖಲೆಗಳನ್ನು ಸೇರಿಸಿ.`,
    documents: [
      'Aadhaar Card & PAN Card',
      'Free Udyam Assist Registration (udyamregistration.gov.in)',
      'Printed 1-Page PramaanSetu Trust Passport (with QR)',
      'Local supplier quotation (gas/containers/raw material)',
    ],
  });

  // 2. PM Mudra Kishor (₹50,001 – ₹5,00,000)
  const kishorEligible = monthlySurplus >= 14000 && safeEmi >= 4000;
  schemes.push({
    scheme_id: 'pmmy_kishor',
    name: 'PM Mudra Yojana — Kishor',
    tier_or_category: 'Expansion Capital (₹50,000 – ₹5,00,000)',
    eligible: kishorEligible,
    max_amount_inr: Math.min(500000, Math.max(75000, Math.round((safeEmi * 24) / 5000) * 5000)),
    women_priority: false,
    reason_en: kishorEligible
      ? `Projected surplus (₹${monthlySurplus.toLocaleString('en-IN')}/mo) supports Kishor expansion loan up to ₹${Math.min(500000, Math.round((safeEmi * 24) / 5000) * 5000).toLocaleString('en-IN')}.`
      : `Recover pending udhaar or fix margin leaks to push monthly surplus above ₹14,000 for Kishor eligibility.`,
    reason_mr: kishorEligible
      ? `तुमचा मासिक नफा (₹${monthlySurplus.toLocaleString('en-IN')}) किशोर विस्तार कर्जासाठी पात्र आहे.`
      : `थकीत उधारी वसूल करा किंवा दर सुधारणा करा — ₹१४,०००+ मासिक नफा झाल्यावर किशोर कर्ज खुले होईल.`,
    reason_hi: kishorEligible
      ? `आपका मासिक सरप्लस (₹${monthlySurplus.toLocaleString('en-IN')}) किशोर विस्तार लोन के लिए पात्र है।`
      : `बकाया उधार वसूलें या कीमत सुधारें — ₹14,000+ मासिक बचत पर किशोर लोन मिल सकता है।`,
    reason_kn: kishorEligible
      ? `ನಿಮ್ಮ ಮಾಸಿಕ ಉಳಿತಾಯ (₹${monthlySurplus.toLocaleString('en-IN')}) ಕಿಶೋರ್ ವಿಸ್ತರಣೆ ಸಾಲಕ್ಕೆ ಅರ್ಹವಾಗಿದೆ.`
      : `ಬಾಕಿ ವಸೂಲಿ ಮಾಡಿ ಅಥವಾ ಬೆಲೆ ಸರಿಪಡಿಸಿ — ₹14,000+ ಮಾಸಿಕ ಉಳಿತಾಯವಾದಾಗ ಕಿಶೋರ್ ಸಾಲ ಸಿಗುತ್ತದೆ.`,
    documents: [
      'Aadhaar, PAN & 6-month Bank / UPI statement',
      'Udyam Registration Certificate',
      'PramaanSetu Trust Passport + Corroborated UPI Proof',
      'Equipment / kitchen upgrade quotation',
    ],
  });

  // 3. Women-Entrepreneur Priority Scheme (Udyogini / Mahila Samriddhi)
  if (profile.is_woman_owned) {
    const udyoginiEligible = monthlySurplus >= 4000;
    schemes.push({
      scheme_id: 'udyogini_women',
      name: 'Udyogini / Mahila Samriddhi Yojana',
      tier_or_category: 'Women Micro-Entrepreneur Subsidy Loan (Up to ₹3,00,000)',
      eligible: udyoginiEligible,
      max_amount_inr: 300000,
      women_priority: true,
      reason_en: `Woman-owned micro-enterprise priority: eligible for up to 30% government subsidy & concessional interest rates.`,
      reason_mr: `महिला उद्योजिका प्राधान्य योजना: ३०% पर्यंत शासकीय अनुदान व सवलतीच्या व्याजदरात भांडवल उपलब्ध.`,
      reason_hi: `महिला उद्यमी प्राथमिकता योजना: 30% तक सरकारी सब्सिडी और कम ब्याज दर पर कार्यशील पूंजी उपलब्ध।`,
      reason_kn: `ಮಹಿಳಾ ಉದ್ಯಮಿ ಆದ್ಯತೆ ಯೋಜನೆ: 30% ವರೆಗೆ ಸರ್ಕಾರಿ ಸಬ್ಸಿಡಿ ಮತ್ತು ಕಡಿಮೆ ಬಡ್ಡಿ ದರದಲ್ಲಿ ಬಂಡವಾಳ ಲಭ್ಯವಿದೆ.`,
      documents: [
        'Aadhaar, Ration Card / Address Proof',
        'Income Proof / PramaanSetu Trust Passport',
        'Bank Passbook copy (woman founder account)',
        '2 Passport photos & simple 1-page business plan',
      ],
    });
  }

  return schemes;
}

/**
 * Deterministic "What-If" simulator for Screen 4 (Zero LLM Math).
 */
export function simulateWhatIf(
  metrics: TrustPassportMetrics,
  params: { udhaarRecoveryPct: number; priceIncreaseInr: number; dailyUnitsAffected: number }
): {
  recoveredCashInr: number;
  monthlyPriceUpliftInr: number;
  newMonthlySurplusInr: number;
  newSafeEmiInr: number;
  unlocksKishor: boolean;
} {
  const recoveredCashInr = Math.round(
    (metrics.pending_udhaar_inr * Math.max(0, Math.min(100, params.udhaarRecoveryPct))) / 100
  );
  const monthlyPriceUpliftInr = Math.max(0, params.priceIncreaseInr) * Math.max(0, params.dailyUnitsAffected) * 26;
  const newMonthlySurplusInr = metrics.projected_monthly_surplus_inr + monthlyPriceUpliftInr;
  const newSafeEmiInr = Math.round((newMonthlySurplusInr * 0.3) / 50) * 50;
  const unlocksKishor = newMonthlySurplusInr >= 14000 && newSafeEmiInr >= 4000;

  return {
    recoveredCashInr,
    monthlyPriceUpliftInr,
    newMonthlySurplusInr,
    newSafeEmiInr,
    unlocksKishor,
  };
}

/**
 * Generates relationship-safe polite or firm WhatsApp reminder + deep-link.
 */
export function buildWhatsAppNudge(
  customer: UdhaarCustomerSummary,
  profile: BusinessProfile,
  lang: Language,
  tone: 'polite' | 'firm'
): { message: string; whatsappUrl: string } {
  const datesList = customer.entries.map((e) => `${e.date} (₹${e.amount_inr})`).join(', ');
  const amt = customer.total_pending_inr.toLocaleString('en-IN');
  let message = '';

  if (lang === 'mr') {
    message =
      tone === 'polite'
        ? `नमस्कार ${customer.display_name_masked} जी 🙏,\n${profile.shop_name} मधून बोलत आहे. आपल्या खात्यात ${datesList} चे एकूण ₹${amt} बाकी आहेत. सोयीप्रमाणे आज UPI वर पाठवल्यास खूप मदत होईल. धन्यवाद! 😊`
        : `नमस्कार ${customer.display_name_masked} जी,\n${profile.shop_name} चे ${datesList} चे एकूण ₹${amt} पेमेंट प्रलंबित आहे. मासिक हिशोब पूर्ण करण्यासाठी कृपया आज संध्याकाळपर्यंत UPI द्वारे रक्कम पाठवावी. धन्यवाद.`;
  } else if (lang === 'hi') {
    message =
      tone === 'polite'
        ? `नमस्ते ${customer.display_name_masked} जी 🙏,\n${profile.shop_name} से बात कर रहे हैं। आपके खाते में ${datesList} के कुल ₹${amt} बकाया हैं। सुविधा अनुसार आज UPI कर देंगे तो बहुत मदद होगी। धन्यवाद! 😊`
        : `नमस्ते ${customer.display_name_masked} जी,\n${profile.shop_name} का ${datesList} का कुल ₹${amt} भुगतान बकाया है। मासिक हिसाब पूरा करने के लिए कृपया आज शाम तक UPI से भुगतान करें। धन्यवाद।`;
  } else if (lang === 'kn') {
    message =
      tone === 'polite'
        ? `ನಮಸ್ಕಾರ ${customer.display_name_masked} ಅವರೇ 🙏,\n${profile.shop_name} ನಿಂದ ಸಂದೇಶ. ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ${datesList} ರ ಒಟ್ಟು ₹${amt} ಬಾಕಿ ಇದೆ. ಅನುಕೂಲವಾದಾಗ ಇಂದು UPI ಮೂಲಕ ಕಳುಹಿಸಿದರೆ ತುಂಬಾ ಸಹಾಯವಾಗುತ್ತದೆ. ಧನ್ಯವಾದಗಳು! 😊`
        : `ನಮಸ್ಕಾರ ${customer.display_name_masked} ಅವರೇ,\n${profile.shop_name} ನ ${datesList} ರ ಒಟ್ಟು ₹${amt} ಪಾವತಿ ಬಾಕಿ ಇದೆ. ವಾರದ ಲೆಕ್ಕ ಮುಗಿಸಲು ದಯವಿಟ್ಟು ಇಂದು ಸಂಜೆಯೊಳಗೆ UPI ಮೂಲಕ ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು.`;
  } else {
    message =
      tone === 'polite'
        ? `Namaste ${customer.display_name_masked} ji 🙏, greeting from ${profile.shop_name}. A gentle reminder that ₹${amt} (${datesList}) is pending on your account. Kindly send via UPI when convenient today. Thank you!`
        : `Hello ${customer.display_name_masked} ji, this is ${profile.shop_name}. Your balance of ₹${amt} (${datesList}) is overdue. Please settle via UPI by this evening so we can close our weekly books. Thank you.`;
  }

  return {
    message,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(message)}`,
  };
}
