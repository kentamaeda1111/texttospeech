import { NextResponse } from "next/server";
import { listTranscriptFiles } from "@/lib/transcript";

export async function GET() {
  const files = listTranscriptFiles();
  return NextResponse.json({ files });
}
