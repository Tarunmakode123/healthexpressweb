import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

/**
 * HealthExpress AI Chatbot — Phase 9: Token Usage, Cost Estimation,
 * Shared Rate Limiting, Budget Protection & FAQ Caching.
 *
 * NOTE: Configured model prices are estimated USD rates (pricingDate: "2026-03")
 * and should be confirmed periodically against official Gemini / OpenAI invoices.
 */

export const SITE_CONTENT_VERSION = "2026-12-16-v1";

export interface ModelPricingRate {
  inputPer1M: number;
  outputPer1M: number;
  cachedInputPer1M: number;
}

export const MODEL_PRICING_CONFIG: {
  currency: "USD";
  pricingDate: string;
  pricingStatus: "ESTIMATED_CONFIRM_WITH_PROVIDER_INVOICE";
  models: Record<string, ModelPricingRate>;
} = {
  currency: "USD",
  pricingDate: "2026-03",
  pricingStatus: "ESTIMATED_CONFIRM_WITH_PROVIDER_INVOICE",
  models: {
    "gemini-2.5-flash": {
      inputPer1M: Number(Deno.env.get("GEMINI_INPUT_PRICE_PER_1M") || 0.30),
      outputPer1M: Number(Deno.env.get("GEMINI_OUTPUT_PRICE_PER_1M") || 2.50),
      cachedInputPer1M: Number(Deno.env.get("GEMINI_CACHED_PRICE_PER_1M") || 0.03),
    },
    "gpt-4o-mini": {
      inputPer1M: Number(Deno.env.get("OPENAI_INPUT_PRICE_PER_1M") || 0.15),
      outputPer1M: Number(Deno.env.get("OPENAI_OUTPUT_PRICE_PER_1M") || 0.60),
      cachedInputPer1M: Number(Deno.env.get("OPENAI_CACHED_PRICE_PER_1M") || 0.075),
    },
  },
};

export const BUDGET_LIMITS_CONFIG = {
  monthlyBudgetUsd: Number(Deno.env.get("AI_MONTHLY_BUDGET_USD") || 25.0),
  dailyBudgetUsd: Number(Deno.env.get("AI_DAILY_BUDGET_USD") || 2.5),
  warningThresholdPct: Number(Deno.env.get("AI_WARNING_THRESHOLD_PCT") || 70),
  highAlertThresholdPct: Number(Deno.env.get("AI_HIGH_ALERT_THRESHOLD_PCT") || 85),
  safetyReserveUsd: Number(Deno.env.get("AI_SAFETY_RESERVE_USD") || 0.05),
  ipWindowSeconds: Number(Deno.env.get("AI_IP_WINDOW_SECONDS") || 600),
  ipMaxRequests: Number(Deno.env.get("AI_IP_MAX_REQUESTS") || 10),
  sessionDailyMaxRequests: Number(Deno.env.get("AI_SESSION_DAILY_MAX_REQUESTS") || 40),
  faqCacheTtlSeconds: Number(Deno.env.get("AI_FAQ_CACHE_TTL_SECONDS") || 1200),
};

export interface TokenCallSample {
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens: number | null;
  totalTokens: number | null;
}

export interface AggregatedUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  cachedTokens: number | null;
  totalTokens: number | null;
  callCount: number;
  estimatedCostUsd: number;
}

export class UsageAccumulator {
  private inputSum = 0;
  private outputSum = 0;
  private cachedSum = 0;
  private totalSum = 0;
  private hasInput = false;
  private hasOutput = false;
  private hasCached = false;
  private hasTotal = false;
  public callCount = 0;
  public estimatedCostUsd = 0;

  record(model: string, sample: TokenCallSample): void {
    this.callCount += 1;
    if (sample.inputTokens !== null) {
      this.hasInput = true;
      this.inputSum += sample.inputTokens;
    }
    if (sample.outputTokens !== null) {
      this.hasOutput = true;
      this.outputSum += sample.outputTokens;
    }
    if (sample.cachedTokens !== null) {
      this.hasCached = true;
      this.cachedSum += sample.cachedTokens;
    }
    if (sample.totalTokens !== null) {
      this.hasTotal = true;
      this.totalSum += sample.totalTokens;
    }
    this.estimatedCostUsd += calculateCallCostUsd(model, sample);
  }

  summary(): AggregatedUsage {
    return {
      inputTokens: this.hasInput ? this.inputSum : null,
      outputTokens: this.hasOutput ? this.outputSum : null,
      cachedTokens: this.hasCached ? this.cachedSum : null,
      totalTokens: this.hasTotal ? this.totalSum : null,
      callCount: this.callCount,
      estimatedCostUsd: Number(this.estimatedCostUsd.toFixed(6)),
    };
  }
}

function toIntOrNull(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? Math.trunc(val) : null;
}

export function extractGeminiUsage(data: Record<string, unknown>): TokenCallSample {
  const meta = (data.usageMetadata && typeof data.usageMetadata === "object")
    ? (data.usageMetadata as Record<string, unknown>)
    : null;
  if (!meta) {
    return { inputTokens: null, outputTokens: null, cachedTokens: null, totalTokens: null };
  }
  return {
    inputTokens: toIntOrNull(meta.promptTokenCount),
    outputTokens: toIntOrNull(meta.candidatesTokenCount),
    cachedTokens: toIntOrNull(meta.cachedContentTokenCount),
    totalTokens: toIntOrNull(meta.totalTokenCount),
  };
}

export function extractOpenAiUsage(data: Record<string, unknown>): TokenCallSample {
  const usage = (data.usage && typeof data.usage === "object")
    ? (data.usage as Record<string, unknown>)
    : null;
  if (!usage) {
    return { inputTokens: null, outputTokens: null, cachedTokens: null, totalTokens: null };
  }
  const details = (usage.prompt_tokens_details && typeof usage.prompt_tokens_details === "object")
    ? (usage.prompt_tokens_details as Record<string, unknown>)
    : null;
  return {
    inputTokens: toIntOrNull(usage.prompt_tokens),
    outputTokens: toIntOrNull(usage.completion_tokens),
    cachedTokens: details ? toIntOrNull(details.cached_tokens) : null,
    totalTokens: toIntOrNull(usage.total_tokens),
  };
}

export function calculateCallCostUsd(model: string, sample: TokenCallSample): number {
  const rates = MODEL_PRICING_CONFIG.models[model];
  if (!rates) return 0;

  const input = sample.inputTokens ?? 0;
  const output = sample.outputTokens ?? 0;
  const cached = Math.min(input, sample.cachedTokens ?? 0);
  const nonCachedInput = Math.max(0, input - cached);

  const cost =
    (nonCachedInput / 1_000_000) * rates.inputPer1M +
    (cached / 1_000_000) * rates.cachedInputPer1M +
    (output / 1_000_000) * rates.outputPer1M;

  return Number(cost.toFixed(6));
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getIstDateAndMonth(): { istDate: string; istMonth: string } {
  const istMs = Date.now() + 330 * 60 * 1000;
  const iso = new Date(istMs).toISOString();
  return {
    istDate: iso.slice(0, 10),
    istMonth: iso.slice(0, 7),
  };
}

// ============================================================================
// IN-MEMORY FALLBACKS (Used when Phase 9 SQL migration is not yet deployed)
// ============================================================================

const memoryRateBuckets = new Map<string, { count: number; expiresAt: number }>();
const memoryBudgetPeriods = new Map<string, { spent: number; reserved: number; requests: number }>();
const memoryFaqCache = new Map<string, { version: string; expiresAt: number; payload: Record<string, unknown> }>();

function checkMemoryRateLimit(ipHash: string, sessionHash: string | null): { allowed: boolean; reason?: string } {
  const now = Date.now();
  const windowMs = Math.max(60, BUDGET_LIMITS_CONFIG.ipWindowSeconds) * 1000;
  const windowEpoch = Math.floor(now / windowMs);
  const ipKey = `ip:${ipHash}:${windowEpoch}`;

  const ipEntry = memoryRateBuckets.get(ipKey);
  if (!ipEntry || ipEntry.expiresAt < now) {
    memoryRateBuckets.set(ipKey, { count: 1, expiresAt: now + windowMs + 60_000 });
  } else {
    ipEntry.count += 1;
    if (ipEntry.count > BUDGET_LIMITS_CONFIG.ipMaxRequests) {
      return { allowed: false, reason: "IP_RATE_LIMIT" };
    }
  }

  if (sessionHash) {
    const { istDate } = getIstDateAndMonth();
    const sessKey = `sess:${sessionHash}:${istDate}`;
    const sessEntry = memoryRateBuckets.get(sessKey);
    if (!sessEntry || sessEntry.expiresAt < now) {
      memoryRateBuckets.set(sessKey, { count: 1, expiresAt: now + 26 * 3600 * 1000 });
    } else {
      sessEntry.count += 1;
      if (sessEntry.count > BUDGET_LIMITS_CONFIG.sessionDailyMaxRequests) {
        return { allowed: false, reason: "SESSION_DAILY_LIMIT" };
      }
    }
  }

  return { allowed: true };
}

export async function checkSharedRateLimit(
  supabase: SupabaseClient | null,
  ipHash: string,
  sessionHash: string | null,
): Promise<{ allowed: boolean; reason?: string }> {
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc("ai_check_and_consume_rate_limit", {
        p_ip_hash: ipHash,
        p_session_hash: sessionHash,
      });
      if (!error && data && typeof data === "object") {
        const res = data as Record<string, unknown>;
        return {
          allowed: Boolean(res.allowed),
          reason: typeof res.reason === "string" ? res.reason : undefined,
        };
      }
    } catch {
      // Fall back to in-memory if RPC is not yet deployed
    }
  }
  return checkMemoryRateLimit(ipHash, sessionHash);
}

export interface BudgetReservation {
  allowed: boolean;
  reservedUsd: number;
  alertLevel: "normal" | "warning" | "high" | "reached";
  utilizationPct: number;
  reason?: string;
}

export async function reserveSharedBudget(
  supabase: SupabaseClient | null,
  istDate: string,
  istMonth: string,
  requestId?: string,
): Promise<BudgetReservation> {
  const dayKey = `day:${istDate}`;
  const monthKey = `month:${istMonth}`;
  const reserveUsd = BUDGET_LIMITS_CONFIG.safetyReserveUsd;

  if (supabase) {
    try {
      const { data, error } = await supabase.rpc("ai_reserve_budget", {
        p_day_key: dayKey,
        p_month_key: monthKey,
        p_reserve_usd: reserveUsd,
        p_request_id: requestId || null,
        p_ttl_seconds: 90,
      });
      if (!error && data && typeof data === "object") {
        const res = data as Record<string, unknown>;
        return {
          allowed: Boolean(res.allowed),
          reservedUsd: Boolean(res.allowed) ? Number(res.reserved_usd ?? reserveUsd) : 0,
          alertLevel: (res.alert_level as BudgetReservation["alertLevel"]) || "normal",
          utilizationPct: Number(res.utilization_pct ?? 0),
          reason: typeof res.reason === "string" ? res.reason : undefined,
        };
      }
    } catch {
      // Fall back to in-memory if RPC is not yet deployed
    }
  }

  const dayState = memoryBudgetPeriods.get(dayKey) || { spent: 0, reserved: 0, requests: 0 };
  const monthState = memoryBudgetPeriods.get(monthKey) || { spent: 0, reserved: 0, requests: 0 };
  const utilPct = BUDGET_LIMITS_CONFIG.monthlyBudgetUsd > 0
    ? Number((((monthState.spent + monthState.reserved) / BUDGET_LIMITS_CONFIG.monthlyBudgetUsd) * 100).toFixed(2))
    : 100;

  if (
    utilPct >= 100 ||
    monthState.spent + monthState.reserved + reserveUsd > BUDGET_LIMITS_CONFIG.monthlyBudgetUsd ||
    dayState.spent + dayState.reserved + reserveUsd > BUDGET_LIMITS_CONFIG.dailyBudgetUsd
  ) {
    return {
      allowed: false,
      reservedUsd: 0,
      alertLevel: "reached",
      utilizationPct: Math.min(100, utilPct),
      reason: dayState.spent + dayState.reserved + reserveUsd > BUDGET_LIMITS_CONFIG.dailyBudgetUsd
        ? "DAILY_BUDGET_REACHED"
        : "MONTHLY_BUDGET_REACHED",
    };
  }

  dayState.reserved += reserveUsd;
  monthState.reserved += reserveUsd;
  memoryBudgetPeriods.set(dayKey, dayState);
  memoryBudgetPeriods.set(monthKey, monthState);

  const alertLevel: BudgetReservation["alertLevel"] =
    utilPct >= BUDGET_LIMITS_CONFIG.highAlertThresholdPct
      ? "high"
      : utilPct >= BUDGET_LIMITS_CONFIG.warningThresholdPct
      ? "warning"
      : "normal";

  return { allowed: true, reservedUsd: reserveUsd, alertLevel, utilizationPct: utilPct };
}

export async function finalizeUsageAndReleaseBudget(
  supabase: SupabaseClient | null,
  params: {
    requestId: string;
    istDate: string;
    istMonth: string;
    reservedUsd: number;
    estimatedCostUsd: number;
    sessionHash: string | null;
    provider: string;
    model: string | null;
    inputTokens: number | null;
    outputTokens: number | null;
    cachedTokens: number | null;
    totalTokens: number | null;
    toolRoundCount: number;
    cacheHit: boolean;
    status: "success" | "rate_limited" | "budget_blocked" | "provider_error" | "safety_blocked";
    latencyMs: number;
    errorCategory?: string | null;
  },
): Promise<void> {
  const dayKey = `day:${params.istDate}`;
  const monthKey = `month:${params.istMonth}`;

  const dayState = memoryBudgetPeriods.get(dayKey) || { spent: 0, reserved: 0, requests: 0 };
  dayState.reserved = Math.max(0, dayState.reserved - params.reservedUsd);
  dayState.spent += Math.max(0, params.estimatedCostUsd);
  dayState.requests += 1;
  memoryBudgetPeriods.set(dayKey, dayState);

  const monthState = memoryBudgetPeriods.get(monthKey) || { spent: 0, reserved: 0, requests: 0 };
  monthState.reserved = Math.max(0, monthState.reserved - params.reservedUsd);
  monthState.spent += Math.max(0, params.estimatedCostUsd);
  monthState.requests += 1;
  memoryBudgetPeriods.set(monthKey, monthState);

  if (!supabase) return;
  try {
    await supabase.rpc("ai_finalize_usage", {
      p_request_id: params.requestId,
      p_usage_date: params.istDate,
      p_usage_month: params.istMonth,
      p_day_key: dayKey,
      p_month_key: monthKey,
      p_reserved_usd: params.reservedUsd,
      p_estimated_cost_usd: params.estimatedCostUsd,
      p_session_hash: params.sessionHash,
      p_provider: params.provider,
      p_model: params.model,
      p_input_tokens: params.inputTokens,
      p_output_tokens: params.outputTokens,
      p_cached_tokens: params.cachedTokens,
      p_total_tokens: params.totalTokens,
      p_tool_round_count: params.toolRoundCount,
      p_cache_hit: params.cacheHit,
      p_status: params.status,
      p_latency_ms: params.latencyMs,
      p_error_category: params.errorCategory || null,
    });
  } catch {
    // Non-blocking: never fail customer response if usage logging is unavailable
  }
}

// ============================================================================
// FAQ & WEBSITE KNOWLEDGE CACHING (Strict non-commercial, non-PII guard)
// ============================================================================

export function detectQueryLanguage(query: string): "hi" | "en" {
  const q = query.toLowerCase();
  if (/[\u0900-\u097F]/.test(q) || /\b(kya|hai|hain|mein|kaise|kitna|milta|kaun|kahan|chahiye)\b/.test(q)) {
    return "hi";
  }
  return "en";
}

export function isCacheableFaqQuery(
  query: string,
  historyLength: number,
  userContext: { pincode?: string | null },
): boolean {
  if (historyLength > 0 || userContext.pincode) return false;

  const q = query.toLowerCase();
  // Never cache commercial/time-sensitive/personal queries
  const uncacheablePatterns = [
    /\b(price|cost|rate|mrp|discount|charge|fee|quotation|estimate)\b/,
    /\b(cbc|hba1c|thyroid|lipid|liver|kidney|vitamin|blood|urine|scan|mri|ct|xray|x-ray|ultrasound|ecg|package|test|lab)\b/,
    /\b(pincode|pin code|slot|slots|tomorrow|today|available|availability|timing|schedule|book|booking)\b/,
    /\b(my |order|cancel|refund|report|prescription|payment|wallet|coins|track)\b/,
    /\b[1-9][0-9]{5}\b/,
  ];
  if (uncacheablePatterns.some((rx) => rx.test(q))) return false;

  // Cache only clearly informational website FAQ queries
  const faqPatterns = [
    /\b(founder|founded|ceo|neha|about|who are you|what is healthexpress|what is health express)\b/,
    /\b(how does health ?express work|how it works|contact|helpline|whatsapp|address|office|hours)\b/,
    /\b(telemedicine|privacy policy|terms|cookie|consent)\b/,
  ];
  return faqPatterns.some((rx) => rx.test(q));
}

export async function buildFaqCacheKey(query: string): Promise<{ cacheKey: string; lang: "hi" | "en" }> {
  const lang = detectQueryLanguage(query);
  const normalized = query.toLowerCase().replace(/[^a-z0-9\u0900-\u097F\s]/g, " ").replace(/\s+/g, " ").trim();
  const hash = await sha256Hex(`${SITE_CONTENT_VERSION}:${lang}:${normalized}`);
  return { cacheKey: `faq:${hash}`, lang };
}

export async function getCachedFaqResponse(
  supabase: SupabaseClient | null,
  cacheKey: string,
): Promise<Record<string, unknown> | null> {
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc("ai_get_faq_cache", {
        p_cache_key: cacheKey,
        p_content_version: SITE_CONTENT_VERSION,
      });
      if (!error && data && typeof data === "object") {
        return data as Record<string, unknown>;
      }
    } catch {
      // Fall back to in-memory cache
    }
  }

  const entry = memoryFaqCache.get(cacheKey);
  if (entry && entry.version === SITE_CONTENT_VERSION && entry.expiresAt > Date.now()) {
    return entry.payload;
  }
  return null;
}

export async function setCachedFaqResponse(
  supabase: SupabaseClient | null,
  cacheKey: string,
  lang: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const ttl = BUDGET_LIMITS_CONFIG.faqCacheTtlSeconds;
  memoryFaqCache.set(cacheKey, {
    version: SITE_CONTENT_VERSION,
    expiresAt: Date.now() + ttl * 1000,
    payload,
  });

  if (!supabase) return;
  try {
    await supabase.rpc("ai_set_faq_cache", {
      p_cache_key: cacheKey,
      p_content_version: SITE_CONTENT_VERSION,
      p_language_tag: lang,
      p_response_payload: payload,
      p_ttl_seconds: ttl,
    });
  } catch {
    // Non-blocking
  }
}
