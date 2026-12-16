import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const VOICE_TIMEOUT_MS = 25_000;

async function invokeAiVoiceEdgeFunction(payload) {
  const isLocalDev = typeof import.meta !== 'undefined' && Boolean(import.meta.env?.DEV);

  if (!isLocalDev && (!isSupabaseConfigured || !supabase)) {
    throw new Error('SUPABASE_UNCONFIGURED');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), VOICE_TIMEOUT_MS);

  try {
    if (isLocalDev) {
      const res = await fetch('/functions/v1/ai-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') {
        throw new Error(`INVALID_VOICE_RESPONSE_${res.status}`);
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `VOICE_HTTP_${res.status}`);
      }
      return data;
    }

    const { data, error } = await supabase.functions.invoke('ai-voice', {
      body: payload,
      signal: controller.signal,
    });

    if (error) {
      let detailedMessage = error.message || 'VOICE_FUNCTION_ERROR';
      if (error.context && typeof error.context.json === 'function') {
        const errBody = await error.context.json().catch(() => null);
        if (errBody?.error) {
          detailedMessage = errBody.error;
        }
      }
      throw new Error(detailedMessage);
    }
    if (!data || typeof data !== 'object' || !data.ok) {
      throw new Error(data?.error || 'INVALID_VOICE_RESPONSE');
    }
    return data;
  } finally {
    clearTimeout(timeoutId);
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        reject(new Error('EMPTY_AUDIO_ENCODING'));
      } else {
        resolve(base64);
      }
    };
    reader.onerror = () => reject(new Error('AUDIO_READ_FAILED'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Send recorded audio blob to Sarvam STT via ai-voice Edge Function.
 */
export async function transcribeAudioBlob(blob, languageCode = 'unknown') {
  if (!blob || blob.size === 0) {
    throw new Error('No audio recorded. Please try speaking again.');
  }
  const audioBase64 = await blobToBase64(blob);
  const data = await invokeAiVoiceEdgeFunction({
    action: 'stt',
    audioBase64,
    mimeType: blob.type || 'audio/webm',
    languageCode,
  });

  return {
    transcript: typeof data.transcript === 'string' ? data.transcript.trim() : '',
    languageCode: typeof data.language_code === 'string' ? data.language_code : 'en-IN',
  };
}

/**
 * Convert assistant reply text to speech via Sarvam TTS (bulbul:v2) via ai-voice Edge Function.
 */
export async function synthesizeSpeech(text, languageCode = null) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText) {
    throw new Error('Empty text for speech synthesis.');
  }
  const data = await invokeAiVoiceEdgeFunction({
    action: 'tts',
    text: cleanText,
    languageCode,
  });

  return {
    audios: Array.isArray(data.audios) ? data.audios : [],
    mimeType: data.mimeType || 'audio/wav',
    languageCode: data.language_code || 'en-IN',
  };
}

/**
 * Play one or more base64 audio chunks sequentially, returning a stop() handle.
 */
export function playBase64AudioQueue(audios = [], mimeType = 'audio/wav', { onEnded, onError } = {}) {
  let stopped = false;
  let currentAudio = null;
  let index = 0;

  const stop = () => {
    stopped = true;
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {
        // Ignore cleanup errors
      }
      currentAudio = null;
    }
  };

  const playNext = () => {
    if (stopped || index >= audios.length) {
      if (!stopped && onEnded) onEnded();
      return;
    }

    const b64 = audios[index];
    index += 1;
    const audio = new Audio(`data:${mimeType};base64,${b64}`);
    currentAudio = audio;

    audio.onended = () => {
      if (!stopped) playNext();
    };
    audio.onerror = () => {
      if (!stopped) {
        if (onError) onError(new Error('Audio playback failed'));
        if (onEnded) onEnded();
      }
    };

    audio.play().catch((err) => {
      if (!stopped) {
        if (onError) onError(err);
        if (onEnded) onEnded();
      }
    });
  };

  playNext();
  return { stop };
}
