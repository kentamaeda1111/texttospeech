import crypto from "crypto";
import fs from "fs";
import path from "path";

const VOICE_ID = "IP2syKL31S2JthzSSfZH";
const TEXT = "Hey, Bob! How's the studying going?";
const OUT_DIR = path.join(process.cwd(), "cache", "test-outputs");

function loadApiKey() {
  const envPath = path.join(process.cwd(), ".env.local");
  const raw = fs.readFileSync(envPath, "utf-8");
  for (const line of raw.split("\n")) {
    const match = line.match(/^ELEVENLABS_API_KEY=(.+)$/);
    if (match) return match[1].trim();
  }
  throw new Error("ELEVENLABS_API_KEY not found in .env.local");
}

function buildText(text, emotion) {
  const normalized = emotion.trim().toLowerCase();
  if (!normalized || normalized === "neutral") return text;
  return `[${normalized}] ${text}`;
}

async function synthesize(apiKey, { modelId, emotion, label }) {
  const payloadText = buildText(TEXT, emotion);
  const payload = { text: payloadText, model_id: modelId };
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`;

  console.log(`\n=== ${label} ===`);
  console.log("URL:", url);
  console.log("Payload:", JSON.stringify(payload));

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify(payload),
  });

  console.log("ElevenLabs status:", response.status, response.statusText);

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${label} failed (${response.status}): ${body}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const outPath = path.join(OUT_DIR, `${label}.mp3`);
  fs.writeFileSync(outPath, buffer);

  const hash = crypto.createHash("md5").update(buffer).digest("hex");
  console.log("Output:", outPath);
  console.log("Size (bytes):", buffer.length);
  console.log("MD5:", hash);

  return { label, outPath, size: buffer.length, hash, modelId, emotion, payloadText };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const apiKey = loadApiKey();

  const results = await Promise.all([
    synthesize(apiKey, {
      modelId: "eleven_multilingual_v2",
      emotion: "casual, calling out",
      label: "test1_multilingual_v2_casual_calling_out",
    }),
    synthesize(apiKey, {
      modelId: "eleven_v3",
      emotion: "casual",
      label: "test2_v3_casual_only",
    }),
  ]);

  console.log("\n=== Summary ===");
  for (const r of results) {
    console.log(
      `${r.label}: ${r.size} bytes, md5=${r.hash}, model=${r.modelId}, text="${r.payloadText}"`
    );
  }

  const uniqueHashes = new Set(results.map((r) => r.hash));
  console.log(
    "\nDistinct outputs:",
    uniqueHashes.size === results.length ? "YES (all hashes differ)" : "NO (some hashes match)"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
