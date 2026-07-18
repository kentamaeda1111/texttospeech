/** e.g. 001_kid.mp3 — 1-based line number, zero-padded to 3 digits */
export function buildAudioFileName(
  lineNumber: number,
  speakerId: string
): string {
  const safeSpeaker = speakerId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${String(lineNumber).padStart(3, "0")}_${safeSpeaker}.mp3`;
}

export function buildEpisodeZipName(episodeFilename: string): string {
  const base = episodeFilename.replace(/\.[^.]+$/, "") || episodeFilename;
  const safe = base.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${safe}.zip`;
}

/** One speaker: chapter7_spanish_citizen_father.zip — multiple: chapter7_2_speakers.zip */
export function buildCharacterZipName(
  episodeFilename: string,
  speakerIds: string[]
): string {
  const base = episodeFilename.replace(/\.[^.]+$/, "") || episodeFilename;
  const safeBase = base.replace(/[^a-zA-Z0-9_-]/g, "_");

  if (speakerIds.length === 1) {
    const safeSpeaker = speakerIds[0].replace(/[^a-zA-Z0-9_-]/g, "_");
    return `${safeBase}_${safeSpeaker}.zip`;
  }

  return `${safeBase}_${speakerIds.length}_speakers.zip`;
}
