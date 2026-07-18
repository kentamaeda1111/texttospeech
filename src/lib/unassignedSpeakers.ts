import { getAllVoiceAssignments } from "@/lib/voiceConfig";
import { collectUniqueSpeakerIdsFromTranscripts } from "@/lib/transcript";

export function getUnassignedSpeakers(): string[] {
  const transcriptSpeakers = collectUniqueSpeakerIdsFromTranscripts();
  const assigned = new Set(
    getAllVoiceAssignments()
      .filter((entry) => entry.voiceId.trim() !== "")
      .map((entry) => entry.speakerId)
  );

  return transcriptSpeakers.filter((speaker) => !assigned.has(speaker));
}
