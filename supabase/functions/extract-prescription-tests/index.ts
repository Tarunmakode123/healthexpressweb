import { createClient } from "npm:@supabase/supabase-js@2";

/**
 * HealthExpress — Admin-Only Human-in-the-Loop Prescription Extractor
 *
 * Security guarantees:
 * - Requires a valid authenticated JWT belonging to an Admin or Operations Staff user.
 * - Downloads the prescription file strictly from the private `prescriptions` Storage bucket.
 * - Uses GEMINI_API_KEY strictly from Deno.env (never exposed to the browser).
 * - Only recommends matching active catalog items; Admin always reviews, edits, and sends the quote.
 */

const ALLOWED_ORIGINS = [
  "https://healthexpress.care",
  "https://www.healthexpress.care",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function getCorsHeaders(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

interface ExtractedItem {
  raw_text: string;
  normalized_name: string;
  search_keywords?: string[];
}

interface ServiceRow {
  id: string;
  service_code: string | null;
  slug: string | null;
  service_name: string;
  category_id: string | null;
  category_name: string | null;
  mrp: number | null;
  selling_price: number | null;
  active: boolean;
}

function mapService(row: ServiceRow) {
  return {
    id: row.id,
    code: row.service_code || "",
    slug: row.slug || "",
    name: row.service_name || "Diagnostic Service",
    category: row.category_name || row.category_id || "lab",
    price: Number(row.mrp ?? row.selling_price ?? 0),
    discount_price: Number(row.selling_price ?? row.mrp ?? 0),
    is_active: row.active,
  };
}

function scoreMatch(serviceName: string, terms: string[]): number {
  const lower = serviceName.toLowerCase();
  let best = 0;
  for (const raw of terms) {
    const t = raw.trim().toLowerCase();
    if (!t || t.length < 2) continue;
    if (lower === t) best = Math.max(best, 100);
    else if (lower.startsWith(t)) best = Math.max(best, 85);
    else if (lower.includes(t)) best = Math.max(best, 70 - Math.min(25, Math.floor((lower.length - t.length) / 4)));
    else {
      const words = t.split(/\s+/).filter((w) => w.length >= 2);
      if (words.length > 0) {
        const hits = words.filter((w) => lower.includes(w)).length;
        if (hits > 0) {
          best = Math.max(best, Math.round((hits / words.length) * 60));
        }
      }
    }
  }
  return best;
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "Method not allowed." }), {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY") || "";

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      return new Response(JSON.stringify({ success: false, error: "Supabase environment not configured." }), {
        status: 500,
        headers: corsHeaders,
      });
    }

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: "GEMINI_API_KEY secret is not configured in Supabase Edge Functions." }),
        { status: 500, headers: corsHeaders }
      );
    }

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ success: false, error: "Admin authentication required." }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    // 1. Verify caller is an authenticated Admin / Operations Staff member
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ success: false, error: "Invalid or expired session." }), {
        status: 401,
        headers: corsHeaders,
      });
    }

    const [{ data: isAdmin }, { data: isOps }] = await Promise.all([
      userClient.rpc("check_is_admin"),
      userClient.rpc("check_is_operations_staff"),
    ]);

    if (isAdmin !== true && isOps !== true) {
      return new Response(JSON.stringify({ success: false, error: "Forbidden: Admin access required." }), {
        status: 403,
        headers: corsHeaders,
      });
    }

    const body = await req.json().catch(() => ({}));
    let filePath: string = String(body?.filePath || "").trim();
    let fileType: string = String(body?.fileType || "").trim().toLowerCase();
    let fileName: string = String(body?.fileName || "").trim();
    const enquiryId: string = String(body?.enquiryId || "").trim();

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    if (!filePath && enquiryId) {
      const { data: rxRow } = await adminClient
        .from("prescriptions")
        .select("file_path, file_type, file_name")
        .eq("enquiry_id", enquiryId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (rxRow?.file_path) {
        filePath = rxRow.file_path;
        fileType = String(rxRow.file_type || "").toLowerCase();
        fileName = String(rxRow.file_name || "");
      }
    }

    if (!filePath) {
      return new Response(JSON.stringify({ success: false, error: "No prescription file found for this enquiry." }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    // Infer MIME type if missing
    if (!fileType) {
      const lowerPath = filePath.toLowerCase();
      if (lowerPath.endsWith(".pdf")) fileType = "application/pdf";
      else if (lowerPath.endsWith(".png")) fileType = "image/png";
      else if (lowerPath.endsWith(".webp")) fileType = "image/webp";
      else fileType = "image/jpeg";
    }
    if (fileType === "image/jpg") fileType = "image/jpeg";

    const supportedMimes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (!supportedMimes.includes(fileType)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Unsupported file format (${fileType}) for auto-extraction. Supported: PDF, JPG, PNG, WEBP.`,
        }),
        { status: 400, headers: corsHeaders }
      );
    }

    // 2. Download prescription file from private Storage bucket
    const { data: blob, error: dlErr } = await adminClient.storage.from("prescriptions").download(filePath);
    if (dlErr || !blob) {
      return new Response(
        JSON.stringify({ success: false, error: dlErr?.message || "Could not download prescription file from storage." }),
        { status: 404, headers: corsHeaders }
      );
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 10 * 1024 * 1024) {
      return new Response(JSON.stringify({ success: false, error: "Prescription file is empty or exceeds 10MB limit." }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const base64Data = uint8ToBase64(bytes);

    // 3. Call Gemini 2.5 Flash Vision/Document extraction (structured JSON)
    const prompt = [
      "You are a clinical operations assistant for a diagnostic lab in India (Health Express).",
      "Read this uploaded doctor's prescription (handwritten or printed image/PDF).",
      "Extract ONLY the diagnostic lab tests, blood tests, urine/stool tests, radiology scans (X-Ray, Ultrasound, MRI, CT, ECG, Echo), and health packages recommended.",
      "Do NOT include medicines, tablets, syrups, or prescriptions for drugs.",
      "Expand common Indian lab abbreviations into standard test names in `normalized_name` (e.g. CBC -> Complete Blood Count, LFT -> Liver Function Test, KFT/RFT -> Kidney Function Test, TFT -> Thyroid Profile, FBS -> Fasting Blood Sugar, PPBS -> Post Prandial Blood Sugar, HbA1c -> HbA1c, TSH -> Thyroid Stimulating Hormone, Lipid -> Lipid Profile, Vit D -> Vitamin D, Vit B12 -> Vitamin B12, ESR -> Erythrocyte Sedimentation Rate, CRP -> C-Reactive Protein, Urine R/M -> Urine Routine Examination).",
      "Return strictly valid JSON with this exact schema:",
      "{",
      '  "extracted_tests": [',
      '    { "raw_text": "exact text written on prescription", "normalized_name": "Standard diagnostic test name", "search_keywords": ["short keyword 1", "short keyword 2"] }',
      "  ],",
      '  "preparation_note": "short patient prep instruction if fasting/morning sample is implied, else empty string",',
      '  "unclear_items": ["any illegible handwritten line that Admin should double-check"],',
      '  "confidence": "high" | "medium" | "low"',
      "}",
    ].join("\n");

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;
    const geminiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              { inline_data: { mime_type: fileType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text().catch(() => "");
      return new Response(
        JSON.stringify({ success: false, error: `AI extraction failed (${geminiRes.status}): ${errText.slice(0, 180)}` }),
        { status: 502, headers: corsHeaders }
      );
    }

    const geminiJson = await geminiRes.json();
    const rawTextResponse = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    let parsed: {
      extracted_tests?: ExtractedItem[];
      preparation_note?: string;
      unclear_items?: string[];
      confidence?: string;
    } = {};

    try {
      parsed = JSON.parse(rawTextResponse);
    } catch {
      parsed = { extracted_tests: [], preparation_note: "", unclear_items: ["Could not parse structured test list."], confidence: "low" };
    }

    const extractedTests = Array.isArray(parsed.extracted_tests) ? parsed.extracted_tests.slice(0, 25) : [];

    // 4. Match each extracted test against active public.services catalog
    const recommendations: Array<{
      raw_text: string;
      normalized_name: string;
      best_match: ReturnType<typeof mapService>;
      alternatives: Array<ReturnType<typeof mapService>>;
      match_score: number;
    }> = [];
    const unmatched: Array<{ raw_text: string; normalized_name: string }> = [];

    for (const item of extractedTests) {
      const raw = String(item?.raw_text || "").trim();
      const norm = String(item?.normalized_name || raw).trim();
      const keywords = Array.isArray(item?.search_keywords) ? item.search_keywords.map((k) => String(k || "").trim()) : [];
      const searchTerms = Array.from(new Set([norm, raw, ...keywords].filter((t) => t.length >= 2))).slice(0, 4);

      if (searchTerms.length === 0) continue;

      const orFilters = searchTerms
        .map((t) => {
          const safe = t.replace(/[,%()]/g, " ").trim();
          return safe ? `service_name.ilike.%${safe}%,service_code.ilike.%${safe}%` : null;
        })
        .filter(Boolean)
        .join(",");

      if (!orFilters) {
        unmatched.push({ raw_text: raw || norm, normalized_name: norm });
        continue;
      }

      const { data: candidates } = await adminClient
        .from("services")
        .select("id, service_code, slug, service_name, category_id, category_name, mrp, selling_price, active")
        .eq("active", true)
        .or(orFilters)
        .limit(20);

      const rows = (candidates || []) as ServiceRow[];
      if (rows.length === 0) {
        unmatched.push({ raw_text: raw || norm, normalized_name: norm });
        continue;
      }

      const ranked = rows
        .map((r) => ({ row: r, score: scoreMatch(r.service_name, searchTerms) }))
        .sort((a, b) => b.score - a.score || (a.row.selling_price ?? 999999) - (b.row.selling_price ?? 999999));

      const top = ranked[0];
      if (!top || top.score < 25) {
        unmatched.push({ raw_text: raw || norm, normalized_name: norm });
        continue;
      }

      const seenNames = new Set<string>();
      const uniqueMapped: Array<ReturnType<typeof mapService>> = [];
      for (const r of ranked) {
        const key = r.row.service_name.trim().toLowerCase();
        if (seenNames.has(key)) continue;
        seenNames.add(key);
        uniqueMapped.push(mapService(r.row));
        if (uniqueMapped.length >= 4) break;
      }

      recommendations.push({
        raw_text: raw || norm,
        normalized_name: norm,
        best_match: uniqueMapped[0],
        alternatives: uniqueMapped.slice(1),
        match_score: top.score,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        file_name: fileName || filePath.split("/").pop() || "Prescription",
        recommendations,
        unmatched,
        unclear_items: Array.isArray(parsed.unclear_items) ? parsed.unclear_items.filter(Boolean) : [],
        preparation_note: String(parsed.preparation_note || "").trim(),
        confidence: String(parsed.confidence || "medium"),
      }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected extraction error.";
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: corsHeaders,
    });
  }
});
