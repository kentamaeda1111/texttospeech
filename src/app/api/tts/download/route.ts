import { NextRequest, NextResponse } from "next/server";
import { buildAudioFileName } from "@/lib/audio-file-name";
import {
  getOrGenerateLineAudio,
  normalizeLineAudioRequest,
} from "@/lib/tts-line-audio";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    speaker?: string;
    text?: string;
    emotion?: string;
    lineNumber?: number;
  };

  const line = normalizeLineAudioRequest(body);
  if (!line) {
    return NextResponse.json(
      { error: "speaker and text are required" },
      { status: 400 }
    );
  }

  const lineNumber = body.lineNumber;
  if (
    typeof lineNumber !== "number" ||
    !Number.isInteger(lineNumber) ||
    lineNumber < 1
  ) {
    return NextResponse.json(
      { error: "lineNumber must be a positive integer" },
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

  const filename = buildAudioFileName(lineNumber, line.speaker);

  return new NextResponse(new Uint8Array(result.audio), {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Cache": result.cacheHit ? "HIT" : "MISS",
    },
  });
}
