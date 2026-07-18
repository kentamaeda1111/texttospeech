import { getCachedAudio, setCachedAudio } from "@/lib/audio-cache";
import { synthesizeElevenLabsSpeech } from "@/lib/elevenlabs";
import { resolveSpeakerTtsModel, getVoiceForSpeaker } from "@/lib/voiceConfig";

export interface LineAudioRequest {
  speaker: string;
  text: string;
  emotion: string;
}

export type LineAudioResult =
  | { ok: true; audio: Buffer; cacheHit: boolean }
  | { ok: false; error: string; status: number };

export function normalizeLineAudioRequest(
  body: Partial<LineAudioRequest>
): LineAudioRequest | null {
  const speaker = body.speaker?.trim();
  const text = body.text?.trim();
  const emotion = (body.emotion?.trim() || "neutral").toLowerCase();

  if (!speaker || !text) {
    return null;
  }

  return { speaker, text, emotion };
}

export async function getOrGenerateLineAudio(
  line: LineAudioRequest
): Promise<LineAudioResult> {
  const { speaker, text, emotion } = line;

  const assignment = getVoiceForSpeaker(speaker);
  if (!assignment) {
    return {
      ok: false,
      error: `No voice assigned for speaker "${speaker}". Assign one at /voices.`,
      status: 400,
    };
  }

  if (assignment.provider !== "elevenlabs") {
    return {
      ok: false,
      error: `Speaker "${speaker}" uses provider "${assignment.provider}", but only ElevenLabs is configured.`,
      status: 400,
    };
  }

  const modelId = resolveSpeakerTtsModel(assignment);
  const { voiceId } = assignment;

  const cached = getCachedAudio(speaker, text, emotion, modelId, voiceId);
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
    console.log("[TTS]", {
      speaker,
      voiceId,
      modelId,
      modelOverride: assignment.model ?? null,
      emotion,
      textPreview: text.slice(0, 80),
    });

    const audio = await synthesizeElevenLabsSpeech(
      apiKey,
      voiceId,
      text,
      emotion,
      modelId
    );
    setCachedAudio(speaker, text, emotion, modelId, voiceId, audio);
    return { ok: true, audio, cacheHit: false };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "TTS generation failed";
    return { ok: false, error: message, status: 502 };
  }
}
