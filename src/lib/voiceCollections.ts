import fs from "fs";
import path from "path";
import type { VoiceCollectionsMap } from "@/lib/voiceCollections.shared";

const COLLECTIONS_PATH = path.join(
  process.cwd(),
  "config",
  "voice-collections.json"
);

export {
  formatCollectionLabel,
  UNCOLLECTED_COLLECTION_VALUE,
  type VoiceCollectionsMap,
} from "@/lib/voiceCollections.shared";

export function readVoiceCollections(): VoiceCollectionsMap {
  if (!fs.existsSync(COLLECTIONS_PATH)) {
    return {};
  }

  const raw = fs.readFileSync(COLLECTIONS_PATH, "utf-8");
  const parsed = JSON.parse(raw) as VoiceCollectionsMap;

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {};
  }

  const collections: VoiceCollectionsMap = {};
  for (const [id, name] of Object.entries(parsed)) {
    if (typeof name === "string" && name.trim()) {
      collections[id] = name.trim();
    }
  }

  return collections;
}
