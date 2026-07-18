/** Sentinel value for voices with no ElevenLabs collection membership. */
export const UNCOLLECTED_COLLECTION_VALUE = "__uncollected__";

export type VoiceCollectionsMap = Record<string, string>;

export function formatCollectionLabel(
  value: string,
  collections: VoiceCollectionsMap
): string {
  if (value === UNCOLLECTED_COLLECTION_VALUE) {
    return "Uncollected";
  }
  return collections[value] ?? value;
}
