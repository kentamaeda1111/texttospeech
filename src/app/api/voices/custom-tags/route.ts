import { NextRequest, NextResponse } from "next/server";
import {
  readVoiceCustomTags,
  setVoiceCustomTags,
} from "@/lib/voiceCustomTags";

export const dynamic = "force-dynamic";

export async function GET() {
  const tags = readVoiceCustomTags();
  return NextResponse.json({ tags });
}

export async function PUT(request: NextRequest) {
  const body = (await request.json()) as {
    voiceId?: string;
    tags?: unknown;
  };

  const voiceId = body.voiceId?.trim();
  if (!voiceId) {
    return NextResponse.json({ error: "voiceId is required" }, { status: 400 });
  }

  const tags = setVoiceCustomTags(voiceId, body.tags ?? []);
  return NextResponse.json({ tags });
}
