export const CUSTOM_TAG_OPTIONS = [
  { id: "villain", label: "Villain" },
  { id: "hero", label: "Hero" },
  { id: "authoritative", label: "Authoritative" },
  { id: "weak", label: "Weak" },
  { id: "foolish", label: "Foolish" },
  { id: "smart", label: "Smart" },
  { id: "cunning", label: "Cunning" },
] as const;

export const MAX_CUSTOM_TAGS = 3;

export type CustomTagId = (typeof CUSTOM_TAG_OPTIONS)[number]["id"];

const VALID_TAG_IDS = new Set<string>(
  CUSTOM_TAG_OPTIONS.map((option) => option.id)
);

export type VoiceCustomTagsMap = Record<string, CustomTagId[]>;

export function formatCustomTagLabel(tagId: string): string {
  const match = CUSTOM_TAG_OPTIONS.find((option) => option.id === tagId);
  return match?.label ?? tagId;
}

export function normalizeCustomTags(tags: unknown): CustomTagId[] {
  if (!Array.isArray(tags)) {
    return [];
  }

  const normalized: CustomTagId[] = [];
  for (const tag of tags.slice(0, MAX_CUSTOM_TAGS)) {
    if (typeof tag !== "string") {
      continue;
    }
    const value = tag.trim();
    if (!value || !VALID_TAG_IDS.has(value) || normalized.includes(value as CustomTagId)) {
      continue;
    }
    normalized.push(value as CustomTagId);
  }

  return normalized;
}
