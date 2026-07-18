import crypto from "crypto";
import fs from "fs";
import path from "path";

const CACHE_DIR = path.join(process.cwd(), "cache");

/** In-memory cache for the current server process. */
const memoryCache = new Map<string, Buffer>();

function cacheKey(
  speaker: string,
  text: string,
  emotion: string,
  modelId: string,
  voiceId: string
): string {
  return crypto
    .createHash("sha256")
    .update(`${speaker}\0${emotion}\0${text}\0${modelId}\0${voiceId}`)
    .digest("hex");
}

function cacheFilePath(key: string): string {
  return path.join(CACHE_DIR, `${key}.mp3`);
}

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

export function getCachedAudio(
  speaker: string,
  text: string,
  emotion: string,
  modelId: string,
  voiceId: string
): Buffer | null {
  const key = cacheKey(speaker, text, emotion, modelId, voiceId);

  const inMemory = memoryCache.get(key);
  if (inMemory) {
    return inMemory;
  }

  const filePath = cacheFilePath(key);
  if (fs.existsSync(filePath)) {
    const data = fs.readFileSync(filePath);
    memoryCache.set(key, data);
    return data;
  }

  return null;
}

export function setCachedAudio(
  speaker: string,
  text: string,
  emotion: string,
  modelId: string,
  voiceId: string,
  audio: Buffer
): void {
  const key = cacheKey(speaker, text, emotion, modelId, voiceId);
  memoryCache.set(key, audio);

  ensureCacheDir();
  fs.writeFileSync(cacheFilePath(key), audio);
}
