import { NextRequest, NextResponse } from "next/server";
import { readTranscriptFile } from "@/lib/transcript";

export async function GET(
  _request: NextRequest,
  { params }: { params: { filename: string } }
) {
  try {
    const lines = readTranscriptFile(params.filename);
    return NextResponse.json({ filename: params.filename, lines });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to read transcript";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
