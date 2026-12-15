import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { processUserMessage } from './chatbotEngine.js';

/**
 * HEALTH EXPRESS — LIVE WEBSITE-GROUNDED AI SERVICE (Phase 5)
 *
 * All AI requests are routed securely through the Supabase Edge Function:
 *   /functions/v1/ai-chat
 *
 * Security guarantees:
 * - Zero Gemini/OpenAI API keys in browser code, VITE_* env vars, or localStorage.
 * - Zero direct browser-side LLM calls.
 * - Falls back only to safe non-commercial deterministic guardrails if offline.
 */

const EDGE_FUNCTION_TIMEOUT_MS = 25_000;
const MAX_HISTORY_TURNS = 6;

function getAnonymousSessionId() {
  try {
    const key = 'hex_anon_session_id';
    let sid = sessionStorage.getItem(key);
    if (!sid || !/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
      sid = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, sid);
    }
    return sid;
  } catch {
    return null;
  }
}

let lastEngineStatus = {
  isOnline: true,
  engineType: 'SUPABASE_EDGE_FUNCTION (ai-chat)',
  activeProvider: 'gemini',
  activeModel: 'gemini-2.5-flash',
  activeKeySource: 'Supabase Edge Function Secrets',
  lastError: null,
  lastCheckedAt: new Date().toISOString(),
};

export function detectProviderFromKey() {
  return { provider: 'gemini', model: 'gemini-2.5-flash' };
}

export function getEffectiveApiKey() {
  // Browser-side AI keys are intentionally disabled; keys live in Supabase Edge Function secrets.
  return { key: '', source: 'Supabase Edge Function Secrets', activeProvider: 'gemini' };
}

export function getGeminiEngineStatus() {
  return {
    ...lastEngineStatus,
    hasApiKey: isSupabaseConfigured,
  };
}

/**
 * Diagnostic test connection for Admin Panel (tests Edge Function health without exposing keys)
 */
export async function testAiConnection() {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase client is not configured.' };
  }

  try {
    const res = await askGeminiAssistant('What categories do you offer?', [], { currentPath: '/admin' });
    if (res && res.text) {
      const activeLabel = res.provider === 'gpt-4o-mini'
        ? 'OpenAI GPT-4o-mini (fallback)'
        : 'Gemini 2.5 Flash';
      return {
        success: true,
        message: `Connected to Supabase Edge Function (ai-chat) — ${activeLabel}.`,
      };
    }
    return { success: false, error: 'Edge Function returned an empty response.' };
  } catch (err) {
    return { success: false, error: err?.message || 'Edge Function connection test failed.' };
  }
}

/**
 * Invoke the Supabase Edge Function `ai-chat` with timeout protection.
 * In local Vite development (`import.meta.env.DEV`), routes through the Vite dev proxy
 * (`/functions/v1/ai-chat` -> `http://localhost:8000`) to avoid remote CORS blocks.
 * Production builds always use `supabase.functions.invoke('ai-chat')`.
 */
async function invokeAiChatEdgeFunction(payload) {
  const isLocalDev = typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV);

  if (!isLocalDev && (!isSupabaseConfigured || !supabase)) {
    throw new Error('SUPABASE_UNCONFIGURED');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), EDGE_FUNCTION_TIMEOUT_MS);

  try {
    if (isLocalDev) {
      const res = await fetch('/functions/v1/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') {
        throw new Error(`INVALID_EDGE_RESPONSE_${res.status}`);
      }
      if (!res.ok && typeof data.text !== 'string') {
        throw new Error(data.error || `EDGE_FUNCTION_HTTP_${res.status}`);
      }
      return data;
    }

    const { data, error } = await supabase.functions.invoke('ai-chat', {
      body: payload,
      signal: controller.signal,
    });

    if (error) {
      throw new Error(error.message || 'EDGE_FUNCTION_ERROR');
    }
    if (!data || typeof data !== 'object') {
      throw new Error('INVALID_EDGE_RESPONSE');
    }
    return data;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Main AI Assistant Entry Point
 */
export async function askGeminiAssistant(rawQuery, conversationHistory = [], userContext = {}) {
  const cleanQuery = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  if (!cleanQuery) {
    return processUserMessage('', userContext?.currentPath || '/', userContext);
  }

  const sanitizedHistory = (Array.isArray(conversationHistory) ? conversationHistory : [])
    .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
    .slice(-MAX_HISTORY_TURNS)
    .map((m) => ({
      role: m.sender === 'assistant' || m.role === 'assistant' ? 'assistant' : 'user',
      text: m.text.trim().slice(0, 500),
    }));

  const safeContext = {
    currentPath: typeof userContext?.currentPath === 'string' ? userContext.currentPath : '/',
    pincode: typeof userContext?.pincode === 'string' ? userContext.pincode.trim() : null,
  };

  try {
    const data = await invokeAiChatEdgeFunction({
      message: cleanQuery,
      query: cleanQuery,
      history: sanitizedHistory,
      userContext: safeContext,
      sessionId: getAnonymousSessionId(),
    });

    const meta = data.meta && typeof data.meta === 'object' ? data.meta : {};
    const resolvedProvider = typeof data.provider === 'string'
      ? data.provider
      : (meta.provider || 'gemini');
    const resolvedToolsUsed = Array.isArray(data.toolsUsed)
      ? data.toolsUsed
      : (Array.isArray(meta.tools_used) ? meta.tools_used : []);

    lastEngineStatus = {
      isOnline: Boolean(data.ok),
      engineType: meta.provider
        ? `EDGE (${String(meta.provider).toUpperCase()} / ${String(meta.model || '')})`
        : 'SUPABASE_EDGE_FUNCTION (ai-chat)',
      activeProvider: meta.provider || resolvedProvider,
      activeModel: meta.model || resolvedProvider,
      activeKeySource: 'Supabase Edge Function Secrets',
      lastError: data.ok ? null : (data.error || 'EDGE_DEGRADED'),
      lastCheckedAt: new Date().toISOString(),
    };

    return {
      ok: Boolean(data.ok),
      intent: typeof data.intent === 'string' ? data.intent : 'AI_GROUNDED_RESPONSE',
      text: typeof data.text === 'string' && data.text.trim()
        ? data.text.trim()
        : "I'm unable to retrieve live information right now. Let me connect you to your Health Manager.",
      links: Array.isArray(data.links) ? data.links : [],
      sources: Array.isArray(data.sources) ? data.sources : [],
      serviceCards: Array.isArray(data.serviceCards) ? data.serviceCards : [],
      provider: resolvedProvider,
      answerType: typeof data.answerType === 'string' ? data.answerType : 'general_guidance',
      toolsUsed: resolvedToolsUsed,
      quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : [],
      whatsappMsg: typeof data.whatsappMsg === 'string' ? data.whatsappMsg : null,
      meta,
    };
  } catch (err) {
    lastEngineStatus = {
      isOnline: false,
      engineType: 'SAFE_FALLBACK',
      activeProvider: 'gemini',
      activeModel: 'gemini-2.5-flash',
      activeKeySource: 'Supabase Edge Function Secrets',
      lastError: err?.message || 'EDGE_UNREACHABLE',
      lastCheckedAt: new Date().toISOString(),
    };

    const fallback = processUserMessage(cleanQuery, safeContext.currentPath, safeContext);
    return {
      ...fallback,
      sources: [],
      serviceCards: [],
      provider: 'local_fallback',
      answerType: fallback?.intent === 'EMERGENCY_RESPONSE' || fallback?.intent === 'MEDICAL_ADVICE_REFUSAL' ? 'safety' : 'general_guidance',
      toolsUsed: [],
    };
  }
}
