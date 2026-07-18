import { NextResponse } from "next/server";
import { readVoiceCollections } from "@/lib/voiceCollections";

export const dynamic = "force-dynamic";

export async function GET() {
  const collections = readVoiceCollections();
  return NextResponse.json({ collections });
}
