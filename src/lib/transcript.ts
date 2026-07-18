import fs from "fs";
import path from "path";

export interface TranscriptLine {
  index: number;
  speaker: string;
  emotion: string;
  text: string;
}

const TRANSCRIPT_DIR = path.join(process.cwd(), "transcript");
const DEFAULT_EMOTION = "neutral";

/** speaker_id[emotion]: text  — emotion is optional */
const DIALOGUE_PATTERN = /^([^:\[]+?)(?:\[([^\]]+)\])?\s*:\s*(.+)$/;

/** [HH:MM:SS:FF - HH:MM:SS:FF] */
const TIMECODE_PATTERN =
  /^\[\d{2}:\d{2}:\d{2}:\d{2}\s*-\s*\d{2}:\d{2}:\d{2}:\d{2}\]$/;

/** Standalone delivery cue, e.g. [pause] or [realizing] */
const STANDALONE_CUE_PATTERN = /^\[[^\]]+\]$/;

export function getTranscriptDir(): string {
  return TRANSCRIPT_DIR;
}

export function listTranscriptFiles(): string[] {
  if (!fs.existsSync(TRANSCRIPT_DIR)) {
    return [];
  }

  return fs
    .readdirSync(TRANSCRIPT_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function isTimecodeLine(line: string): boolean {
  return TIMECODE_PATTERN.test(line.trim());
}

export function isStandaloneBracketCue(line: string): boolean {
  const trimmed = line.trim();
  if (!STANDALONE_CUE_PATTERN.test(trimmed)) {
    return false;
  }
  return !isTimecodeLine(trimmed);
}

/** Trim, drop blank/timecode lines, strip markdown bold markers. */
export function normalizeTranscriptRawLine(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (isTimecodeLine(trimmed)) {
    return null;
  }

  return trimmed.replace(/\*\*/g, "").trim();
}

export function parseDialogueContent(
  normalized: string
): Omit<TranscriptLine, "index"> | null {
  const match = normalized.match(DIALOGUE_PATTERN);
  if (!match) {
    return {
      speaker: "unknown",
      emotion: DEFAULT_EMOTION,
      text: normalized,
    };
  }

  const speaker = match[1].trim();
  const emotion = (match[2]?.trim() || DEFAULT_EMOTION).toLowerCase();
  const text = match[3].trim();

  if (!text) {
    return null;
  }

  return { speaker, emotion, text };
}

/** Parse a single raw line (backward-compatible helper; no cue merging). */
export function parseTranscriptLine(
  line: string,
  index: number
): TranscriptLine | null {
  const normalized = normalizeTranscriptRawLine(line);
  if (!normalized) {
    return null;
  }

  if (isStandaloneBracketCue(normalized)) {
    return null;
  }

  const parsed = parseDialogueContent(normalized);
  if (!parsed) {
    return null;
  }

  return { index, ...parsed };
}

export function parseTranscriptContent(content: string): TranscriptLine[] {
  const rawLines = content.split(/\r?\n/);
  const entries: Omit<TranscriptLine, "index">[] = [];
  let pendingCuePrefix: string | null = null;

  for (const rawLine of rawLines) {
    const normalized = normalizeTranscriptRawLine(rawLine);
    if (!normalized) {
      continue;
    }

    if (isStandaloneBracketCue(normalized)) {
      if (entries.length > 0) {
        const last = entries[entries.length - 1];
        last.text = `${last.text} ${normalized}`.trim();
      } else {
        pendingCuePrefix = pendingCuePrefix
          ? `${pendingCuePrefix} ${normalized}`.trim()
          : normalized;
      }
      continue;
    }

    const parsed = parseDialogueContent(normalized);
    if (!parsed) {
      continue;
    }

    if (pendingCuePrefix) {
      parsed.text = `${pendingCuePrefix} ${parsed.text}`.trim();
      pendingCuePrefix = null;
    }

    entries.push(parsed);
  }

  return entries.map((entry, index) => ({ ...entry, index }));
}

export function readTranscriptFile(filename: string): TranscriptLine[] {
  const safeName = path.basename(filename);
  const filePath = path.join(TRANSCRIPT_DIR, safeName);

  if (!fs.existsSync(filePath)) {
    throw new Error(`Transcript not found: ${safeName}`);
  }

  const content = fs.readFileSync(filePath, "utf-8");
  return parseTranscriptContent(content);
}

export function collectUniqueSpeakerIdsFromTranscript(filename: string): string[] {
  const speakers = new Set<string>();

  for (const line of readTranscriptFile(filename)) {
    if (line.speaker && line.speaker !== "unknown") {
      speakers.add(line.speaker);
    }
  }

  return Array.from(speakers).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );
}

export function collectUniqueSpeakerIdsFromTranscripts(): string[] {
  const speakers = new Set<string>();

  for (const filename of listTranscriptFiles()) {
    try {
      for (const line of readTranscriptFile(filename)) {
        if (line.speaker && line.speaker !== "unknown") {
          speakers.add(line.speaker);
        }
      }
    } catch {
      // Skip unreadable files
    }
  }

  return Array.from(speakers);
}
