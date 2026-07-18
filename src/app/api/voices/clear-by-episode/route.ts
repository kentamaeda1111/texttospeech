import { NextRequest, NextResponse } from "next/server";
import { collectUniqueSpeakerIdsFromTranscript } from "@/lib/transcript";
import {
  deleteVoiceAssignments,
  getAllVoiceAssignments,
} from "@/lib/voiceConfig";

export const dynamic = "force-dynamic";

function getAssignedSpeakersToRemove(filename: string): {
  filename: string;
  episodeSpeakers: string[];
  toRemove: string[];
} {
  const safeName = filename.trim();
  const episodeSpeakers = collectUniqueSpeakerIdsFromTranscript(safeName);
  const assigned = new Set(
    getAllVoiceAssignments()
      .filter((entry) => entry.voiceId.trim() !== "")
      .map((entry) => entry.speakerId)
  );

  const toRemove = episodeSpeakers.filter((speaker) => assigned.has(speaker));

  return { filename: safeName, episodeSpeakers, toRemove };
}

export async function GET(request: NextRequest) {
  const filename = request.nextUrl.searchParams.get("filename")?.trim();

  if (!filename) {
    return NextResponse.json(
      { error: "filename query parameter is required" },
      { status: 400 }
    );
  }

  try {
    const result = getAssignedSpeakersToRemove(filename);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to read transcript";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { filename?: string };
  const filename = body.filename?.trim();

  if (!filename) {
    return NextResponse.json({ error: "filename is required" }, { status: 400 });
  }

  try {
    const { toRemove } = getAssignedSpeakersToRemove(filename);

    if (toRemove.length === 0) {
      return NextResponse.json({
        filename,
        removed: [],
        message: "No voice assignments to remove for this episode.",
      });
    }

    const removed = deleteVoiceAssignments(toRemove);

    return NextResponse.json({
      filename,
      removed,
      entries: getAllVoiceAssignments(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to clear assignments";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
