import fs from "fs";
import path from "path";

function loadApiKey() {
  const envPath = path.join(process.cwd(), ".env.local");
  const raw = fs.readFileSync(envPath, "utf-8");
  for (const line of raw.split("\n")) {
    const match = line.match(/^ELEVENLABS_API_KEY=(.+)$/);
    if (match) return match[1].trim();
  }
  throw new Error("ELEVENLABS_API_KEY not found");
}

function collectKeys(obj, prefix = "", out = new Set()) {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    if (obj.length > 0 && typeof obj[0] === "object" && obj[0] !== null) {
      collectKeys(obj[0], `${prefix}[]`, out);
    }
    out.add(`${prefix}[]`);
    return out;
  }
  if (typeof obj !== "object") {
    out.add(prefix || typeof obj);
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      collectKeys(v, p, out);
    } else {
      out.add(p);
    }
  }
  return out;
}

function pickByName(voices, names) {
  const found = [];
  for (const name of names) {
    const voice =
      voices.find((v) => v.name?.toLowerCase() === name.toLowerCase()) ??
      voices.find((v) => v.name?.toLowerCase().startsWith(name.toLowerCase()));
    if (voice) found.push({ query: name, voice });
    else found.push({ query: name, voice: null });
  }
  return found;
}

function diffFields(a, b) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  const diffs = [];
  for (const key of [...keys].sort()) {
    const av = a?.[key];
    const bv = b?.[key];
    const aStr = JSON.stringify(av);
    const bStr = JSON.stringify(bv);
    if (aStr !== bStr) {
      diffs.push({ field: key, a: av, b: bv });
    }
  }
  return diffs;
}

function summarizeVoice(v) {
  return {
    voice_id: v.voice_id,
    name: v.name,
    category: v.category,
    fine_tuning: v.fine_tuning,
    high_quality_base_model_ids: v.high_quality_base_model_ids,
    verified_languages: v.verified_languages,
    available_for_tiers: v.available_for_tiers,
    settings: v.settings,
    sharing: v.sharing
      ? {
          status: v.sharing.status,
          category: v.sharing.category,
          high_quality_base_model_ids: v.sharing.high_quality_base_model_ids,
        }
      : undefined,
    voice_verification: v.voice_verification,
    is_owner: v.is_owner,
    is_legacy: v.is_legacy,
    is_mixed: v.is_mixed,
    labels: v.labels,
  };
}

async function fetchJson(url, apiKey) {
  const res = await fetch(url, { headers: { "xi-api-key": apiKey } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${url} -> ${res.status}: ${text.slice(0, 500)}`);
  return JSON.parse(text);
}

async function main() {
  const apiKey = loadApiKey();
  const listData = await fetchJson("https://api.elevenlabs.io/v1/voices", apiKey);
  const voices = listData.voices ?? [];

  console.log("=== GET /v1/voices summary ===");
  console.log("Total voices:", voices.length);
  console.log("Top-level response keys:", Object.keys(listData).join(", "));

  const allKeys = new Set();
  for (const v of voices) collectKeys(v, "", allKeys);
  console.log("\nAll field paths seen across list voices (sample from first voice too):");
  console.log([...allKeys].sort().join("\n"));

  const modelRelated = [...allKeys]
    .filter((k) =>
      /model|language|tier|legacy|verified|fine_tuning|category|sharing/i.test(k)
    )
    .sort();
  console.log("\nModel/language-related field paths:");
  console.log(modelRelated.join("\n"));

  const hqCounts = {};
  for (const v of voices) {
    const ids = v.high_quality_base_model_ids ?? [];
    for (const id of ids) hqCounts[id] = (hqCounts[id] ?? 0) + 1;
  }
  console.log("\nhigh_quality_base_model_ids frequency across all voices:");
  console.log(JSON.stringify(hqCounts, null, 2));

  const ivan =
    voices.find((v) => v.voice_id === "IP2syKL31S2JthzSSfZH") ??
    voices.find((v) => /ivan rodriguez/i.test(v.name ?? ""));

  const compareTargets = pickByName(voices, ["George", "Sarah", "Bella"]);
  console.log("\n=== Compare targets (from list endpoint) ===");
  for (const { query, voice } of compareTargets) {
    console.log(
      query,
      voice ? `${voice.name} (${voice.voice_id})` : "NOT FOUND"
    );
  }

  const compareVoices = [
    { label: "Ivan Rodriguez", voice: ivan },
    ...compareTargets
      .filter((t) => t.voice)
      .map((t) => ({ label: t.query, voice: t.voice })),
  ].filter((x) => x.voice);

  console.log("\n=== Model-related fields per voice (list endpoint) ===");
  for (const { label, voice } of compareVoices) {
    console.log(`\n--- ${label}: ${voice.name} (${voice.voice_id}) ---`);
    console.log(
      JSON.stringify(
        {
          category: voice.category,
          high_quality_base_model_ids: voice.high_quality_base_model_ids,
          verified_languages: voice.verified_languages,
          fine_tuning: voice.fine_tuning,
          is_legacy: voice.is_legacy,
          is_mixed: voice.is_mixed,
          sharing_high_quality_base_model_ids:
            voice.sharing?.high_quality_base_model_ids,
        },
        null,
        2
      )
    );
  }

  if (ivan && compareVoices.length > 1) {
    console.log("\n=== Field diffs: Ivan vs each premade voice (list endpoint, full object) ===");
    for (const { label, voice } of compareVoices.slice(1)) {
      const diffs = diffFields(ivan, voice);
      console.log(`\n--- Ivan vs ${label} (${voice.name}) — ${diffs.length} differing top-level fields ---`);
      for (const d of diffs) {
        const modelHint = /model|language|fine_tuning|category|legacy|verified|tier|sharing/i.test(
          d.field
        );
        console.log(
          `${modelHint ? "[MODEL-RELATED] " : ""}${d.field}:`
        );
        console.log("  Ivan:", JSON.stringify(d.a)?.slice(0, 400));
        console.log("  Other:", JSON.stringify(d.b)?.slice(0, 400));
      }
    }
  }

  console.log("\n=== GET /v1/voices/{voice_id} detail for each compare voice ===");
  const detailSummaries = [];
  for (const { label, voice } of compareVoices) {
    const detail = await fetchJson(
      `https://api.elevenlabs.io/v1/voices/${voice.voice_id}`,
      apiKey
    );
    const detailKeys = [...collectKeys(detail, "", new Set())].sort();
    detailSummaries.push({ label, voice_id: voice.voice_id, detail, detailKeys });
    console.log(`\n--- ${label} detail keys (${detailKeys.length}) ---`);
    console.log(detailKeys.join("\n"));
    console.log("\nSummarized detail:");
    console.log(JSON.stringify(summarizeVoice(detail), null, 2));
  }

  const ivanDetail = detailSummaries.find((d) => d.voice_id === ivan?.voice_id);
  if (ivanDetail) {
    console.log("\n=== Detail endpoint: fields present on Ivan but not George (if George found) ===");
    const georgeDetail = detailSummaries.find((d) => /george/i.test(d.label));
    if (georgeDetail) {
      const ivanSet = new Set(ivanDetail.detailKeys);
      const georgeSet = new Set(georgeDetail.detailKeys);
      console.log("Only Ivan:", [...ivanSet].filter((k) => !georgeSet.has(k)));
      console.log("Only George:", [...georgeSet].filter((k) => !ivanSet.has(k)));
    }
  }

  const outPath = path.join(process.cwd(), "cache", "voice-api-investigation.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        listTopLevelKeys: Object.keys(listData),
        allListFieldPaths: [...allKeys].sort(),
        hqCounts,
        compareVoices: compareVoices.map(({ label, voice }) => ({
          label,
          list: voice,
          detail: detailSummaries.find((d) => d.voice_id === voice.voice_id)?.detail,
        })),
      },
      null,
      2
    )
  );
  console.log("\nFull raw compare data written to:", outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
