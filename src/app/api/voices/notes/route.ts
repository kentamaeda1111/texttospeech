import { NextRequest, NextResponse } from "next/server";
import { readVoiceNotes, setVoiceNote } from "@/lib/voiceNotes";

export const dynamic = "force-dynamic";

export async function GET() {
  const notes = readVoiceNotes();
  return NextResponse.json({ notes });
}

export async function PUT(request: NextRequest) {
  const body = (await request.json()) as {
    voiceId?: string;
    note?: string;
  };

  const voiceId = body.voiceId?.trim();
  if (!voiceId) {
    return NextResponse.json({ error: "voiceId is required" }, { status: 400 });
  }

  const notes = setVoiceNote(voiceId, body.note ?? "");
  return NextResponse.json({ notes });
}
