import { NextResponse } from "next/server";
import { getUnassignedSpeakers } from "@/lib/unassignedSpeakers";

export const dynamic = "force-dynamic";

export async function GET() {
  const speakers = getUnassignedSpeakers();
  return NextResponse.json({ speakers });
}
