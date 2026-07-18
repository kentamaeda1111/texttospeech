import { getCachedAudio, setCachedAudio } from "@/lib/audio-cache";
import { synthesizeElevenLabsSpeech } from "@/lib/elevenlabs";
import type { SpeakerTtsModel } from "@/lib/tts-models";

/** Fixed phrase for live voice previews in the Voice Browser. */
export const VOICE_PREVIEW_SAMPLE_TEXT =
  "Hello! How are you doing today? I hope everything is going well.";

const PREVIEW_SPEAKER = "__voice_preview__";
const PREVIEW_EMOTION = "neutral";

export type VoicePreviewResult =
  | { ok: true; audio: Buffer; cacheHit: boolean }
  | { ok: false; error: string; status: number };

export async function getOrGenerateVoicePreview(
  voiceId: string,
  modelId: SpeakerTtsModel
): Promise<VoicePreviewResult> {
  const normalizedVoiceId = voiceId.trim();
  if (!normalizedVoiceId) {
    return { ok: false, error: "voiceId is required", status: 400 };
  }

  const cached = getCachedAudio(
    PREVIEW_SPEAKER,
    VOICE_PREVIEW_SAMPLE_TEXT,
    PREVIEW_EMOTION,
    modelId,
    normalizedVoiceId
  );
  if (cached) {
    return { ok: true, audio: cached, cacheHit: true };
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      error: "ELEVENLABS_API_KEY is not configured",
      status: 500,
    };
  }

  try {
    const audio = await synthesizeElevenLabsSpeech(
      apiKey,
      normalizedVoiceId,
      VOICE_PREVIEW_SAMPLE_TEXT,
      PREVIEW_EMOTION,
      modelId
    );
    setCachedAudio(
      PREVIEW_SPEAKER,
      VOICE_PREVIEW_SAMPLE_TEXT,
      PREVIEW_EMOTION,
      modelId,
      normalizedVoiceId,
      audio
    );
    return { ok: true, audio, cacheHit: false };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Voice preview failed";
    return { ok: false, error: message, status: 502 };
  }
}
