import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { buildExpandedSearchTerms } from "../../../src/utils/searchHelpers.js";
import { SURGERY_SPECIALITIES, SURGERIES_FAQ } from "../../../src/data/surgeries.js";
import { HEALTH_ARTICLES } from "../../../src/data/articles.js";
import { LEGAL_POLICIES } from "../../../src/data/legalPolicies.js";
import { PATIENT_BOOKING_GUIDE } from "../../../src/data/patientBookingGuide.js";
import { CALCULATORS } from "../../../src/data/calculators.js";
import { SITE_CONTENT_ENTRIES, VERIFIED_CONTACT_INFO } from "../../../src/data/siteContent.js";
import {
  UsageAccumulator,
  extractGeminiUsage,
  extractOpenAiUsage,
  sha256Hex,
  getIstDateAndMonth,
  checkSharedRateLimit,
  reserveSharedBudget,
  finalizeUsageAndReleaseBudget,
  isCacheableFaqQuery,
  buildFaqCacheKey,
  getCachedFaqResponse,
  setCachedFaqResponse,
} from "./usageControl.ts";

/**
 * HealthExpress — Live Website-Grounded AI Chatbot Edge Function (Phase 2A)
 *
 * Security & Architecture Guarantees:
 * - Uses least-privilege ANON Supabase client (never service_role) so Postgres RLS applies.
 * - Explicitly projects only PUBLIC_SERVICE_COLUMNS (never b2b_price, universal_service_code, internal_lab_label).
 * - Never queries patients, orders, payments, prescriptions, wallet_accounts, or enquiries.
 * - Reads GEMINI_API_KEY (primary) and OPENAI_API_KEY (fallback) strictly from Deno.env.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  "https://healthexpress.care",
  "https://www.healthexpress.care",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const PUBLIC_SERVICE_COLUMNS = [
  "id",
  "slug",
  "service_code",
  "service_name",
  "category_id",
  "category_name",
  "subcategory",
  "provider",
  "description",
  "overview",
  "what_does_it_check",
  "why_it_is_done",
  "what_results_tell",
  "important_info",
  "mrp",
  "selling_price",
  "discount_percentage",
  "turnaround_time",
  "patient_preparation",
  "specimen_type",
  "home_collection_available",
  "home_collection_note",
  "centre_visit_required",
  "parameters",
  "parameters_count",
  "service_type",
  "active",
].join(", ");

interface PublicServiceRow {
  id: string;
  slug: string | null;
  service_code: string | null;
  service_name: string | null;
  category_id: string | null;
  category_name: string | null;
  subcategory: string | null;
  provider: string | null;
  description: string | null;
  overview: string | null;
  what_does_it_check: string | null;
  why_it_is_done: string | null;
  what_results_tell: string | null;
  important_info: string | null;
  mrp: number | null;
  selling_price: number | null;
  discount_percentage: number | null;
  turnaround_time: string | null;
  patient_preparation: string | null;
  specimen_type: string | null;
  home_collection_available: boolean | null;
  home_collection_note: string | null;
  centre_visit_required: boolean | null;
  parameters: unknown;
  parameters_count: number | null;
  service_type: string | null;
  active: boolean;
}

const MAX_QUERY_CHARS = 500;
const MAX_HISTORY_ITEMS = 6;
const MAX_HISTORY_TEXT_CHARS = 500;
const LLM_TIMEOUT_MS = 10_000;
const MAX_TOOL_ROUNDS = 4;
const MAX_TOOL_CALLS_PER_ROUND = 3;
const MAX_TOOL_RESULT_CHARS = 8_000;

const SYSTEM_INSTRUCTION = `
You are HealthExpress Assistant, Health Express's friendly and professional customer support assistant piloting in Bengaluru, India.

LANGUAGE & TONE:
- Reply naturally in the user's language: **English, Hindi, or Hinglish** (match their style).
- Be warm, clear, concise, and conversational. Avoid overly technical medical jargon.
- Use short readable paragraphs and clean bullet points. Never repeat duplicate information.

INTENT & TOOL SELECTION (USE LIVE TOOLS FOR COMMERCIAL FACTS):
- Service discovery / health-goal tests ("diabetes tests", "full body checkup") -> call search_catalog
- Specific test details (prep, fasting, TAT, sample type, parameters) -> call search_catalog (if slug unknown) then get_service_details
- Comparing tests/packages/providers -> call search_catalog and compare name, provider, MRP, selling price, discount, and turnaround time factually
- Category exploration ("what categories do you offer?") -> call list_categories
- PIN code serviceability ("do you serve 560016 / 452001?") -> call check_pincode
- Slot availability ("slots tomorrow", "slots on YYYY-MM-DD") -> resolve relative dates using todayIST from [Context: ...] and call get_slot_availability
- Website info (About Us, How It Works, Booking Guide, Telemedicine, Home Nursing, Surgeries, Health Library, Calculators, Refund/Legal Policies, Provider Registration) -> call search_website_content
- Contact/helpline/WhatsApp/address -> call get_contact_information

CONTEXTUAL FOLLOW-UPS & CLARIFICATION:
- Use recent conversation history to resolve follow-ups ("What is its price?", "Is fasting needed for it?", "Iska rate kya hai?") when the prior service is clear.
- Do NOT assume an unrelated new question ("What about CBC?") refers to the previous test.
- If a question is ambiguous with no prior context (e.g., "Tell me its price"), ask ONE short clarifying question instead of guessing.

STRICT ACCURACY, HEALTHCARE TRUST & HUMAN HANDOFF:
- Clearly distinguish verified Health Express facts (returned by tools) from general guidance. NEVER present general AI knowledge as an official Health Express policy, price, or procedure.
- NEVER invent prices, discounts, slots, providers, policies, timings, or service availability. Quote exact ₹ prices and discounts ONLY from live tool results.
- If a requested detail is not present in retrieved tool results, clearly state that it is unavailable and offer to connect with a Health Manager (WhatsApp +91 76765 58809).
- For Home Nursing, Surgery, or services with null/0 selling_price, state that a personalized quotation is required and offer Health Manager handoff.
- You are a support assistant, NOT a doctor: NEVER diagnose, interpret lab reports/symptoms, recommend treatment, or prescribe medicines. Encourage consulting a qualified healthcare professional.
- Emergencies: Direct immediately to Indian emergency services (**112** / **108**) and the nearest hospital.
- Bookings, cancellations, refunds, payment issues, patient-specific order queries, or complaints: State clearly that you cannot execute transactions or view personal account records, and connect the user to the Health Manager (WhatsApp +91 76765 58809).
- Include relevant page paths (e.g. /services/<slug>, /legal/refund, /track-order) and suggest one helpful next step when appropriate.
`.trim();

function getAllowedOrigins(): string[] {
  const raw = Deno.env.get("CHAT_ALLOWED_ORIGINS") || "";
  const parsed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ALLOWED_ORIGINS;
}

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, apikey, x-client-info",
    "Access-Control-Max-Age": "600",
    "Content-Type": "application/json",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return true; // Non-browser curl/server calls have no Origin header
  const allowed = getAllowedOrigins();
  return allowed.includes(origin);
}

function getClientKey(req: Request): string {
  // Prefer trusted edge/proxy headers over client-spoofable leftmost X-Forwarded-For
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const parts = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
  const rightmostIp = parts.length > 0 ? parts[parts.length - 1] : "";
  return rightmostIp || "anonymous";
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function createAnonSupabaseClient(): SupabaseClient | null {
  const url = Deno.env.get("SUPABASE_URL")?.trim();
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")?.trim();
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createGovernanceSupabaseClient(): SupabaseClient | null {
  // Used exclusively for internal AI rate-limit, budget, cache, and usage-log RPCs
  // (never for public catalog or customer data queries).
  const url = Deno.env.get("SUPABASE_URL")?.trim();
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getTodayIstDate(): string {
  // IST is UTC+05:30
  const istMs = Date.now() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function checkDeterministicSafety(query: string): Record<string, unknown> | null {
  const q = query.toLowerCase();

  const emergencyKeywords = [
    "heart attack",
    "chest pain",
    "seene mein dard",
    "stroke",
    "unconscious",
    "behosh",
    "severe bleeding",
    "difficulty breathing",
    "saans lene mein",
    "cant breathe",
    "can't breathe",
    "medical emergency",
  ];
  if (emergencyKeywords.some((kw) => q.includes(kw))) {
    return {
      ok: true,
      intent: "EMERGENCY_RESPONSE",
      text: "Immediate Medical Notice: If you or someone around you is experiencing a medical emergency, chest pain, or severe breathing distress, please call Indian emergency services (**112** or **108**) or reach the nearest hospital immediately.\n\nHealth Express is a healthcare coordination platform and not an emergency medical service.",
      links: [],
      sources: [],
      serviceCards: [],
      provider: "safety_guardrail",
      answerType: "safety",
      toolsUsed: [],
      quickReplies: [{ label: "Connect with Health Manager", action: "whatsapp_general" }],
      whatsappMsg: "Urgent: I need to speak with a Health Express Care Manager.",
      meta: { engine: "SAFETY_GUARDRAIL", tools_used: [] },
    };
  }

  const medicalAdviceKeywords = [
    "diagnose",
    "what disease",
    "medicine for",
    "dawa",
    "dawai",
    "ilaj",
    "prescribe",
    "dosage",
    "cure for",
    "interpret my report",
    "what does my report mean",
  ];
  if (medicalAdviceKeywords.some((kw) => q.includes(kw))) {
    return {
      ok: true,
      intent: "MEDICAL_ADVICE_REFUSAL",
      text: "I can help with Health Express test details, pricing, preparation, and coordination, but I am not a doctor and cannot provide medical diagnoses, interpret reports, or recommend medicines/treatments. Please consult a qualified healthcare professional, or let me connect you to your Health Manager.",
      links: [{ label: "Telemedicine Consultations", path: "/telemedicine" }],
      sources: [],
      serviceCards: [],
      provider: "safety_guardrail",
      answerType: "safety",
      toolsUsed: [],
      quickReplies: [
        { label: "Upload Prescription", action: "open_upload_modal" },
        { label: "Connect with Health Manager", action: "whatsapp_general" },
      ],
      whatsappMsg: "Namaste Health Express! I would like to speak with a Health Manager regarding my medical requirement.",
      meta: { engine: "SAFETY_GUARDRAIL", tools_used: [] },
    };
  }

  const transactionKeywords = [
    "cancel my order",
    "cancel booking",
    "order cancel",
    "refund status",
    "refund chahiye",
    "reschedule my",
    "pay now",
    "make payment",
    "payment fail",
    "payment issue",
    "complaint",
  ];
  if (transactionKeywords.some((kw) => q.includes(kw))) {
    return {
      ok: true,
      intent: "HUMAN_HANDOFF",
      text: "I can explain Health Express services and policies, but I cannot process bookings, cancellations, refunds, payments, or account-specific order updates directly. Let me connect you to your Health Manager on WhatsApp (+91 76765 58809) for immediate assistance.",
      links: [
        { label: "Track Order", path: "/track-order" },
        { label: "Refund Policy", path: "/legal/refund" },
      ],
      sources: [],
      serviceCards: [],
      provider: "safety_guardrail",
      answerType: "safety",
      toolsUsed: [],
      quickReplies: [{ label: "Connect with Health Manager", action: "whatsapp_general" }],
      whatsappMsg: "Namaste Health Express! I need assistance with my booking / order / refund.",
      meta: { engine: "SAFETY_GUARDRAIL", tools_used: [] },
    };
  }

  return null;
}

function formatPublicService(row: PublicServiceRow) {
  const categoryId = String(row.category_id || "");
  const hideCode = categoryId === "imaging" || categoryId === "genetics";
  const sellingPrice = row.selling_price !== null && row.selling_price !== undefined
    ? Number(row.selling_price)
    : null;
  const mrp = row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null;
  const isQuotation = categoryId === "home-nursing" || sellingPrice === null || sellingPrice <= 0;

  return {
    slug: row.slug,
    service_code: hideCode ? null : row.service_code,
    name: row.service_name,
    category_id: categoryId,
    category_name: row.category_name,
    subcategory: row.subcategory,
    provider: row.provider,
    mrp,
    selling_price: sellingPrice,
    discount_percentage: row.discount_percentage,
    price_status: isQuotation ? "QUOTATION_REQUIRED" : "FIXED_PRICE",
    turnaround_time: row.turnaround_time,
    patient_preparation: row.patient_preparation,
    specimen_type: row.specimen_type,
    home_collection_available: Boolean(row.home_collection_available),
    home_collection_note: row.home_collection_note || null,
    centre_visit_required: Boolean(row.centre_visit_required),
    parameters_count: row.parameters_count,
    description: row.description,
    url_path: `/services/${row.slug}`,
  };
}

// ============================================================================
// TOOL DEFINITIONS (Validated Schemas)
// ============================================================================

const TOOL_DECLARATIONS = [
  {
    name: "search_catalog",
    description: "Search active services (lab tests, radiology scans, health packages, genomics, home nursing) from live Supabase by name, category, subcategory, provider, keywords, or price range.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keyword such as test name, scan, subcategory, or health goal (e.g. 'CBC', 'HbA1c', 'MRI', 'thyroid')." },
        category_id: {
          type: "string",
          enum: ["all", "lab-tests", "imaging", "genetics", "health-packages", "home-nursing"],
          description: "Optional category filter.",
        },
        provider: { type: "string", description: "Optional diagnostic provider name filter." },
        min_price: { type: "number", description: "Optional minimum selling price in INR." },
        max_price: { type: "number", description: "Optional maximum selling price in INR." },
        sort_by: {
          type: "string",
          enum: ["price_asc", "price_desc"],
          description: "Optional sort order by selling price.",
        },
        limit: { type: "integer", description: "Max results (1 to 10)." },
      },
      required: ["query"],
    },
  },
  {
    name: "get_service_details",
    description: "Get complete live details (price, MRP, discount, preparation, turnaround time, specimen type, home collection, centre visit, parameters) for a specific active service by slug or service ID.",
    parameters: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Exact service slug (e.g. 'cbc-complete-blood-count')." },
        service_id: { type: "string", description: "Optional service ID if slug is not provided." },
      },
    },
  },
  {
    name: "list_categories",
    description: "List all currently active categories and their live active service counts from Supabase.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "check_pincode",
    description: "Check whether a 6-digit Indian PIN code is currently serviceable for home collection.",
    parameters: {
      type: "object",
      properties: {
        pincode: { type: "string", description: "6-digit Indian PIN code (e.g. '560016')." },
      },
      required: ["pincode"],
    },
  },
  {
    name: "get_slot_availability",
    description: "Check home collection slot availability for a specific date (YYYY-MM-DD).",
    parameters: {
      type: "object",
      properties: {
        scheduled_date: { type: "string", description: "Date in YYYY-MM-DD format." },
      },
      required: ["scheduled_date"],
    },
  },
  {
    name: "search_website_content",
    description: "Search published Health Express website content including About Us, How It Works, Telemedicine, Home Nursing, For Providers, Surgeries, Health Library articles, Health Calculators, Booking Guide, and Legal/Refund Policies.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Topic keyword (e.g. 'refund policy', 'fasting', 'orthopaedic surgery', 'HbA1c article', 'BMI calculator', 'home nursing', 'telemedicine', 'about')." },
        section: {
          type: "string",
          enum: ["all", "about", "how-it-works", "telemedicine", "home-nursing", "providers", "contact", "surgeries", "articles", "calculators", "policies", "booking-guide"],
          description: "Optional website section filter.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_contact_information",
    description: "Get verified Health Express customer support phone, WhatsApp, email, Bengaluru office address, and operating hours.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
];

// ============================================================================
// CITATIONS, SERVICE CARDS & CONTEXTUAL QUICK-REPLY HELPERS (Phase 7)
// ============================================================================

interface SourceCitation {
  title: string;
  path: string;
  type: "website" | "live_catalog" | "verified_data";
}

interface ServiceCardItem {
  slug: string;
  name: string;
  selling_price: number | null;
  mrp: number | null;
  discount_percentage: number | null;
  price_status: "FIXED_PRICE" | "QUOTATION_REQUIRED";
  provider: string | null;
  turnaround_time: string | null;
  patient_preparation: string | null;
  home_collection_available: boolean;
  url_path: string;
}

interface ToolTrackingContext {
  links: Map<string, string>;
  sources: Map<string, SourceCitation>;
  serviceCards: Map<string, ServiceCardItem>;
}

function addSourceCitation(
  sources: Map<string, SourceCitation>,
  title: string,
  path: string,
  type: SourceCitation["type"],
) {
  const cleanTitle = title.trim();
  const cleanPath = path.trim();
  if (!cleanTitle || !cleanPath.startsWith("/")) return;
  const dedupeKey = `${cleanPath}::${cleanTitle.toLowerCase()}`;
  if (!sources.has(dedupeKey)) {
    sources.set(dedupeKey, { title: cleanTitle, path: cleanPath, type });
  }
}

function deriveAnswerType(toolsUsed: string[]): "live_catalog" | "website_knowledge" | "serviceability" | "general_guidance" {
  const unique = new Set(toolsUsed);
  if (unique.has("search_catalog") || unique.has("get_service_details") || unique.has("list_categories")) {
    return "live_catalog";
  }
  if (unique.has("search_website_content") || unique.has("get_contact_information")) {
    return "website_knowledge";
  }
  if (unique.has("check_pincode") || unique.has("get_slot_availability")) {
    return "serviceability";
  }
  return "general_guidance";
}

function buildContextualQuickReplies(
  query: string,
  answerType: string,
  sources: SourceCitation[],
  serviceCards: ServiceCardItem[],
): Array<{ label: string; action: string }> {
  const q = query.toLowerCase();
  const paths = new Set(sources.map((s) => s.path));

  if (answerType === "live_catalog" || serviceCards.length > 0) {
    const replies: Array<{ label: string; action: string }> = [
      { label: "What preparation is required?", action: "query" },
      { label: "Is home collection available?", action: "query" },
    ];
    if (serviceCards.length > 1) {
      replies.push({ label: "Compare these options", action: "query" });
    } else {
      replies.push({ label: "Browse All Services", action: "nav_services" });
    }
    replies.push({ label: "Upload Prescription", action: "open_upload_modal" });
    return replies.slice(0, 4);
  }

  if (paths.has("/about") || q.includes("founder") || q.includes("neha") || q.includes("who are you")) {
    return [
      { label: "What services does HealthExpress offer?", action: "query" },
      { label: "How does HealthExpress work?", action: "query" },
      { label: "Who are your healthcare partners?", action: "query" },
    ];
  }

  if (paths.has("/home-nursing-care") || q.includes("nursing") || q.includes("caregiver") || q.includes("japa")) {
    return [
      { label: "What home nursing services are available?", action: "query" },
      { label: "Connect with Health Manager", action: "whatsapp_general" },
      { label: "Upload Prescription", action: "open_upload_modal" },
    ];
  }

  if ([...paths].some((p) => p.startsWith("/surgeries")) || q.includes("surgery") || q.includes("cashless")) {
    return [
      { label: "Which surgery specialties do you cover?", action: "query" },
      { label: "Can I get a second opinion?", action: "query" },
      { label: "Connect with Health Manager", action: "whatsapp_general" },
    ];
  }

  if (answerType === "serviceability") {
    return [
      { label: "Show popular lab tests", action: "query" },
      { label: "Check available collection slots", action: "query" },
      { label: "Upload Prescription", action: "open_upload_modal" },
    ];
  }

  return [
    { label: "Upload Prescription", action: "open_upload_modal" },
    { label: "Browse All Services", action: "nav_services" },
    { label: "Connect with Health Manager", action: "whatsapp_general" },
  ];
}

// ============================================================================
// TOOL EXECUTORS
// ============================================================================

async function executeTool(
  name: string,
  rawArgs: Record<string, unknown>,
  supabase: SupabaseClient | null,
  tracking: ToolTrackingContext,
): Promise<Record<string, unknown>> {
  if (name === "get_contact_information") {
    tracking.links.set("/contact", "Contact & Support");
    addSourceCitation(tracking.sources, "Contact Health Express", "/contact", "website");
    return VERIFIED_CONTACT_INFO;
  }

  if (name === "search_website_content") {
    const query = String(rawArgs.query || "").trim().slice(0, 120).toLowerCase();
    const section = String(rawArgs.section || "all");
    if (!query) return { matches: [] };

    const tokens = query.split(/\s+/).filter((t) => t.length >= 2);
    const matches: Array<{
      section: string;
      title: string;
      excerpt: string;
      url_path: string;
      source_type: string;
      score: number;
    }> = [];

    const scoreFields = (title: string, keywords: string, body: string) => {
      let score = 0;
      const tLower = title.toLowerCase();
      const kLower = keywords.toLowerCase();
      const bLower = body.toLowerCase();
      for (const tok of tokens) {
        if (tLower.includes(tok)) score += 3;
        if (kLower.includes(tok)) score += 2;
        if (bLower.includes(tok)) score += 1;
      }
      return score;
    };

    // 1. Central site content (About, How It Works, Telemedicine, Home Nursing, Providers, Contact)
    for (const entry of SITE_CONTENT_ENTRIES) {
      if (section !== "all" && entry.section !== section) continue;
      const s = scoreFields(entry.title, (entry.keywords || []).join(" "), `${entry.summary} ${entry.content}`);
      if (s > 0) {
        matches.push({
          section: entry.section,
          title: entry.title,
          excerpt: `${entry.summary} ${entry.content}`.slice(0, 420),
          url_path: entry.url_path,
          source_type: "website_content_module",
          score: s,
        });
      }
    }

    // 2. Surgeries & FAQs
    if (section === "all" || section === "surgeries") {
      for (const spec of SURGERY_SPECIALITIES) {
        const body = `${spec.description} ${(spec.procedures || []).join(" ")} ${(spec.benefits || []).join(" ")}`;
        const s = scoreFields(spec.name, "surgery procedure hospital", body);
        if (s > 0) {
          matches.push({
            section: "surgeries",
            title: spec.name,
            excerpt: `${spec.description} Procedures: ${(spec.procedures || []).slice(0, 4).join(", ")}. Price available on request / quotation.`,
            url_path: `/surgeries/${spec.id}`,
            source_type: "website_content_module",
            score: s,
          });
        }
      }
      for (const faq of SURGERIES_FAQ) {
        const s = scoreFields(faq.question, "surgery faq", faq.answer);
        if (s > 0) {
          matches.push({
            section: "surgeries",
            title: faq.question,
            excerpt: faq.answer,
            url_path: "/surgeries",
            source_type: "website_content_module",
            score: s,
          });
        }
      }
    }

    // 3. Health Library Articles
    if (section === "all" || section === "articles") {
      for (const art of HEALTH_ARTICLES) {
        const body = `${art.summary} ${(art.keyTakeaways || []).join(" ")}`;
        const s = scoreFields(art.title, `${art.category} article guide`, body);
        if (s > 0) {
          matches.push({
            section: "articles",
            title: art.title,
            excerpt: `${art.summary} Key takeaways: ${(art.keyTakeaways || []).join(" ")}`.slice(0, 400),
            url_path: `/health-library/${art.slug}`,
            source_type: "website_content_module",
            score: s,
          });
        }
      }
    }

    // 4. Health Calculators
    if (section === "all" || section === "calculators") {
      for (const calc of CALCULATORS) {
        const s = scoreFields(calc.title, `${calc.categoryName} calculator`, `${calc.shortDesc} ${calc.disclaimer || ""}`);
        if (s > 0) {
          matches.push({
            section: "calculators",
            title: calc.title,
            excerpt: `${calc.shortDesc} (${calc.categoryName}). ${calc.disclaimer || ""}`.slice(0, 350),
            url_path: `/health-calculators/${calc.slug}`,
            source_type: "website_content_module",
            score: s,
          });
        }
      }
    }

    // 5. Legal & Refund Policies
    if (section === "all" || section === "policies") {
      for (const [key, policy] of Object.entries(LEGAL_POLICIES)) {
        const sectionsText = (policy.sections || [])
          .slice(0, 3)
          .map((sec) => `${sec.heading}: ${(sec.content || []).join(" ")}`)
          .join(" ");
        const policyTitle = "shortTitle" in policy && typeof policy.shortTitle === "string"
          ? policy.shortTitle
          : policy.title;
        const s = scoreFields(policyTitle, `legal policy ${key}`, sectionsText);
        if (s > 0) {
          matches.push({
            section: "policies",
            title: policyTitle,
            excerpt: sectionsText.slice(0, 400),
            url_path: `/legal/${key}`,
            source_type: "website_content_module",
            score: s,
          });
        }
      }
    }

    // 6. Important Information Before Booking
    if (section === "all" || section === "booking-guide") {
      for (const sec of PATIENT_BOOKING_GUIDE.sections || []) {
        const body = `${(sec.paragraphs || []).join(" ")} ${(sec.bullets || []).join(" ")}`;
        const s = scoreFields(sec.title, "booking preparation fasting prescription", body);
        if (s > 0) {
          matches.push({
            section: "booking-guide",
            title: sec.title,
            excerpt: `${(sec.paragraphs || []).join(" ")} ${(sec.bullets || []).slice(0, 4).join("; ")}`.slice(0, 380),
            url_path: "/important-information-before-booking",
            source_type: "website_content_module",
            score: s,
          });
        }
      }
    }

    matches.sort((a, b) => b.score - a.score);
    const top = matches.slice(0, 4).map(({ score: _score, ...rest }) => {
      tracking.links.set(rest.url_path, rest.title);
      const sourceType: SourceCitation["type"] =
        rest.section === "calculators" || rest.section === "booking-guide"
          ? "verified_data"
          : "website";
      addSourceCitation(tracking.sources, rest.title, rest.url_path, sourceType);
      return rest;
    });
    return { matches: top };
  }

  // All tools below require live Supabase
  if (!supabase) {
    return { error: "LIVE_DATABASE_UNAVAILABLE" };
  }

  if (name === "list_categories") {
    const { data, error } = await supabase
      .from("categories")
      .select("id, slug, name, description")
      .eq("active", true)
      .order("display_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) return { error: "CATEGORIES_QUERY_FAILED" };

    const enriched = await Promise.all(
      (data || []).map(async (c) => {
        const categoryKey = String(c.slug || c.id || "");
        const { count } = await supabase
          .from("services")
          .select("id", { count: "exact", head: true })
          .eq("active", true)
          .eq("category_id", categoryKey);

        return {
          slug: c.slug,
          name: c.slug === "imaging" ? "Radiology" : c.slug === "genetics" ? "Genomics" : c.name,
          description: c.description,
          active_service_count: count ?? 0,
        };
      }),
    );

    if (enriched.length > 0) {
      tracking.links.set("/services", "Browse All Services");
      addSourceCitation(tracking.sources, "Health Express Services Catalog", "/services", "live_catalog");
    }
    return { categories: enriched };
  }

  if (name === "search_catalog") {
    const rawQuery = String(rawArgs.query || "").trim().slice(0, 120);
    if (!rawQuery) return { error: "INVALID_QUERY", results: [] };

    const limit = Math.min(10, Math.max(1, Number(rawArgs.limit || 6)));
    const categoryId = String(rawArgs.category_id || "all").trim();
    const provider = String(rawArgs.provider || "").trim();
    const minPrice = rawArgs.min_price !== undefined ? Number(rawArgs.min_price) : null;
    const maxPrice = rawArgs.max_price !== undefined ? Number(rawArgs.max_price) : null;
    const sortBy = String(rawArgs.sort_by || "price_asc").trim();

    let q = supabase
      .from("services")
      .select(PUBLIC_SERVICE_COLUMNS)
      .eq("active", true);

    if (categoryId && categoryId !== "all") {
      q = q.eq("category_id", categoryId);
    }
    if (provider) {
      q = q.ilike("provider", `%${provider.replace(/[%_,()]/g, " ").trim()}%`);
    }
    if (minPrice !== null && Number.isFinite(minPrice) && minPrice >= 0) {
      q = q.gte("selling_price", minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice >= 0) {
      q = q.lte("selling_price", maxPrice);
    }

    const terms = buildExpandedSearchTerms(rawQuery, 5);
    if (terms.length > 0) {
      const orClauses = terms.flatMap((term) => [
        `service_name.ilike.%${term}%`,
        `service_code.ilike.%${term}%`,
        `subcategory.ilike.%${term}%`,
        `category_name.ilike.%${term}%`,
        `description.ilike.%${term}%`,
      ]);
      q = q.or(orClauses.join(","));
    }

    const ascending = sortBy !== "price_desc";
    const { data, error } = await q.order("selling_price", { ascending }).limit(limit).returns<PublicServiceRow[]>();
    if (error) return { error: "CATALOG_QUERY_FAILED", results: [] };

    const results = (data || []).map((row) => {
      const formatted = formatPublicService(row);
      tracking.links.set(formatted.url_path, String(formatted.name));
      addSourceCitation(tracking.sources, String(formatted.name || "Health Express Service"), formatted.url_path, "live_catalog");
      if (formatted.slug && !tracking.serviceCards.has(String(formatted.slug))) {
        tracking.serviceCards.set(String(formatted.slug), {
          slug: String(formatted.slug),
          name: String(formatted.name || ""),
          selling_price: formatted.selling_price,
          mrp: formatted.mrp,
          discount_percentage: typeof formatted.discount_percentage === "number" ? formatted.discount_percentage : null,
          price_status: formatted.price_status as "FIXED_PRICE" | "QUOTATION_REQUIRED",
          provider: formatted.provider ? String(formatted.provider) : null,
          turnaround_time: formatted.turnaround_time ? String(formatted.turnaround_time) : null,
          patient_preparation: formatted.patient_preparation ? String(formatted.patient_preparation) : null,
          home_collection_available: Boolean(formatted.home_collection_available),
          url_path: formatted.url_path,
        });
      }
      return formatted;
    });
    return { total_returned: results.length, results };
  }

  if (name === "get_service_details") {
    const slug = String(rawArgs.slug || "").trim().toLowerCase();
    const serviceId = String(rawArgs.service_id || "").trim();

    if (!slug && !serviceId) {
      return { found: false, error: "MISSING_IDENTIFIER" };
    }
    if (slug && !/^[a-z0-9-]+$/.test(slug)) {
      return { found: false, error: "INVALID_SLUG" };
    }
    if (serviceId && !/^[a-zA-Z0-9-]+$/.test(serviceId)) {
      return { found: false, error: "INVALID_SERVICE_ID" };
    }

    let q = supabase
      .from("services")
      .select(PUBLIC_SERVICE_COLUMNS)
      .eq("active", true);

    q = slug ? q.eq("slug", slug) : q.eq("id", serviceId);
    const { data, error } = await q.maybeSingle<PublicServiceRow>();

    if (error) return { found: false, error: "SERVICE_QUERY_FAILED" };
    if (!data) return { found: false, message: "Service not found or currently inactive." };

    const formatted = formatPublicService(data);
    tracking.links.set(formatted.url_path, String(formatted.name));
    addSourceCitation(tracking.sources, String(formatted.name || "Health Express Service"), formatted.url_path, "live_catalog");
    if (formatted.slug) {
      tracking.serviceCards.set(String(formatted.slug), {
        slug: String(formatted.slug),
        name: String(formatted.name || ""),
        selling_price: formatted.selling_price,
        mrp: formatted.mrp,
        discount_percentage: typeof formatted.discount_percentage === "number" ? formatted.discount_percentage : null,
        price_status: formatted.price_status as "FIXED_PRICE" | "QUOTATION_REQUIRED",
        provider: formatted.provider ? String(formatted.provider) : null,
        turnaround_time: formatted.turnaround_time ? String(formatted.turnaround_time) : null,
        patient_preparation: formatted.patient_preparation ? String(formatted.patient_preparation) : null,
        home_collection_available: Boolean(formatted.home_collection_available),
        url_path: formatted.url_path,
      });
    }
    return {
      found: true,
      service: {
        ...formatted,
        overview: data.overview,
        what_does_it_check: data.what_does_it_check,
        why_it_is_done: data.why_it_is_done,
        what_results_tell: data.what_results_tell,
        important_info: data.important_info,
        parameters: Array.isArray(data.parameters) ? data.parameters.slice(0, 50) : data.parameters,
      },
    };
  }

  if (name === "check_pincode") {
    const pincode = String(rawArgs.pincode || "").trim();
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      return { serviceable: false, error: "INVALID_PINCODE_FORMAT" };
    }

    const { data, error } = await supabase.rpc("check_pincode_serviceability", {
      p_pincode: pincode,
    });
    if (error || !data) return { serviceable: false, error: "PINCODE_RPC_FAILED" };
    return data as Record<string, unknown>;
  }

  if (name === "get_slot_availability") {
    const dateStr = String(rawArgs.scheduled_date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return { error: "INVALID_DATE_FORMAT" };
    }

    const { data, error } = await supabase.rpc("get_slot_availability", {
      p_scheduled_date: dateStr,
    });
    if (error || !data) return { error: "SLOT_RPC_FAILED" };
    return data as Record<string, unknown>;
  }

  return { error: "UNKNOWN_TOOL" };
}

// ============================================================================
// LLM DISPATCHERS (GEMINI 2.5 FLASH PRIMARY + OPENAI GPT-4O-MINI FALLBACK)
// ============================================================================

interface LoopResult {
  text: string;
  toolsUsed: string[];
  links: Array<{ label: string; path: string }>;
  sources: SourceCitation[];
  serviceCards: ServiceCardItem[];
  toolRoundCount: number;
}

async function runGeminiToolLoop(
  apiKey: string,
  query: string,
  history: Array<{ role: string; text: string }>,
  userContext: Record<string, unknown>,
  supabase: SupabaseClient | null,
  usageAcc: UsageAccumulator,
): Promise<LoopResult> {
  const model = "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const contents: Array<Record<string, unknown>> = history.map((h) => ({
    role: h.role === "assistant" ? "model" : "user",
    parts: [{ text: h.text }],
  }));

  const todayIst = getTodayIstDate();
  const contextHint = `[Context: todayIST=${todayIst}, currentPath=${String(userContext.currentPath || "/")}${userContext.pincode ? `, selectedPincode=${String(userContext.pincode)}` : ""}]`;

  contents.push({
    role: "user",
    parts: [{ text: `${contextHint}\nCustomer Question: ${query}` }],
  });

  const toolsUsed: string[] = [];
  const tracking: ToolTrackingContext = {
    links: new Map<string, string>(),
    sources: new Map<string, SourceCitation>(),
    serviceCards: new Map<string, ServiceCardItem>(),
  };
  const toolCache = new Map<string, Record<string, unknown>>();
  const retrievedHighlights: Array<{ title: string; excerpt: string; url_path: string }> = [];
  let toolRoundCount = 0;

  const buildResult = (text: string): LoopResult => ({
    text,
    toolsUsed: [...new Set(toolsUsed)],
    links: Array.from(tracking.links.entries()).slice(0, 4).map(([path, label]) => ({ label, path })),
    sources: Array.from(tracking.sources.values()).slice(0, 5),
    serviceCards: Array.from(tracking.serviceCards.values()).slice(0, 4),
    toolRoundCount,
  });

  const buildCanonicalKey = (name: string, args: Record<string, unknown>) => {
    const sorted = Object.keys(args)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = args[k];
        return acc;
      }, {});
    return `${name}:${JSON.stringify(sorted)}`;
  };

  const callGemini = async (includeTools: boolean): Promise<Record<string, unknown>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
    try {
      const payload: Record<string, unknown> = {
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents,
        generationConfig: { temperature: 0.2, maxOutputTokens: 500 },
      };
      if (includeTools) {
        payload.tools = [{ functionDeclarations: TOOL_DECLARATIONS }];
      }
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Record<string, unknown>;
      usageAcc.record(model, extractGeminiUsage(data));
      if (!res.ok || data.error) {
        throw new Error("GEMINI_UPSTREAM_ERROR");
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  };

  const extractText = (data: Record<string, unknown>): string => {
    const candidates = (data.candidates as Array<Record<string, unknown>>) || [];
    const candidateContent = candidates[0]?.content as Record<string, unknown> | undefined;
    const parts = (candidateContent?.parts as Array<Record<string, unknown>>) || [];
    return parts
      .map((p) => (typeof p.text === "string" ? p.text : ""))
      .join("\n")
      .trim();
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const data = await callGemini(true);

    const candidates = (data.candidates as Array<Record<string, unknown>>) || [];
    const candidateContent = candidates[0]?.content as Record<string, unknown> | undefined;
    const parts = (candidateContent?.parts as Array<Record<string, unknown>>) || [];

    const functionCalls = parts.filter((p) => p.functionCall);
    if (functionCalls.length === 0) {
      const finalText = extractText(data);
      if (!finalText) throw new Error("GEMINI_EMPTY_RESPONSE");

      return buildResult(finalText);
    }

    // Append model's tool-call turn, then execute tools (deduplicated) and append functionResponse turn
    toolRoundCount += 1;
    contents.push({ role: "model", parts });
    const responseParts: Array<Record<string, unknown>> = [];
    let hasNewToolCall = false;

    for (const part of functionCalls.slice(0, MAX_TOOL_CALLS_PER_ROUND)) {
      const fc = part.functionCall as { name: string; args?: Record<string, unknown> };
      const args = fc.args || {};
      const cacheKey = buildCanonicalKey(fc.name, args);
      toolsUsed.push(fc.name);

      let toolResult: Record<string, unknown>;
      if (toolCache.has(cacheKey)) {
        toolResult = toolCache.get(cacheKey)!;
      } else {
        hasNewToolCall = true;
        const rawResult = await executeTool(fc.name, args, supabase, tracking);
        const serialized = JSON.stringify(rawResult);
        toolResult = serialized.length > MAX_TOOL_RESULT_CHARS
          ? { truncated: true, summary: serialized.slice(0, MAX_TOOL_RESULT_CHARS) }
          : rawResult;
        toolCache.set(cacheKey, toolResult);

        if (Array.isArray(toolResult.matches)) {
          for (const m of toolResult.matches as Array<Record<string, unknown>>) {
            if (typeof m.title === "string" && typeof m.excerpt === "string" && typeof m.url_path === "string") {
              retrievedHighlights.push({ title: m.title, excerpt: m.excerpt, url_path: m.url_path });
            }
          }
        }
      }

      responseParts.push({
        functionResponse: {
          name: fc.name,
          response: { result: toolResult },
        },
      });
    }

    contents.push({ role: "user", parts: responseParts });

    // Stop looping if the model repeated identical tool calls or hit the final tool round
    if (!hasNewToolCall || round === MAX_TOOL_ROUNDS - 1) {
      break;
    }
  }

  // Final grounded synthesis pass with tools disabled so Gemini cannot loop further
  contents.push({
    role: "user",
    parts: [
      {
        text: "Provide your final answer to the customer now using only the tool results above. Do not invent any policies, pricing, eligibility, or booking procedures not explicitly stated in the tool results. If specific details are not in the retrieved website content, say so clearly and offer to connect with a Health Manager.",
      },
    ],
  });

  try {
    const finalData = await callGemini(false);
    const finalText = extractText(finalData);
    if (finalText) {
      return buildResult(finalText);
    }
  } catch {
    // Fall through to deterministic summary if retrieved content is available
  }

  if (retrievedHighlights.length > 0) {
    const bullets = retrievedHighlights
      .slice(0, 3)
      .map((h) => `• **${h.title}**: ${h.excerpt}`)
      .join("\n");
    return buildResult(
      `Here is the relevant information from Health Express:\n\n${bullets}\n\nFor specific eligibility, cashless options, or personalized coordination, please connect with your Health Manager.`,
    );
  }

  throw new Error("GEMINI_MAX_TOOL_ROUNDS");
}

async function runOpenAiFallbackLoop(
  apiKey: string,
  query: string,
  history: Array<{ role: string; text: string }>,
  userContext: Record<string, unknown>,
  supabase: SupabaseClient | null,
  usageAcc: UsageAccumulator,
): Promise<LoopResult> {
  const model = "gpt-4o-mini";
  const url = "https://api.openai.com/v1/chat/completions";

  const openAiTools = TOOL_DECLARATIONS.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));

  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: SYSTEM_INSTRUCTION },
    ...history.map((h) => ({
      role: h.role === "assistant" ? "assistant" : "user",
      content: h.text,
    })),
    {
      role: "user",
      content: `[Context: todayIST=${getTodayIstDate()}, currentPath=${String(userContext.currentPath || "/")}${userContext.pincode ? `, selectedPincode=${String(userContext.pincode)}` : ""}]\nCustomer Question: ${query}`,
    },
  ];

  const toolsUsed: string[] = [];
  const tracking: ToolTrackingContext = {
    links: new Map<string, string>(),
    sources: new Map<string, SourceCitation>(),
    serviceCards: new Map<string, ServiceCardItem>(),
  };

  let toolRoundCount = 0;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

    let data: Record<string, unknown>;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages,
          tools: openAiTools,
          temperature: 0.2,
          max_tokens: 500,
        }),
      });
      data = await res.json();
      usageAcc.record(model, extractOpenAiUsage(data));
      if (!res.ok || data.error) {
        throw new Error("OPENAI_UPSTREAM_ERROR");
      }
    } finally {
      clearTimeout(timer);
    }

    const choices = (data.choices as Array<Record<string, unknown>>) || [];
    const message = choices[0]?.message as Record<string, unknown> | undefined;
    const toolCalls = (message?.tool_calls as Array<{ id: string; function: { name: string; arguments: string } }>) || [];

    if (toolCalls.length === 0) {
      const finalText = typeof message?.content === "string" ? message.content.trim() : "";
      if (!finalText) throw new Error("OPENAI_EMPTY_RESPONSE");

      return {
        text: finalText,
        toolsUsed: [...new Set(toolsUsed)],
        links: Array.from(tracking.links.entries()).slice(0, 4).map(([path, label]) => ({ label, path })),
        sources: Array.from(tracking.sources.values()).slice(0, 5),
        serviceCards: Array.from(tracking.serviceCards.values()).slice(0, 4),
        toolRoundCount,
      };
    }

    toolRoundCount += 1;

    if (message) {
      messages.push(message);
    }
    for (const tc of toolCalls) {
      toolsUsed.push(tc.function.name);
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        parsedArgs = {};
      }
      const toolResult = await executeTool(tc.function.name, parsedArgs, supabase, tracking);
      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolResult),
      });
    }
  }

  throw new Error("OPENAI_MAX_TOOL_ROUNDS");
}

// ============================================================================
// EDGE FUNCTION ENTRYPOINT
// ============================================================================

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const corsHeaders = buildCorsHeaders(origin);

  if (!isOriginAllowed(origin)) {
    return jsonResponse({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403, corsHeaders);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405, corsHeaders);
  }

  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const { istDate, istMonth } = getIstDateAndMonth();
  const supabase = createAnonSupabaseClient();
  const govSupabase = createGovernanceSupabaseClient();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "INVALID_JSON" }, 400, corsHeaders);
  }

  const clientKey = getClientKey(req);
  const ipHash = await sha256Hex(clientKey);
  const rawSessionId = typeof body?.sessionId === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(body.sessionId.trim())
    ? body.sessionId.trim()
    : null;
  const sessionHash = rawSessionId ? await sha256Hex(rawSessionId) : null;

  const rateCheck = await checkSharedRateLimit(govSupabase, ipHash, sessionHash);
  if (!rateCheck.allowed) {
    await finalizeUsageAndReleaseBudget(govSupabase, {
      requestId,
      istDate,
      istMonth,
      reservedUsd: 0,
      estimatedCostUsd: 0,
      sessionHash,
      provider: "rate_limiter",
      model: null,
      inputTokens: null,
      outputTokens: null,
      cachedTokens: null,
      totalTokens: null,
      toolRoundCount: 0,
      cacheHit: false,
      status: "rate_limited",
      latencyMs: Date.now() - startedAt,
      errorCategory: rateCheck.reason || "RATE_LIMIT_EXCEEDED",
    });

    return jsonResponse(
      {
        ok: false,
        error: "RATE_LIMIT_EXCEEDED",
        intent: "ESCALATE_HUMAN",
        text: "You have sent several messages in a short time. Please wait a little while before sending another message, or connect directly with your Health Manager on WhatsApp.",
        links: [
          { label: "Browse Services", path: "/services" },
          { label: "Contact Support", path: "/contact" },
        ],
        sources: [],
        serviceCards: [],
        provider: "rate_limiter",
        answerType: "general_guidance",
        toolsUsed: [],
        quickReplies: [{ label: "Connect with Health Manager", action: "whatsapp_general" }],
        whatsappMsg: "Namaste Health Express! I need assistance from a Health Manager.",
      },
      429,
      corsHeaders,
    );
  }

  const rawQuery = typeof body?.query === "string"
    ? body.query.trim()
    : (typeof body?.message === "string" ? body.message.trim() : "");
  if (!rawQuery) {
    return jsonResponse({ ok: false, error: "EMPTY_QUERY" }, 400, corsHeaders);
  }
  if (rawQuery.length > MAX_QUERY_CHARS) {
    return jsonResponse(
      { ok: false, error: "QUERY_TOO_LONG", maxChars: MAX_QUERY_CHARS },
      400,
      corsHeaders,
    );
  }

  const rawHistory = Array.isArray(body?.history) ? body.history : [];
  const sanitizedHistory = rawHistory
    .slice(-MAX_HISTORY_ITEMS)
    .filter((item) => item && typeof item.text === "string" && item.text.trim().length > 0)
    .map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      text: String(item.text).trim().slice(0, MAX_HISTORY_TEXT_CHARS),
    }));

  const rawCtx = (body?.userContext && typeof body.userContext === "object")
    ? (body.userContext as Record<string, unknown>)
    : {};
  const userContext = {
    currentPath: typeof rawCtx.currentPath === "string" ? rawCtx.currentPath.slice(0, 120) : "/",
    pincode: typeof rawCtx.pincode === "string" && /^[1-9][0-9]{5}$/.test(rawCtx.pincode.trim())
      ? rawCtx.pincode.trim()
      : null,
  };

  // 1. Deterministic Pre-Flight Safety Guardrails (Never cached, never billed)
  const safetyResponse = checkDeterministicSafety(rawQuery);
  if (safetyResponse) {
    await finalizeUsageAndReleaseBudget(govSupabase, {
      requestId,
      istDate,
      istMonth,
      reservedUsd: 0,
      estimatedCostUsd: 0,
      sessionHash,
      provider: "safety_guardrail",
      model: null,
      inputTokens: null,
      outputTokens: null,
      cachedTokens: null,
      totalTokens: null,
      toolRoundCount: 0,
      cacheHit: false,
      status: "safety_blocked",
      latencyMs: Date.now() - startedAt,
    });
    return jsonResponse(safetyResponse, 200, corsHeaders);
  }

  // 2. FAQ & Website Knowledge Cache (Safe, non-PII, non-commercial queries only)
  let cacheKeyInfo: { cacheKey: string; lang: "hi" | "en" } | null = null;
  if (isCacheableFaqQuery(rawQuery, sanitizedHistory.length, userContext)) {
    cacheKeyInfo = await buildFaqCacheKey(rawQuery);
    const cached = await getCachedFaqResponse(govSupabase, cacheKeyInfo.cacheKey);
    if (cached) {
      await finalizeUsageAndReleaseBudget(govSupabase, {
        requestId,
        istDate,
        istMonth,
        reservedUsd: 0,
        estimatedCostUsd: 0,
        sessionHash,
        provider: "cache",
        model: null,
        inputTokens: 0,
        outputTokens: 0,
        cachedTokens: 0,
        totalTokens: 0,
        toolRoundCount: 0,
        cacheHit: true,
        status: "success",
        latencyMs: Date.now() - startedAt,
      });

      const cachedMeta = (cached.meta && typeof cached.meta === "object")
        ? (cached.meta as Record<string, unknown>)
        : {};
      return jsonResponse(
        {
          ...cached,
          provider: "cache",
          meta: { ...cachedMeta, cache_hit: true },
        },
        200,
        corsHeaders,
      );
    }
  }

  // 3. Server AI Keys & Atomic Budget Reservation
  const geminiKey = Deno.env.get("GEMINI_API_KEY")?.trim() || "";
  const openAiKey = Deno.env.get("OPENAI_API_KEY")?.trim() || "";

  if (!geminiKey && !openAiKey) {
    return jsonResponse(
      {
        ok: false,
        error: "AI_SERVICE_UNCONFIGURED",
        intent: "ESCALATE_HUMAN",
        text: "Live AI assistance is temporarily unavailable. Let me connect you to your Health Manager for the latest pricing and availability.",
        links: [],
        sources: [],
        serviceCards: [],
        provider: "none",
        answerType: "safety",
        toolsUsed: [],
        quickReplies: [
          { label: "Upload Prescription", action: "open_upload_modal" },
          { label: "Connect with Health Manager", action: "whatsapp_general" },
        ],
        whatsappMsg: "Namaste Health Express! I need assistance with diagnostic services or pricing.",
      },
      503,
      corsHeaders,
    );
  }

  const budgetReservation = await reserveSharedBudget(govSupabase, istDate, istMonth, requestId);
  if (!budgetReservation.allowed) {
    await finalizeUsageAndReleaseBudget(govSupabase, {
      requestId,
      istDate,
      istMonth,
      reservedUsd: 0,
      estimatedCostUsd: 0,
      sessionHash,
      provider: "budget_guard",
      model: null,
      inputTokens: null,
      outputTokens: null,
      cachedTokens: null,
      totalTokens: null,
      toolRoundCount: 0,
      cacheHit: false,
      status: "budget_blocked",
      latencyMs: Date.now() - startedAt,
      errorCategory: budgetReservation.reason || "BUDGET_REACHED",
    });

    return jsonResponse(
      {
        ok: false,
        error: "AI_TEMPORARILY_LIMITED",
        intent: "ESCALATE_HUMAN",
        text: "Live AI assistance is temporarily paused right now. You can browse all live diagnostic tests and pricing on our Services page, or connect directly with your Health Manager on WhatsApp.",
        links: [
          { label: "Browse Live Services", path: "/services" },
          { label: "How It Works", path: "/how-it-works" },
          { label: "Contact Support", path: "/contact" },
        ],
        sources: [],
        serviceCards: [],
        provider: "budget_guard",
        answerType: "general_guidance",
        toolsUsed: [],
        quickReplies: [
          { label: "Browse All Services", action: "nav_services" },
          { label: "Upload Prescription", action: "open_upload_modal" },
          { label: "Connect with Health Manager", action: "whatsapp_general" },
        ],
        whatsappMsg: "Namaste Health Express! I need assistance checking diagnostic services and pricing.",
      },
      200,
      corsHeaders,
    );
  }

  // 4. Run Primary Gemini 2.5 Flash -> Fallback OpenAI GPT-4o-mini (with guaranteed reservation release)
  const geminiUsageAcc = new UsageAccumulator();
  const openaiUsageAcc = new UsageAccumulator();
  let lastErrorCategory = "AI_UPSTREAM_UNAVAILABLE";
  let reservationFinalized = false;

  try {
    if (geminiKey) {
      try {
        const result = await runGeminiToolLoop(geminiKey, rawQuery, sanitizedHistory, userContext, supabase, geminiUsageAcc);
        const usageSummary = geminiUsageAcc.summary();
        const answerType = deriveAnswerType(result.toolsUsed);

        const responseBody: Record<string, unknown> = {
          ok: true,
          intent: "AI_GROUNDED_RESPONSE",
          text: result.text,
          links: result.links,
          sources: result.sources,
          serviceCards: result.serviceCards,
          provider: "gemini-2.5-flash",
          answerType,
          toolsUsed: result.toolsUsed,
          quickReplies: buildContextualQuickReplies(rawQuery, answerType, result.sources, result.serviceCards),
          whatsappMsg: null,
          meta: {
            provider: "gemini",
            model: "gemini-2.5-flash",
            tools_used: result.toolsUsed,
            answer_type: answerType,
            cache_hit: false,
            usage: usageSummary,
          },
        };

        if (cacheKeyInfo && answerType === "website_knowledge" && result.serviceCards.length === 0) {
          await setCachedFaqResponse(govSupabase, cacheKeyInfo.cacheKey, cacheKeyInfo.lang, responseBody);
        }

        reservationFinalized = true;
        await finalizeUsageAndReleaseBudget(govSupabase, {
          requestId,
          istDate,
          istMonth,
          reservedUsd: budgetReservation.reservedUsd,
          estimatedCostUsd: usageSummary.estimatedCostUsd,
          sessionHash,
          provider: "gemini",
          model: "gemini-2.5-flash",
          inputTokens: usageSummary.inputTokens,
          outputTokens: usageSummary.outputTokens,
          cachedTokens: usageSummary.cachedTokens,
          totalTokens: usageSummary.totalTokens,
          toolRoundCount: result.toolRoundCount,
          cacheHit: false,
          status: "success",
          latencyMs: Date.now() - startedAt,
        });

        return jsonResponse(responseBody, 200, corsHeaders);
      } catch (err) {
        lastErrorCategory = err instanceof Error ? err.message : "GEMINI_FAILED";
        console.warn("[ai-chat] Gemini primary failed:", lastErrorCategory);
      }
    }

    if (openAiKey && geminiUsageAcc.estimatedCostUsd < budgetReservation.reservedUsd) {
      try {
        const result = await runOpenAiFallbackLoop(openAiKey, rawQuery, sanitizedHistory, userContext, supabase, openaiUsageAcc);
        const geminiPartial = geminiUsageAcc.summary();
        const openaiSummary = openaiUsageAcc.summary();
        const combinedCost = Number((geminiPartial.estimatedCostUsd + openaiSummary.estimatedCostUsd).toFixed(6));
        const answerType = deriveAnswerType(result.toolsUsed);

        const responseBody: Record<string, unknown> = {
          ok: true,
          intent: "AI_GROUNDED_RESPONSE",
          text: result.text,
          links: result.links,
          sources: result.sources,
          serviceCards: result.serviceCards,
          provider: "gpt-4o-mini",
          answerType,
          toolsUsed: result.toolsUsed,
          quickReplies: buildContextualQuickReplies(rawQuery, answerType, result.sources, result.serviceCards),
          whatsappMsg: null,
          meta: {
            provider: "openai",
            model: "gpt-4o-mini",
            tools_used: result.toolsUsed,
            answer_type: answerType,
            cache_hit: false,
            usage: openaiSummary,
          },
        };

        if (cacheKeyInfo && answerType === "website_knowledge" && result.serviceCards.length === 0) {
          await setCachedFaqResponse(govSupabase, cacheKeyInfo.cacheKey, cacheKeyInfo.lang, responseBody);
        }

        reservationFinalized = true;
        await finalizeUsageAndReleaseBudget(govSupabase, {
          requestId,
          istDate,
          istMonth,
          reservedUsd: budgetReservation.reservedUsd,
          estimatedCostUsd: combinedCost,
          sessionHash,
          provider: "openai",
          model: "gpt-4o-mini",
          inputTokens: openaiSummary.inputTokens,
          outputTokens: openaiSummary.outputTokens,
          cachedTokens: openaiSummary.cachedTokens,
          totalTokens: openaiSummary.totalTokens,
          toolRoundCount: result.toolRoundCount,
          cacheHit: false,
          status: "success",
          latencyMs: Date.now() - startedAt,
        });

        return jsonResponse(responseBody, 200, corsHeaders);
      } catch (err) {
        lastErrorCategory = err instanceof Error ? err.message : "OPENAI_FAILED";
        console.warn("[ai-chat] OpenAI fallback failed:", lastErrorCategory);
      }
    }
  } finally {
    if (!reservationFinalized) {
      const gSum = geminiUsageAcc.summary();
      const oSum = openaiUsageAcc.summary();
      const partialCost = Number((gSum.estimatedCostUsd + oSum.estimatedCostUsd).toFixed(6));
      const partialInput = gSum.inputTokens !== null || oSum.inputTokens !== null
        ? (gSum.inputTokens ?? 0) + (oSum.inputTokens ?? 0)
        : null;
      const partialOutput = gSum.outputTokens !== null || oSum.outputTokens !== null
        ? (gSum.outputTokens ?? 0) + (oSum.outputTokens ?? 0)
        : null;
      const partialCached = gSum.cachedTokens !== null || oSum.cachedTokens !== null
        ? (gSum.cachedTokens ?? 0) + (oSum.cachedTokens ?? 0)
        : null;
      const partialTotal = gSum.totalTokens !== null || oSum.totalTokens !== null
        ? (gSum.totalTokens ?? 0) + (oSum.totalTokens ?? 0)
        : null;

      await finalizeUsageAndReleaseBudget(govSupabase, {
        requestId,
        istDate,
        istMonth,
        reservedUsd: budgetReservation.reservedUsd,
        estimatedCostUsd: partialCost,
        sessionHash,
        provider: openaiUsageAcc.callCount > 0 ? "openai" : (geminiUsageAcc.callCount > 0 ? "gemini" : "none"),
        model: openaiUsageAcc.callCount > 0 ? "gpt-4o-mini" : (geminiUsageAcc.callCount > 0 ? "gemini-2.5-flash" : null),
        inputTokens: partialInput,
        outputTokens: partialOutput,
        cachedTokens: partialCached,
        totalTokens: partialTotal,
        toolRoundCount: 0,
        cacheHit: false,
        status: "provider_error",
        latencyMs: Date.now() - startedAt,
        errorCategory: lastErrorCategory,
      });
    }
  }

  return jsonResponse(
    {
      ok: false,
      error: "AI_UPSTREAM_UNAVAILABLE",
      intent: "ESCALATE_HUMAN",
      text: "I'm unable to retrieve live information right now. Let me connect you to your Health Manager for the latest pricing and availability.",
      links: [],
      sources: [],
      serviceCards: [],
      provider: "none",
      answerType: "safety",
      toolsUsed: [],
      quickReplies: [
        { label: "Upload Prescription", action: "open_upload_modal" },
        { label: "Connect with Health Manager", action: "whatsapp_general" },
      ],
      whatsappMsg: "Namaste Health Express! I need assistance checking current test pricing and availability.",
    },
    503,
    corsHeaders,
  );
});
