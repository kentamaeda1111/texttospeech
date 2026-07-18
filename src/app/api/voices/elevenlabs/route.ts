import { NextResponse } from "next/server";
import { fetchElevenLabsVoices } from "@/lib/elevenlabs";

export const dynamic = "force-dynamic";

export async function GET() {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY is not configured" },
      { status: 500 }
    );
  }

  try {
    const voices = await fetchElevenLabsVoices(apiKey);
    return NextResponse.json({ voices });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch ElevenLabs voices";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
