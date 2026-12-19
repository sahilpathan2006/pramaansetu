export type Language = 'mr' | 'hi' | 'kn' | 'en';

export type BusinessCategory =
  | 'home_tiffin'
  | 'kirana'
  | 'tailoring'
  | 'local_repair'
  | 'beauty_salon'
  | 'snacks_bakery'
  | 'produce_dairy'
  | 'garments_handicrafts'
  | 'tuition_services'
  | 'other';

export type PrimaryObjective = 'mudra_loan' | 'b2b_orders' | 'udhaar_margins';

export type SourceType = 'KHATA_IMAGE' | 'UPI_SCREENSHOT' | 'WHATSAPP_CHAT' | 'VOICE_NOTE';

export type TransactionCategory = 'INFLOW_SETTLED' | 'OPERATING_EXPENSE' | 'PENDING_UDHAAR';

export type PaymentChannel = 'UPI' | 'CASH' | 'UDHAAR' | 'UNKNOWN';

export type ProofTier =
  | 'TIER_1_CORROBORATED'
  | 'TIER_2_ORDER_BACKED'
  | 'TIER_3_SELF_DECLARED';

export type ReconciliationStatus =
  | 'ACTIVE'
  | 'CORROBORATED_MERGED'
  | 'DUPLICATE_DROPPED'
  | 'UDHAAR_SETTLED';

/**
 * Normalized bounding box [ymin, xmin, ymax, xmax] on a 0-1000 scale,
 * matching Gemini 2.5 Flash native 2D object localization coordinates.
 */
export type BoundingBox2D = [number, number, number, number];

export interface EvidenceArtifact {
  source_id: string;
  source_type: SourceType;
  label: string;
  mime_type: string;
  /** Data URL for images/audio or plain text for WhatsApp/transcripts */
  preview_url?: string;
  raw_text?: string;
  masked_text?: string;
  captured_at: string;
  pii_redacted_count?: number;
}

export interface BusinessProfile {
  shop_name: string;
  founder_name: string;
  category: BusinessCategory;
  custom_category_label?: string;
  objective: PrimaryObjective;
  city_area: string;
  is_woman_owned: boolean;
}

export interface ExtractedTransaction {
  tx_id: string;
  source_id: string;
  source_type: SourceType;
  date: string; // YYYY-MM-DD
  raw_counterparty: string;
  canonical_latin_name: string;
  counterparty_masked: string;
  raw_item_note: string;
  item_key?: string;
  quantity?: number;
  unit_price_inr?: number;
  amount_inr: number;
  category: TransactionCategory;
  payment_channel: PaymentChannel;
  upi_utr?: string | null;
  confidence: number; // 0 to 1
  needs_review: boolean;
  review_reason?: string | null;
  box_2d?: BoundingBox2D | null;
  source_excerpt?: string | null;
}

export interface EditAuditRecord {
  field: 'amount_inr' | 'category' | 'counterparty_masked' | 'date';
  original_value: string | number;
  edited_value: string | number;
  edited_at: string;
}

export interface ReconciledTransaction extends ExtractedTransaction {
  proof_tier: ProofTier;
  reconciliation_status: ReconciliationStatus;
  /** Linked supporting evidence IDs (e.g., both KHATA and UPI when corroborated) */
  linked_source_ids: string[];
  linked_tx_ids: string[];
  linked_boxes: Array<{
    source_id: string;
    box_2d?: BoundingBox2D | null;
    label: string;
    excerpt?: string | null;
  }>;
  reconciliation_note?: string | null;
  user_confirmed: boolean;
  edit_history: EditAuditRecord[];
}

export interface ReconciliationEvent {
  event_id: string;
  type: 'CORROBORATED' | 'EXACT_UTR_DUPLICATE' | 'UDHAAR_SETTLED';
  primary_tx_id: string;
  secondary_tx_id: string;
  amount_inr: number;
  summary_en: string;
  summary_mr: string;
  summary_hi: string;
  summary_kn: string;
}

export type AliasRelationType = 'NICKNAME' | 'FAMILY_PROXY' | 'SUPPLIER_TRADE_NAME';

export interface ShopAliasEntry {
  alias_id: string;
  khata_alias: string;
  canonical_alias: string;
  upi_name: string;
  canonical_upi: string;
  relation_type: AliasRelationType;
  created_at: string;
  is_seed?: boolean;
}

export type PossibleMatchKind =
  | 'CORROBORATION_PROXY'
  | 'UDHAAR_FULL_PROXY'
  | 'UDHAAR_BUNDLED_PROXY'
  | 'UDHAAR_PARTIAL_PROXY'
  | 'AMBIGUOUS_NAME';

export interface PossibleMatchCandidate {
  candidate_id: string;
  match_kind: PossibleMatchKind;
  primary_tx_id: string;
  secondary_tx_ids: string[];
  upi_counterparty: string;
  khata_counterparty: string;
  upi_amount_inr: number;
  khata_amount_inr: number;
  remaining_udhaar_after_inr?: number;
  suggested_relation: AliasRelationType;
  reason_en: string;
  reason_mr: string;
  reason_hi: string;
  reason_kn: string;
}

export interface UdhaarCustomerSummary {
  canonical_name: string;
  display_name_masked: string;
  total_pending_inr: number;
  oldest_date: string;
  entries: Array<{
    tx_id: string;
    date: string;
    item_note: string;
    amount_inr: number;
    source_id: string;
  }>;
}

export interface MarginLeakAlert {
  item_label: string;
  observed_unit_price_inr: number;
  estimated_unit_cost_inr: number;
  current_margin_pct: number;
  recommended_price_inr: number;
  monthly_uplift_inr: number;
  evidence_tx_ids: string[];
  explanation_en: string;
  explanation_mr: string;
  explanation_hi: string;
  explanation_kn: string;
}

export interface SchemeEligibility {
  scheme_id: string;
  name: string;
  tier_or_category: string;
  eligible: boolean;
  max_amount_inr: number;
  women_priority: boolean;
  reason_en: string;
  reason_mr: string;
  reason_hi: string;
  reason_kn: string;
  documents: string[];
}

export interface DailyCashFlowPoint {
  date: string;
  inflow_inr: number;
  expense_inr: number;
  udhaar_inr: number;
  net_inr: number;
}

export interface ForensicCheckItem {
  id: string;
  label: string;
  status: 'PASS' | 'WARN' | 'FLAG';
  score_impact: number;
  detail: string;
}

export interface ForensicReport {
  score: number;
  grade: 'A+' | 'A' | 'B' | 'C';
  summary: string;
  checks: ForensicCheckItem[];
}

export interface PaperworkPacket {
  udyam_nic_code: string;
  udyam_nic_description: string;
  udyam_enterprise_class: string;
  mudra_recommended_tier: 'Shishu' | 'Kishor';
  mudra_form_fields: Array<{ label: string; value: string; source: string }>;
  b2b_proposal_letter_en: string;
  b2b_proposal_letter_local: string;
}

export interface TrustPassportMetrics {
  observed_start_date: string;
  observed_end_date: string;
  active_operating_days: number;
  observed_span_days: number;
  data_coverage_level: 'LOW' | 'MEDIUM' | 'HIGH';
  /** Raw sum before deduplication/corroboration (shows why reconciliation matters) */
  raw_inflow_before_dedup_inr: number;
  duplicate_prevented_inr: number;
  /** Deterministic verified totals strictly over observed window */
  verified_inflow_inr: number;
  operating_expenses_inr: number;
  net_surplus_inr: number;
  profit_margin_pct: number;
  pending_udhaar_inr: number;
  settled_udhaar_count: number;
  /** Transparent monthly run-rate estimate derived from observed window */
  projected_monthly_inflow_inr: number;
  projected_monthly_surplus_inr: number;
  safe_monthly_emi_inr: number;
  /** Proof strength breakdown (% of verified inflow by tier) */
  tier_1_inflow_inr: number;
  tier_2_inflow_inr: number;
  tier_3_inflow_inr: number;
  tier_1_pct: number;
  tier_2_pct: number;
  tier_3_pct: number;
  /** Operational reliability indicators */
  repeat_customer_ratio_pct: number;
  repeat_customer_count: number;
  total_unique_customers: number;
  payment_realization_pct: number;
  daily_order_capacity_estimate: number;
  /** Anti-tamper transparency metrics */
  ai_unmodified_inflow_pct: number;
  human_edited_tx_count: number;
  corroborated_match_count: number;
  /** Traceability map: KPI key -> tx_ids backing that KPI */
  kpi_evidence_map: Record<string, string[]>;
  udhaar_customers: UdhaarCustomerSummary[];
  margin_leak: MarginLeakAlert | null;
  schemes: SchemeEligibility[];
  daily_cash_flow: DailyCashFlowPoint[];
  forensic_report: ForensicReport;
}

export interface ReconciliationResult {
  transactions: ReconciledTransaction[];
  events: ReconciliationEvent[];
  possible_matches: PossibleMatchCandidate[];
  metrics: TrustPassportMetrics;
}

export interface PilotFeedbackEntry {
  id: string;
  vendor_label: string;
  business_type: BusinessCategory;
  area: string;
  rating: 'easy' | 'okay' | 'hard';
  found_leak_or_udhaar: boolean;
  would_share_with_bank_or_buyer: boolean;
  time_to_passport_sec: number;
  quote_original: string;
  quote_english: string;
  language: Language;
  fix_shipped?: string;
  video_url?: string;
  created_at: string;
  is_seed?: boolean;
}

export interface SavedBusinessSnapshot {
  snapshot_id: string;
  saved_at: string;
  label: string;
  profile: BusinessProfile;
  verified_inflow_inr: number;
  operating_expenses_inr: number;
  net_surplus_inr: number;
  pending_udhaar_inr: number;
  forensic_score: number;
  active_days: number;
  expense_ratio_pct: number;
  transactions: ReconciledTransaction[];
  events: ReconciliationEvent[];
  raw_transactions: ExtractedTransaction[];
}

export interface CoFounderChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  cited_tx_ids?: string[];
  mode?: 'gemini_live' | 'deterministic_grounded';
  timestamp: string;
}
