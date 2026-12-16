/**
 * HealthExpress — Sarvam AI Voice Edge Function (STT + TTS)
 *
 * Security & Architecture:
 * - Reads SARVAM_API_KEY strictly from Deno.env (never exposed to browser).
 * - Enforces CHAT_ALLOWED_ORIGINS CORS policy matching ai-chat.
 * - Supports:
 *     1. action = "stt": multipart/form-data or JSON base64 audio -> Sarvam /speech-to-text
 *     2. action = "tts": JSON text -> Sarvam /text-to-speech (bulbul:v2)
 */

const DEFAULT_ALLOWED_ORIGINS = [
  "https://healthexpress.care",
  "https://www.healthexpress.care",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const SARVAM_BASE_URL = "https://api.sarvam.ai";
const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB cap
const MAX_TTS_CHARS = 1350; // Up to 3 chunks of 450 chars
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQUESTS = 25;

const SUPPORTED_TTS_LANGUAGES = new Set([
  "en-IN",
  "hi-IN",
  "bn-IN",
  "kn-IN",
  "ml-IN",
  "mr-IN",
  "od-IN",
  "pa-IN",
  "ta-IN",
  "te-IN",
  "gu-IN",
]);

const ipBucketMap = new Map<string, { count: number; resetAt: number }>();

function getAllowedOrigins(): string[] {
  const raw = (Deno.env.get("CHAT_ALLOWED_ORIGINS") || "").trim();
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  return raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = getAllowedOrigins();
  const isAllowed = Boolean(origin && allowed.includes(origin));
  return {
    "Access-Control-Allow-Origin": isAllowed && origin ? origin : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
    },
  });
}

function checkRateLimit(req: Request): boolean {
  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    (req.headers.get("x-forwarded-for") || "").split(",")[0]?.trim() ||
    "unknown";

  const now = Date.now();
  const entry = ipBucketMap.get(ip);
  if (!entry || now > entry.resetAt) {
    ipBucketMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function stripMarkdownForSpeech(raw: string): string {
  return String(raw || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // [Label](/path) -> Label
    .replace(/https?:\/\/\S+/g, "") // strip raw URLs
    .replace(/[*_`~#>]/g, " ")
    .replace(/₹\s*([0-9,]+)/g, "$1 rupees")
    .replace(/\s+/g, " ")
    .trim();
}

function chunkTtsText(text: string, chunkLimit = 450, maxChunks = 3): string[] {
  const clean = text.slice(0, MAX_TTS_CHARS).trim();
  if (!clean) return [];

  const chunks: string[] = [];
  let remaining = clean;

  while (remaining.length > 0 && chunks.length < maxChunks) {
    if (remaining.length <= chunkLimit) {
      chunks.push(remaining);
      break;
    }
    let splitIdx = remaining.lastIndexOf(". ", chunkLimit);
    if (splitIdx < chunkLimit * 0.4) {
      splitIdx = remaining.lastIndexOf(" ", chunkLimit);
    }
    if (splitIdx <= 0) {
      splitIdx = chunkLimit;
    } else {
      splitIdx += 1;
    }
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }

  return chunks.filter(Boolean);
}

function resolveTtsLanguage(text: string, requestedLang?: string | null): string {
  if (requestedLang && SUPPORTED_TTS_LANGUAGES.has(requestedLang)) {
    return requestedLang;
  }
  // Detect Devanagari script -> Hindi
  if (/[\u0900-\u097F]/.test(text)) {
    return "hi-IN";
  }
  return "en-IN";
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const cleaned = b64.includes(",") ? b64.split(",")[1] : b64;
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function handleStt(
  sarvamKey: string,
  audioBytes: Uint8Array,
  mimeType: string,
  languageCode: string,
): Promise<{ transcript: string; language_code: string }> {
  const ext = mimeType.includes("wav")
    ? "wav"
    : mimeType.includes("ogg")
    ? "ogg"
    : mimeType.includes("mp4")
    ? "mp4"
    : mimeType.includes("mpeg") || mimeType.includes("mp3")
    ? "mp3"
    : "webm";

  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBytes)], { type: mimeType || "audio/webm" });
  form.append("file", blob, `voice.${ext}`);
  form.append("model", "saarika:v2.5");
  form.append("language_code", languageCode || "unknown");

  const res = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
    method: "POST",
    headers: {
      "api-subscription-key": sarvamKey,
    },
    body: form,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(`SARVAM_STT_ERROR_${res.status}`);
  }

  return {
    transcript: typeof data.transcript === "string" ? data.transcript.trim() : "",
    language_code: typeof data.language_code === "string" ? data.language_code : "en-IN",
  };
}

async function handleTts(
  sarvamKey: string,
  rawText: string,
  requestedLang?: string | null,
): Promise<{ audios: string[]; language_code: string }> {
  const spoken = stripMarkdownForSpeech(rawText);
  const chunks = chunkTtsText(spoken);
  if (chunks.length === 0) {
    throw new Error("EMPTY_TTS_TEXT");
  }

  const targetLang = resolveTtsLanguage(spoken, requestedLang);

  const res = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": sarvamKey,
    },
    body: JSON.stringify({
      inputs: chunks,
      target_language_code: targetLang,
      speaker: "anushka",
      model: "bulbul:v2",
      pitch: 0,
      pace: 1.0,
      loudness: 1.0,
      speech_sample_rate: 22050,
      enable_preprocessing: true,
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !Array.isArray(data.audios)) {
    throw new Error(`SARVAM_TTS_ERROR_${res.status}`);
  }

  return {
    audios: data.audios.filter((a: unknown): a is string => typeof a === "string" && a.length > 0),
    language_code: targetLang,
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const corsHeaders = buildCorsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405, corsHeaders);
  }

  if (origin) {
    const allowed = getAllowedOrigins();
    if (!allowed.includes(origin)) {
      return jsonResponse({ ok: false, error: "Origin not allowed." }, 403, corsHeaders);
    }
  }

  if (!checkRateLimit(req)) {
    return jsonResponse(
      { ok: false, error: "Too many voice requests. Please wait a moment and try again." },
      429,
      corsHeaders,
    );
  }

  const sarvamKey = (Deno.env.get("SARVAM_API_KEY") || "").trim();
  if (!sarvamKey) {
    return jsonResponse(
      { ok: false, error: "Voice service is not configured on the server." },
      503,
      corsHeaders,
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";

    // Multipart upload path for STT
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const lang = String(formData.get("language_code") || "unknown");
      if (!(file instanceof File)) {
        return jsonResponse({ ok: false, error: "Audio file is required." }, 400, corsHeaders);
      }
      const buffer = new Uint8Array(await file.arrayBuffer());
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_AUDIO_BYTES) {
        return jsonResponse({ ok: false, error: "Audio size is empty or exceeds 2 MB." }, 400, corsHeaders);
      }

      const sttRes = await handleStt(sarvamKey, buffer, file.type || "audio/webm", lang);
      return jsonResponse({ ok: true, ...sttRes }, 200, corsHeaders);
    }

    // JSON path for either STT (base64) or TTS
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, corsHeaders);
    }

    const action = String((body as Record<string, unknown>).action || "").toLowerCase();

    if (action === "stt") {
      const audioBase64 = String((body as Record<string, unknown>).audioBase64 || "");
      const mimeType = String((body as Record<string, unknown>).mimeType || "audio/webm");
      const languageCode = String((body as Record<string, unknown>).languageCode || "unknown");
      if (!audioBase64) {
        return jsonResponse({ ok: false, error: "Audio data is required." }, 400, corsHeaders);
      }
      const bytes = decodeBase64ToBytes(audioBase64);
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_AUDIO_BYTES) {
        return jsonResponse({ ok: false, error: "Audio size is empty or exceeds 2 MB." }, 400, corsHeaders);
      }
      const sttRes = await handleStt(sarvamKey, bytes, mimeType, languageCode);
      return jsonResponse({ ok: true, ...sttRes }, 200, corsHeaders);
    }

    if (action === "tts") {
      const text = String((body as Record<string, unknown>).text || "");
      const languageCode = (body as Record<string, unknown>).languageCode
        ? String((body as Record<string, unknown>).languageCode)
        : null;
      if (!text.trim()) {
        return jsonResponse({ ok: false, error: "Text is required for speech." }, 400, corsHeaders);
      }
      const ttsRes = await handleTts(sarvamKey, text, languageCode);
      return jsonResponse(
        { ok: true, audios: ttsRes.audios, mimeType: "audio/wav", language_code: ttsRes.language_code },
        200,
        corsHeaders,
      );
    }

    return jsonResponse({ ok: false, error: "Unsupported voice action." }, 400, corsHeaders);
  } catch (err) {
    const code = err instanceof Error ? err.message : "VOICE_PROCESSING_FAILED";
    console.error("[ai-voice] error:", code);
    return jsonResponse(
      { ok: false, error: "Unable to process voice right now. Please try typing your question." },
      502,
      corsHeaders,
    );
  }
});
