import { NextRequest, NextResponse } from "next/server";
import { buildAudioFileName, buildEpisodeZipName } from "@/lib/audio-file-name";
import {
  getOrGenerateLineAudio,
  type LineAudioRequest,
} from "@/lib/tts-line-audio";
import { createZipBuffer } from "@/lib/zip";

export const dynamic = "force-dynamic";

interface ZipLineInput extends LineAudioRequest {
  lineNumber: number;
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    episodeName?: string;
    zipFileName?: string;
    lines?: ZipLineInput[];
  };

  const episodeName = body.episodeName?.trim() || "episode";
  const lines = body.lines;
  const zipName =
    body.zipFileName?.trim() || buildEpisodeZipName(episodeName);

  if (!Array.isArray(lines) || lines.length === 0) {
    return NextResponse.json(
      { error: "lines array is required and must not be empty" },
      { status: 400 }
    );
  }

  const zipEntries: { name: string; data: Buffer }[] = [];

  for (const entry of lines) {
    const speaker = entry.speaker?.trim();
    const text = entry.text?.trim();
    const emotion = (entry.emotion?.trim() || "neutral").toLowerCase();
    const lineNumber = entry.lineNumber;

    if (!speaker || !text) {
      return NextResponse.json(
        { error: "Each line requires speaker and text" },
        { status: 400 }
      );
    }

    if (
      typeof lineNumber !== "number" ||
      !Number.isInteger(lineNumber) ||
      lineNumber < 1
    ) {
      return NextResponse.json(
        { error: "Each line requires a positive integer lineNumber" },
        { status: 400 }
      );
    }

    const result = await getOrGenerateLineAudio({ speaker, text, emotion });
    if (!result.ok) {
      return NextResponse.json(
        { error: `Line ${lineNumber} (${speaker}): ${result.error}` },
        { status: result.status }
      );
    }

    zipEntries.push({
      name: buildAudioFileName(lineNumber, speaker),
      data: result.audio,
    });
  }

  zipEntries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  try {
    const zipBuffer = await createZipBuffer(zipEntries);

    return new NextResponse(new Uint8Array(zipBuffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipName}"`,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create zip file";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
