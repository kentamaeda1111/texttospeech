import { NextRequest, NextResponse } from "next/server";
import { isSpeakerTtsModel, type SpeakerTtsModel } from "@/lib/tts-models";
import { CURRENT_TTS_PROVIDER, type TtsProvider } from "@/lib/tts-providers";
import {
  deleteVoiceAssignment,
  getAllVoiceAssignments,
  updateSpeakerModel,
  upsertVoiceAssignment,
} from "@/lib/voiceConfig";

export async function GET() {
  const entries = getAllVoiceAssignments();
  return NextResponse.json({ entries });
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    speakerId?: string;
    voiceId?: string;
    provider?: TtsProvider;
    model?: SpeakerTtsModel | null;
  };

  const speakerId = body.speakerId?.trim();
  const voiceId = body.voiceId?.trim();
  const provider = body.provider ?? CURRENT_TTS_PROVIDER;

  if (!speakerId || !voiceId) {
    return NextResponse.json(
      { error: "speakerId and voiceId are required" },
      { status: 400 }
    );
  }

  if (body.model !== undefined && body.model !== null && !isSpeakerTtsModel(body.model)) {
    return NextResponse.json({ error: "Invalid model" }, { status: 400 });
  }

  const entry = upsertVoiceAssignment(
    speakerId,
    voiceId,
    provider,
    body.model
  );
  return NextResponse.json({ entry });
}

export async function PATCH(request: NextRequest) {
  const body = (await request.json()) as {
    speakerId?: string;
    model?: SpeakerTtsModel | null;
  };

  const speakerId = body.speakerId?.trim();
  if (!speakerId) {
    return NextResponse.json({ error: "speakerId is required" }, { status: 400 });
  }

  if (body.model !== undefined && body.model !== null && !isSpeakerTtsModel(body.model)) {
    return NextResponse.json({ error: "Invalid model" }, { status: 400 });
  }

  const entry = updateSpeakerModel(speakerId, body.model ?? null);
  if (!entry) {
    return NextResponse.json(
      { error: `No mapping found for speaker: ${speakerId}` },
      { status: 404 }
    );
  }

  return NextResponse.json({ entry });
}

export async function DELETE(request: NextRequest) {
  const speakerId = request.nextUrl.searchParams.get("speakerId")?.trim();

  if (!speakerId) {
    return NextResponse.json(
      { error: "speakerId query parameter is required" },
      { status: 400 }
    );
  }

  const deleted = deleteVoiceAssignment(speakerId);
  if (!deleted) {
    return NextResponse.json(
      { error: `No mapping found for speaker: ${speakerId}` },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
