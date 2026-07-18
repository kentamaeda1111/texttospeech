import fs from "fs";
import path from "path";
import {
  isSpeakerTtsModel,
  resolveSpeakerTtsModel,
  type SpeakerTtsModel,
} from "@/lib/tts-models";
import { CURRENT_TTS_PROVIDER, type TtsProvider } from "@/lib/tts-providers";

export interface VoiceAssignment {
  speakerId: string;
  voiceId: string;
  provider: TtsProvider;
  /** Per-speaker TTS model override. Omit to use global default (eleven_v3). */
  model?: SpeakerTtsModel;
}

export { resolveSpeakerTtsModel };

export interface VoiceConfigFile {
  entries: VoiceAssignment[];
}

const CONFIG_PATH = path.join(process.cwd(), "config", "voices.json");

function defaultConfig(): VoiceConfigFile {
  return { entries: [] };
}

export function readVoiceConfig(): VoiceConfigFile {
  if (!fs.existsSync(CONFIG_PATH)) {
    const config = defaultConfig();
    writeVoiceConfig(config);
    return config;
  }

  const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
  const parsed = JSON.parse(raw) as VoiceConfigFile;

  if (!Array.isArray(parsed.entries)) {
    return defaultConfig();
  }

  return parsed;
}

export function writeVoiceConfig(config: VoiceConfigFile): void {
  const dir = path.dirname(CONFIG_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", "utf-8");
}

export function getAllVoiceAssignments(): VoiceAssignment[] {
  return readVoiceConfig().entries;
}

export function getVoiceForSpeaker(speakerId: string): VoiceAssignment | null {
  const normalized = speakerId.trim();
  return (
    readVoiceConfig().entries.find(
      (entry) => entry.speakerId === normalized && entry.voiceId.trim() !== ""
    ) ?? null
  );
}

export function hasVoiceAssignment(speakerId: string): boolean {
  return getVoiceForSpeaker(speakerId) !== null;
}

function normalizeAssignmentModel(
  model: SpeakerTtsModel | null | undefined
): SpeakerTtsModel | undefined {
  if (model === undefined) {
    return undefined;
  }
  if (model === null) {
    return undefined;
  }
  if (!isSpeakerTtsModel(model)) {
    throw new Error(`Invalid TTS model: ${model}`);
  }
  return model;
}

function buildVoiceAssignment(
  speakerId: string,
  voiceId: string,
  provider: TtsProvider,
  model: SpeakerTtsModel | undefined
): VoiceAssignment {
  const entry: VoiceAssignment = {
    speakerId,
    voiceId,
    provider,
  };
  if (model) {
    entry.model = model;
  }
  return entry;
}

export function upsertVoiceAssignment(
  speakerId: string,
  voiceId: string,
  provider: TtsProvider = CURRENT_TTS_PROVIDER,
  model?: SpeakerTtsModel | null
): VoiceAssignment {
  const config = readVoiceConfig();
  const normalizedSpeaker = speakerId.trim();
  const normalizedVoice = voiceId.trim();
  const normalizedModel = normalizeAssignmentModel(model);

  const existingIndex = config.entries.findIndex(
    (e) => e.speakerId === normalizedSpeaker
  );
  const existing = existingIndex >= 0 ? config.entries[existingIndex] : null;
  const resolvedModel =
    normalizedModel === undefined ? existing?.model : normalizedModel;

  const entry = buildVoiceAssignment(
    normalizedSpeaker,
    normalizedVoice,
    provider,
    resolvedModel
  );

  if (existingIndex >= 0) {
    config.entries[existingIndex] = entry;
  } else {
    config.entries.push(entry);
  }

  config.entries.sort((a, b) =>
    a.speakerId.localeCompare(b.speakerId, undefined, { numeric: true })
  );

  writeVoiceConfig(config);
  return entry;
}

export function updateSpeakerModel(
  speakerId: string,
  model: SpeakerTtsModel | null
): VoiceAssignment | null {
  const config = readVoiceConfig();
  const normalizedSpeaker = speakerId.trim();
  const index = config.entries.findIndex(
    (entry) => entry.speakerId === normalizedSpeaker
  );

  if (index < 0) {
    return null;
  }

  const existing = config.entries[index];
  const normalizedModel = normalizeAssignmentModel(model);
  const entry = buildVoiceAssignment(
    existing.speakerId,
    existing.voiceId,
    existing.provider,
    normalizedModel
  );

  config.entries[index] = entry;
  writeVoiceConfig(config);
  return entry;
}

export function deleteVoiceAssignment(speakerId: string): boolean {
  const config = readVoiceConfig();
  const normalizedSpeaker = speakerId.trim();
  const nextEntries = config.entries.filter(
    (entry) => entry.speakerId !== normalizedSpeaker
  );

  if (nextEntries.length === config.entries.length) {
    return false;
  }

  writeVoiceConfig({ entries: nextEntries });
  return true;
}

export function deleteVoiceAssignments(speakerIds: string[]): string[] {
  const toRemove = new Set(
    speakerIds.map((id) => id.trim()).filter((id) => id.length > 0)
  );
  if (toRemove.size === 0) {
    return [];
  }

  const config = readVoiceConfig();
  const removed: string[] = [];
  const nextEntries = config.entries.filter((entry) => {
    if (toRemove.has(entry.speakerId)) {
      removed.push(entry.speakerId);
      return false;
    }
    return true;
  });

  if (removed.length === 0) {
    return [];
  }

  writeVoiceConfig({ entries: nextEntries });
  return removed.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
