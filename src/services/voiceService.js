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

function encodeMonoWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function convertBlobToWav(blob) {
  const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AudioCtx) return blob;

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const targetRate = 16000;
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * targetRate), targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return encodeMonoWav(rendered.getChannelData(0), targetRate);
  } catch {
    return blob;
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Send recorded audio blob to Sarvam STT via ai-voice Edge Function.
 */
export async function transcribeAudioBlob(blob, languageCode = 'unknown') {
  if (!blob || blob.size === 0) {
    throw new Error('No audio recorded. Please try speaking again.');
  }
  const normalizedBlob = await convertBlobToWav(blob);
  const cleanMime = (normalizedBlob.type || 'audio/wav').split(';')[0].trim() || 'audio/wav';
  const audioBase64 = await blobToBase64(normalizedBlob);
  const data = await invokeAiVoiceEdgeFunction({
    action: 'stt',
    audioBase64,
    mimeType: cleanMime,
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
