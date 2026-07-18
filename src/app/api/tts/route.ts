import { NextRequest, NextResponse } from "next/server";
import {
  getOrGenerateLineAudio,
  normalizeLineAudioRequest,
} from "@/lib/tts-line-audio";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    speaker?: string;
    text?: string;
    emotion?: string;
  };

  const line = normalizeLineAudioRequest(body);
  if (!line) {
    return NextResponse.json(
      { error: "speaker and text are required" },
      { status: 400 }
    );
  }

  const result = await getOrGenerateLineAudio(line);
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
