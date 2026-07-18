/** Active TTS provider for new voice assignments and synthesis. */
export const CURRENT_TTS_PROVIDER = "elevenlabs" as const;

export type TtsProvider = typeof CURRENT_TTS_PROVIDER | "openai";
