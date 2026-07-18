import fs from "fs";
import path from "path";
import {
  normalizeCustomTags,
  type CustomTagId,
  type VoiceCustomTagsMap,
} from "@/lib/voiceCustomTags.shared";

const TAGS_PATH = path.join(process.cwd(), "config", "voice-custom-tags.json");

export {
  CUSTOM_TAG_OPTIONS,
  formatCustomTagLabel,
  MAX_CUSTOM_TAGS,
  normalizeCustomTags,
  type CustomTagId,
  type VoiceCustomTagsMap,
} from "@/lib/voiceCustomTags.shared";

function defaultTags(): VoiceCustomTagsMap {
  return {};
}

export function readVoiceCustomTags(): VoiceCustomTagsMap {
  if (!fs.existsSync(TAGS_PATH)) {
    const tags = defaultTags();
    writeVoiceCustomTags(tags);
    return tags;
  }

  const raw = fs.readFileSync(TAGS_PATH, "utf-8");
  const parsed = JSON.parse(raw) as Record<string, unknown>;

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return defaultTags();
  }

  const tags: VoiceCustomTagsMap = {};
  for (const [voiceId, value] of Object.entries(parsed)) {
    const normalized = normalizeCustomTags(value);
    if (normalized.length > 0) {
      tags[voiceId] = normalized;
    }
  }

  return tags;
}

export function writeVoiceCustomTags(tags: VoiceCustomTagsMap): void {
  const dir = path.dirname(TAGS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(TAGS_PATH, JSON.stringify(tags, null, 2) + "\n", "utf-8");
}

export function setVoiceCustomTags(
  voiceId: string,
  tags: unknown
): VoiceCustomTagsMap {
  const normalizedId = voiceId.trim();
  const normalizedTags = normalizeCustomTags(tags);
  const allTags = readVoiceCustomTags();

  if (normalizedTags.length === 0) {
    delete allTags[normalizedId];
  } else {
    allTags[normalizedId] = normalizedTags;
  }

  writeVoiceCustomTags(allTags);
  return allTags;
}

export function getVoiceCustomTags(voiceId: string): CustomTagId[] {
  return readVoiceCustomTags()[voiceId.trim()] ?? [];
}
