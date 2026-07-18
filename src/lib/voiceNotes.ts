import fs from "fs";
import path from "path";

const NOTES_PATH = path.join(process.cwd(), "config", "voice-notes.json");

export type VoiceNotesMap = Record<string, string>;

function defaultNotes(): VoiceNotesMap {
  return {};
}

export function readVoiceNotes(): VoiceNotesMap {
  if (!fs.existsSync(NOTES_PATH)) {
    const notes = defaultNotes();
    writeVoiceNotes(notes);
    return notes;
  }

  const raw = fs.readFileSync(NOTES_PATH, "utf-8");
  const parsed = JSON.parse(raw) as VoiceNotesMap;

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return defaultNotes();
  }

  return parsed;
}

export function writeVoiceNotes(notes: VoiceNotesMap): void {
  const dir = path.dirname(NOTES_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(NOTES_PATH, JSON.stringify(notes, null, 2) + "\n", "utf-8");
}

export function setVoiceNote(voiceId: string, note: string): VoiceNotesMap {
  const normalizedId = voiceId.trim();
  const normalizedNote = note.trim();
  const notes = readVoiceNotes();

  if (!normalizedNote) {
    delete notes[normalizedId];
  } else {
    notes[normalizedId] = normalizedNote;
  }

  writeVoiceNotes(notes);
  return notes;
}

export function getVoiceNote(voiceId: string): string {
  return readVoiceNotes()[voiceId.trim()] ?? "";
}
