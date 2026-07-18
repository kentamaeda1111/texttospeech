import {
  ELEVENLABS_TTS_MODEL,
  supportsEmotionTags,
} from "@/lib/tts-models";

export { ELEVENLABS_TTS_MODEL };

export interface ElevenLabsVoiceLabels {
  gender?: string;
  accent?: string;
  age?: string;
  /** ElevenLabs API field name is `descriptive` (tone/style). */
  descriptive?: string;
  use_case?: string;
}

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  preview_url?: string;
  labels?: ElevenLabsVoiceLabels;
  collection_ids?: string[];
}

interface ElevenLabsVoiceRaw {
  voice_id: string;
  name: string;
  preview_url?: string;
  labels?: Record<string, string>;
  collection_ids?: string[] | null;
}

interface ElevenLabsVoicesResponse {
  voices: ElevenLabsVoiceRaw[];
}

function mapVoiceLabels(
  labels?: Record<string, string>
): ElevenLabsVoiceLabels | undefined {
  if (!labels) {
    return undefined;
  }

  const mapped: ElevenLabsVoiceLabels = {
    gender: labels.gender,
    accent: labels.accent,
    age: labels.age,
    descriptive: labels.descriptive,
    use_case: labels.use_case,
  };

  const hasValues = Object.values(mapped).some(Boolean);
  return hasValues ? mapped : undefined;
}

export function buildElevenLabsText(
  text: string,
  emotion: string,
  modelId: string = ELEVENLABS_TTS_MODEL
): string {
  const normalizedEmotion = emotion.trim().toLowerCase();
  const withEmotionPrefix =
    normalizedEmotion && normalizedEmotion !== "neutral"
      ? `[${normalizedEmotion}] ${text}`
      : text;

  if (supportsEmotionTags(modelId)) {
    return withEmotionPrefix;
  }

  // eleven_multilingual_v2 (and other non-v3 models) do not interpret ElevenLabs
  // inline delivery tags — they read "[pause]", "[laughs]", "[calling out]", etc.
  // aloud as literal text. Strip all [...] cues after the full string is assembled.
  return withEmotionPrefix.replace(/\[[^\]]*\]/g, "").trim();
}

export async function fetchElevenLabsVoices(
  apiKey: string
): Promise<ElevenLabsVoice[]> {
  const response = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: {
      "xi-api-key": apiKey,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`ElevenLabs voices request failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as ElevenLabsVoicesResponse;
  return (data.voices ?? [])
    .map((voice) => ({
      voice_id: voice.voice_id,
      name: voice.name,
      preview_url: voice.preview_url,
      labels: mapVoiceLabels(voice.labels),
      collection_ids: voice.collection_ids ?? [],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function synthesizeElevenLabsSpeech(
  apiKey: string,
  voiceId: string,
  text: string,
  emotion: string,
  modelId: string = ELEVENLABS_TTS_MODEL
): Promise<Buffer> {
  const payloadText = buildElevenLabsText(text, emotion, modelId);
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;
  const payload = {
    text: payloadText,
    model_id: modelId,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`ElevenLabs TTS failed (${response.status}): ${body}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
