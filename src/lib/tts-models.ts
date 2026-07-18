/** Global default when a speaker has no per-assignment model override. */
export const ELEVENLABS_TTS_MODEL = "eleven_v3";

/** Models selectable per speaker in voices.json. */
export const SPEAKER_TTS_MODELS = [
  "eleven_v3",
  "eleven_multilingual_v2",
] as const;

export type SpeakerTtsModel = (typeof SPEAKER_TTS_MODELS)[number];

export const SPEAKER_MODEL_SELECT_OPTIONS = [
  { value: "", label: "Default (eleven_v3)" },
  { value: "eleven_multilingual_v2", label: "eleven_multilingual_v2" },
  { value: "eleven_v3", label: "eleven_v3" },
] as const;

export function isSpeakerTtsModel(value: string): value is SpeakerTtsModel {
  return (SPEAKER_TTS_MODELS as readonly string[]).includes(value);
}

export interface SpeakerModelSource {
  model?: SpeakerTtsModel;
}

export function resolveSpeakerTtsModel(
  assignment: SpeakerModelSource
): SpeakerTtsModel {
  return assignment.model ?? ELEVENLABS_TTS_MODEL;
}

export function supportsEmotionTags(modelId: string): boolean {
  return modelId === "eleven_v3";
}
