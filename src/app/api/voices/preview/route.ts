import { NextRequest, NextResponse } from "next/server";
import { isSpeakerTtsModel, type SpeakerTtsModel } from "@/lib/tts-models";
import { getOrGenerateVoicePreview } from "@/lib/voice-preview";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    voiceId?: string;
    model?: SpeakerTtsModel;
  };

  const voiceId = body.voiceId?.trim();
  const model: SpeakerTtsModel =
    body.model && isSpeakerTtsModel(body.model)
      ? body.model
      : "eleven_multilingual_v2";

  if (!voiceId) {
    return NextResponse.json({ error: "voiceId is required" }, { status: 400 });
  }

  const result = await getOrGenerateVoicePreview(voiceId, model);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status }
    );
  }

  return new NextResponse(new Uint8Array(result.audio), {
    headers: {
      "Content-Type": "audio/mpeg",
      "X-Cache": result.cacheHit ? "HIT" : "MISS",
    },
  });
}
