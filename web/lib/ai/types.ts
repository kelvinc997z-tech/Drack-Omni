import type { Channel, OrderStatus } from "../types";

// AI data kept in the tenant document (DB.ai, optional: older documents load without it).
// Only results and counters are stored; prompts are never stored or logged.

export const AGENT_DECISIONS = ["CONFIRM_PAYMENT", "ARRANGE_SHIPMENT", "HAND_TO_COURIER", "HOLD"] as const;
export type AgentDecision = (typeof AGENT_DECISIONS)[number];
export const AGENT_PRIORITIES = ["HIGH", "NORMAL", "LOW"] as const;
export type AgentPriority = (typeof AGENT_PRIORITIES)[number];

export type AgentExecution = { at: string; by: string; ok: boolean; message: string };

export type AgentAction = {
  orderId: string;
  externalOrderId: string;
  decision: AgentDecision;
  reason: string;
  priority: AgentPriority;
  /** Order status when the plan was made; execution requires it to be unchanged. */
  statusAtPlan: OrderStatus;
  execution?: AgentExecution;
};

export type AgentPlan = {
  id: string;
  createdAt: string;
  createdBy: string;
  model: string;
  summary: string;
  riskAlert: string | null;
  options: { includeUnpaid: boolean; includeReady: boolean };
  actions: AgentAction[];
  /** The reply was unusable: every order was set to HOLD. */
  fallback?: boolean;
};

export type AiFeature = "agent" | "mapping" | "forecast" | "insight" | "seo";

export type AiAuditEntry = {
  id: string;
  at: string;
  by: string;
  feature: AiFeature;
  /** What was done, e.g. "Atur pengiriman", "Mapping ke SKU-1", "Judul diterapkan". */
  action: string;
  /** Order number, listing title or SKU it was done to. */
  target: string;
  ok: boolean;
  message: string;
  planId?: string;
};

export const MATCH_TYPES = ["EXACT_MATCH", "VARIANT_MATCH", "BUNDLE_PRIMARY", "REVIEW_NEEDED"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

export type MappingSuggestion = {
  listingId: string;
  title: string;
  storeId: string;
  sku: string;
  matchType: MatchType;
  confidence: number;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  decidedAt?: string;
  decidedBy?: string;
  /** Why accepting failed or was skipped (listing mapped meanwhile, SKU deleted). */
  note?: string;
};

export type MappingRun = { id: string; createdAt: string; createdBy: string; model: string; summary: string; items: MappingSuggestion[] };

export const FORECAST_CONFIDENCE = ["TINGGI", "SEDANG", "RENDAH"] as const;
export type ForecastConfidence = (typeof FORECAST_CONFIDENCE)[number];
export type ForecastNote = { sku: string; baseQty: number; adjustedQty: number; note: string; confidence: ForecastConfidence };
export type ForecastRun = { id: string; createdAt: string; createdBy: string; model: string; headline: string; summary: string; actionSteps: string[]; items: ForecastNote[] };

export type InsightFigures = {
  from: string;
  to: string;
  orders: number;
  revenue: number;
  profit: number;
  aov: number;
  cancelled: number;
  prevOrders: number;
  prevRevenue: number;
};

export type InsightRun = {
  /** `${period}:${YYYY-MM-DD}`: one cached insight per period per day (Asia/Jakarta). */
  key: string;
  period: string;
  createdAt: string;
  createdBy: string;
  model: string;
  headline: string;
  summary: string;
  trends: string[];
  bestStores: string[];
  bestSkus: string[];
  anomalies: string[];
  recommendations: string[];
  figures: InsightFigures;
};

export type SeoChannelCopy = { channel: Channel; title: string; titleLimit: number; description: string; keywords: string[]; trimmed: boolean };
export type SeoRun = { id: string; sku: string; createdAt: string; createdBy: string; model: string; rationale: string; channels: SeoChannelCopy[] };

export type AiUsageCounter = { calls: number; errors: number; inputTokens: number; outputTokens: number };
/** Usage per day (YYYY-MM-DD, Asia/Jakarta) per feature. */
export type AiUsage = Record<string, Partial<Record<AiFeature, AiUsageCounter>>>;

export type AiState = {
  plans?: AgentPlan[];
  audit?: AiAuditEntry[];
  mapping?: MappingRun | null;
  forecast?: ForecastRun | null;
  insights?: InsightRun[];
  seo?: SeoRun[];
  usage?: AiUsage;
};
