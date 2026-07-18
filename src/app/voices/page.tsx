"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppHeader, PlayIcon, SpinnerIcon } from "@/components/ui";
import type { ElevenLabsVoice, ElevenLabsVoiceLabels } from "@/lib/elevenlabs";
import { CURRENT_TTS_PROVIDER } from "@/lib/tts-providers";
import {
  CUSTOM_TAG_OPTIONS,
  formatCustomTagLabel,
  MAX_CUSTOM_TAGS,
  type CustomTagId,
} from "@/lib/voiceCustomTags.shared";
import type { VoiceAssignment } from "@/lib/voiceConfig";
import {
  resolveSpeakerTtsModel,
  SPEAKER_MODEL_SELECT_OPTIONS,
  type SpeakerTtsModel,
} from "@/lib/tts-models";
import {
  formatCollectionLabel,
  UNCOLLECTED_COLLECTION_VALUE,
  type VoiceCollectionsMap,
} from "@/lib/voiceCollections.shared";

type FacetCategory = keyof Pick<
  ElevenLabsVoiceLabels,
  "gender" | "age" | "accent" | "use_case" | "descriptive"
>;

type VoiceFacetFilters = Record<FacetCategory, string[]>;

const EMPTY_FACET_FILTERS: VoiceFacetFilters = {
  gender: [],
  age: [],
  accent: [],
  use_case: [],
  descriptive: [],
};

const FACET_GROUPS: { label: string; category: FacetCategory }[] = [
  { label: "Gender", category: "gender" },
  { label: "Age", category: "age" },
  { label: "Accent", category: "accent" },
  { label: "Use Case", category: "use_case" },
  { label: "Style", category: "descriptive" },
];

interface FacetOption {
  value: string;
  count: number;
}

function formatVoiceLabel(value: string): string {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildFacetOptions(
  voices: ElevenLabsVoice[],
  category: FacetCategory
): FacetOption[] {
  const counts = new Map<string, number>();
  for (const voice of voices) {
    const value = voice.labels?.[category];
    if (value) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort(([a], [b]) =>
      formatVoiceLabel(a).localeCompare(formatVoiceLabel(b))
    )
    .map(([value, count]) => ({ value, count }));
}

function buildCustomFacetOptions(
  voices: ElevenLabsVoice[],
  customTags: Record<string, CustomTagId[]>
): FacetOption[] {
  const counts = new Map<string, number>(
    CUSTOM_TAG_OPTIONS.map((option) => [option.id, 0])
  );

  for (const voice of voices) {
    const tags = customTags[voice.voice_id] ?? [];
    for (const tag of tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return CUSTOM_TAG_OPTIONS.map((option) => ({
    value: option.id,
    count: counts.get(option.id) ?? 0,
  }));
}

function buildCollectionFacetOptions(
  voices: ElevenLabsVoice[],
  collections: VoiceCollectionsMap
): FacetOption[] {
  const options = Object.keys(collections).map((collectionId) => ({
    value: collectionId,
    count: voices.filter((voice) =>
      voice.collection_ids?.includes(collectionId)
    ).length,
  }));

  options.push({
    value: UNCOLLECTED_COLLECTION_VALUE,
    count: voices.filter((voice) => !voice.collection_ids?.length).length,
  });

  return options;
}

function voiceMatchesCollectionFacetFilter(
  voice: ElevenLabsVoice,
  selected: string[]
): boolean {
  if (selected.length === 0) {
    return true;
  }

  const collectionIds = voice.collection_ids ?? [];

  return selected.some((value) => {
    if (value === UNCOLLECTED_COLLECTION_VALUE) {
      return collectionIds.length === 0;
    }
    return collectionIds.includes(value);
  });
}

function voiceMatchesCustomFacetFilter(
  voiceId: string,
  selected: string[],
  customTags: Record<string, CustomTagId[]>
): boolean {
  if (selected.length === 0) {
    return true;
  }

  const tags = customTags[voiceId] ?? [];
  if (tags.length === 0) {
    return false;
  }

  return selected.some((tag) => tags.includes(tag as CustomTagId));
}

function voiceMatchesFacetFilters(
  voice: ElevenLabsVoice,
  filters: VoiceFacetFilters,
  customFilters: string[],
  customTags: Record<string, CustomTagId[]>,
  collectionFilters: string[]
): boolean {
  for (const category of Object.keys(filters) as FacetCategory[]) {
    const selected = filters[category];
    if (selected.length === 0) {
      continue;
    }
    const value = voice.labels?.[category];
    if (!value || !selected.includes(value)) {
      return false;
    }
  }

  if (!voiceMatchesCollectionFacetFilter(voice, collectionFilters)) {
    return false;
  }

  return voiceMatchesCustomFacetFilter(
    voice.voice_id,
    customFilters,
    customTags
  );
}

function FacetFilterGroup({
  label,
  category,
  options,
  selected,
  onToggle,
  formatLabel = formatVoiceLabel,
}: {
  label: string;
  category?: FacetCategory | "collection";
  options: FacetOption[];
  selected: string[];
  onToggle: (category: FacetCategory | "custom" | "collection", value: string) => void;
  formatLabel?: (value: string) => string;
}) {
  const filterKey = category ?? "custom";

  return (
    <fieldset className="min-w-0 flex-1">
      <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </legend>
      <div
        className={`flex flex-col gap-1 ${options.length > 6 ? "max-h-36 overflow-y-auto pr-1" : ""}`}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700"
          >
            <input
              type="checkbox"
              checked={selected.includes(option.value)}
              onChange={() => onToggle(filterKey, option.value)}
              className="h-3 w-3 shrink-0 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
            />
            <span>{formatLabel(option.value)}</span>
            <span className="text-slate-400">({option.count})</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function VoiceMetaBadge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-500">
      {children}
    </span>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function VoiceNoteField({
  voiceId,
  initialNote,
  onSaved,
}: {
  voiceId: string;
  initialNote: string;
  onSaved: (voiceId: string, note: string) => void;
}) {
  const [note, setNote] = useState(initialNote);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle"
  );
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedFadeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setNote(initialNote);
  }, [initialNote, voiceId]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
    };
  }, []);

  const saveNote = useCallback(
    async (value: string) => {
      setStatus("saving");
      try {
        const res = await fetch("/api/voices/notes", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voiceId, note: value }),
        });

        if (!res.ok) {
          throw new Error("Failed to save note");
        }

        onSaved(voiceId, value.trim());
        setStatus("saved");
        if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
        savedFadeRef.current = setTimeout(() => setStatus("idle"), 1500);
      } catch {
        setStatus("error");
      }
    },
    [voiceId, onSaved]
  );

  function handleChange(value: string) {
    setNote(value);
    setStatus("idle");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => saveNote(value), 600);
  }

  function handleBlur() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (note.trim() !== initialNote.trim()) {
      saveNote(note);
    }
  }

  return (
    <div className="relative">
      <textarea
        value={note}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
        rows={2}
        placeholder="e.g. old wise king, good for villains…"
        className="w-full resize-y rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
      />
      <span className="absolute -bottom-4 right-0 text-[10px] text-slate-400">
        {status === "saving" && "Saving…"}
        {status === "saved" && "Saved"}
        {status === "error" && "Save failed"}
      </span>
    </div>
  );
}

function VoiceCustomTagFields({
  voiceId,
  initialTags,
  onSaved,
}: {
  voiceId: string;
  initialTags: CustomTagId[];
  onSaved: (voiceId: string, tags: CustomTagId[]) => void;
}) {
  const [slots, setSlots] = useState<string[]>(() =>
    Array.from(
      { length: MAX_CUSTOM_TAGS },
      (_, index) => initialTags[index] ?? ""
    )
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle"
  );
  const savedFadeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSlots(
      Array.from(
        { length: MAX_CUSTOM_TAGS },
        (_, index) => initialTags[index] ?? ""
      )
    );
  }, [initialTags, voiceId]);

  useEffect(() => {
    return () => {
      if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
    };
  }, []);

  const saveTags = useCallback(
    async (nextSlots: string[]) => {
      const tags = nextSlots.filter(Boolean) as CustomTagId[];
      setStatus("saving");

      try {
        const res = await fetch("/api/voices/custom-tags", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voiceId, tags }),
        });

        if (!res.ok) {
          throw new Error("Failed to save custom tags");
        }

        onSaved(voiceId, tags);
        setStatus("saved");
        if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
        savedFadeRef.current = setTimeout(() => setStatus("idle"), 1500);
      } catch {
        setStatus("error");
      }
    },
    [voiceId, onSaved]
  );

  function handleSlotChange(index: number, value: string) {
    const nextSlots = [...slots];
    nextSlots[index] = value;

    if (value) {
      for (let i = 0; i < nextSlots.length; i++) {
        if (i !== index && nextSlots[i] === value) {
          nextSlots[i] = "";
        }
      }
    }

    setSlots(nextSlots);
    saveTags(nextSlots);
  }

  return (
    <div className="relative mt-2">
      <div className="flex flex-wrap items-center gap-2">
        {Array.from({ length: MAX_CUSTOM_TAGS }, (_, index) => {
          const otherSelected = new Set(
            slots.filter((tag, slotIndex) => slotIndex !== index && tag)
          );

          return (
            <label
              key={index}
              className="flex min-w-[7rem] flex-1 flex-col gap-0.5 text-[10px] text-slate-500"
            >
              <span>Custom tag {index + 1}</span>
              <select
                value={slots[index]}
                onChange={(event) =>
                  handleSlotChange(index, event.target.value)
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              >
                <option value="">None</option>
                {CUSTOM_TAG_OPTIONS.filter(
                  (option) => !otherSelected.has(option.id)
                ).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      <span className="absolute -bottom-4 right-0 text-[10px] text-slate-400">
        {status === "saving" && "Saving…"}
        {status === "saved" && "Saved"}
        {status === "error" && "Save failed"}
      </span>
    </div>
  );
}

export default function VoicesPage() {
  const [entries, setEntries] = useState<VoiceAssignment[]>([]);
  const [elevenLabsVoices, setElevenLabsVoices] = useState<ElevenLabsVoice[]>(
    []
  );
  const [voiceNotes, setVoiceNotes] = useState<Record<string, string>>({});
  const [voiceCustomTags, setVoiceCustomTags] = useState<
    Record<string, CustomTagId[]>
  >({});
  const [speakerId, setSpeakerId] = useState("");
  const [voiceId, setVoiceId] = useState("");
  const [facetFilters, setFacetFilters] =
    useState<VoiceFacetFilters>(EMPTY_FACET_FILTERS);
  const [customFacetFilters, setCustomFacetFilters] = useState<string[]>([]);
  const [collectionFacetFilters, setCollectionFacetFilters] = useState<
    string[]
  >([]);
  const [voiceCollections, setVoiceCollections] = useState<VoiceCollectionsMap>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewState, setPreviewState] = useState<{
    voiceId: string;
    mode: "sample" | "v2" | "speaker";
    status: "loading" | "playing";
    speakerId?: string;
    modelId?: SpeakerTtsModel;
  } | null>(null);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [unassignedSpeakers, setUnassignedSpeakers] = useState<string[]>([]);
  const [transcriptFiles, setTranscriptFiles] = useState<string[]>([]);
  const [clearEpisodeFilename, setClearEpisodeFilename] = useState("");
  const [clearingByEpisode, setClearingByEpisode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewSourceRef = useRef<"form" | "browser" | "speaker" | null>(null);
  const livePreviewBlobCacheRef = useRef<Map<string, string>>(new Map());

  const stopPreview = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.onended = null;
      previewAudioRef.current.onerror = null;
      previewAudioRef.current = null;
    }
    previewSourceRef.current = null;
    setPreviewState(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPreview();
      for (const url of livePreviewBlobCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      livePreviewBlobCacheRef.current.clear();
    };
  }, [stopPreview]);

  const handleNoteSaved = useCallback((id: string, note: string) => {
    setVoiceNotes((prev) => {
      const next = { ...prev };
      if (note) {
        next[id] = note;
      } else {
        delete next[id];
      }
      return next;
    });
  }, []);

  const handleCustomTagsSaved = useCallback(
    (id: string, tags: CustomTagId[]) => {
      setVoiceCustomTags((prev) => {
        const next = { ...prev };
        if (tags.length > 0) {
          next[id] = tags;
        } else {
          delete next[id];
        }
        return next;
      });
    },
    []
  );

  async function loadData(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const [configRes, voicesRes, notesRes, customTagsRes, collectionsRes, unassignedRes, transcriptsRes] =
        await Promise.all([
        fetch("/api/voices/config"),
        fetch("/api/voices/elevenlabs", { cache: "no-store" }),
        fetch("/api/voices/notes"),
        fetch("/api/voices/custom-tags"),
        fetch("/api/voices/collections"),
        fetch("/api/voices/unassigned", { cache: "no-store" }),
        fetch("/api/transcripts"),
      ]);

      if (!configRes.ok) {
        throw new Error("Failed to load voice assignments");
      }

      const configData = (await configRes.json()) as {
        entries: VoiceAssignment[];
      };
      setEntries(configData.entries);

      if (unassignedRes.ok) {
        const unassignedData = (await unassignedRes.json()) as {
          speakers: string[];
        };
        setUnassignedSpeakers(unassignedData.speakers ?? []);
      }

      if (transcriptsRes.ok) {
        const transcriptsData = (await transcriptsRes.json()) as {
          files: string[];
        };
        const files = transcriptsData.files ?? [];
        setTranscriptFiles(files);
        setClearEpisodeFilename((current) =>
          current && files.includes(current) ? current : (files[0] ?? "")
        );
      }

      if (notesRes.ok) {
        const notesData = (await notesRes.json()) as {
          notes: Record<string, string>;
        };
        setVoiceNotes(notesData.notes ?? {});
      }

      if (customTagsRes.ok) {
        const customTagsData = (await customTagsRes.json()) as {
          tags: Record<string, CustomTagId[]>;
        };
        setVoiceCustomTags(customTagsData.tags ?? {});
      }

      if (collectionsRes.ok) {
        const collectionsData = (await collectionsRes.json()) as {
          collections: VoiceCollectionsMap;
        };
        setVoiceCollections(collectionsData.collections ?? {});
      }

      if (voicesRes.ok) {
        const voicesData = (await voicesRes.json()) as {
          voices: ElevenLabsVoice[];
        };
        setElevenLabsVoices(voicesData.voices);
        if (!voiceId && voicesData.voices.length > 0) {
          setVoiceId(voicesData.voices[0].voice_id);
        }
      } else {
        const voicesError = (await voicesRes.json()) as { error?: string };
        setError(
          voicesError.error ??
            "Could not load ElevenLabs voices. Check ELEVENLABS_API_KEY."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const trimmedSpeakerId = speakerId.trim();

    try {
      const res = await fetch("/api/voices/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speakerId: trimmedSpeakerId,
          voiceId,
          provider: CURRENT_TTS_PROVIDER,
        }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to save voice assignment");
      }

      setEntries((prev) => {
        const without = prev.filter((e) => e.speakerId !== trimmedSpeakerId);
        return [
          ...without,
          {
            speakerId: trimmedSpeakerId,
            voiceId,
            provider: CURRENT_TTS_PROVIDER,
          },
        ];
      });
      setUnassignedSpeakers((prev) =>
        prev.filter((id) => id !== trimmedSpeakerId)
      );
      setSpeakerId("");
      await loadData({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setSaving(false);
    }
  }

  async function handleModelChange(
    entrySpeakerId: string,
    value: string
  ): Promise<void> {
    setError(null);
    const model: SpeakerTtsModel | null =
      value === "" ? null : (value as SpeakerTtsModel);

    try {
      const res = await fetch("/api/voices/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ speakerId: entrySpeakerId, model }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to update model");
      }

      const data = (await res.json()) as { entry: VoiceAssignment };
      setEntries((prev) =>
        prev.map((entry) =>
          entry.speakerId === entrySpeakerId ? data.entry : entry
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  }

  async function handleClearByEpisode() {
    if (!clearEpisodeFilename) return;

    setError(null);

    try {
      const previewRes = await fetch(
        `/api/voices/clear-by-episode?filename=${encodeURIComponent(clearEpisodeFilename)}`
      );

      if (!previewRes.ok) {
        const data = (await previewRes.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to preview clear operation");
      }

      const preview = (await previewRes.json()) as {
        toRemove: string[];
        episodeSpeakers: string[];
      };

      if (preview.toRemove.length === 0) {
        window.alert(
          `No voice assignments to remove for "${clearEpisodeFilename}".`
        );
        return;
      }

      const speakerList = preview.toRemove.join(", ");
      const confirmed = window.confirm(
        `This will remove voice assignments for: ${speakerList}\n\nContinue?`
      );

      if (!confirmed) return;

      setClearingByEpisode(true);

      const clearRes = await fetch("/api/voices/clear-by-episode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: clearEpisodeFilename }),
      });

      if (!clearRes.ok) {
        const data = (await clearRes.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to clear assignments");
      }

      const result = (await clearRes.json()) as {
        removed: string[];
        entries: VoiceAssignment[];
      };

      setEntries(result.entries);
      await loadData({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setClearingByEpisode(false);
    }
  }

  async function handleDelete(entrySpeakerId: string) {
    setError(null);

    try {
      const res = await fetch(
        `/api/voices/config?speakerId=${encodeURIComponent(entrySpeakerId)}`,
        { method: "DELETE" }
      );

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to delete voice assignment");
      }

      setEntries((prev) =>
        prev.filter((entry) => entry.speakerId !== entrySpeakerId)
      );
      await loadData({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  }

  function selectUnassignedSpeaker(id: string) {
    setSpeakerId(id);
    document.getElementById("assign-speaker-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    document.getElementById("speaker-id-input")?.focus();
  }

  function voiceLabel(voiceIdValue: string): string {
    const match = elevenLabsVoices.find((v) => v.voice_id === voiceIdValue);
    return match ? `${match.name} (${voiceIdValue})` : voiceIdValue;
  }

  async function playPreviewAudio(
    voiceIdValue: string,
    mode: "sample" | "v2" | "speaker",
    url: string,
    source: "form" | "browser" | "speaker",
    meta?: { speakerId?: string; modelId?: SpeakerTtsModel }
  ) {
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    previewSourceRef.current = source;
    setPreviewState({
      voiceId: voiceIdValue,
      mode,
      status: "playing",
      speakerId: meta?.speakerId,
      modelId: meta?.modelId,
    });

    audio.onended = () => {
      previewSourceRef.current = null;
      setPreviewState(null);
      previewAudioRef.current = null;
    };

    audio.onerror = () => {
      previewSourceRef.current = null;
      setPreviewState(null);
      previewAudioRef.current = null;
      setError("Failed to play voice preview.");
    };

    await audio.play();
  }

  async function fetchLivePreviewUrl(
    voiceIdValue: string,
    modelId: SpeakerTtsModel
  ): Promise<string> {
    const cacheKey = `${voiceIdValue}\0${modelId}`;
    const cached = livePreviewBlobCacheRef.current.get(cacheKey);
    if (cached) {
      return cached;
    }

    const res = await fetch("/api/voices/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voiceId: voiceIdValue, model: modelId }),
    });

    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error ?? "Preview failed");
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    livePreviewBlobCacheRef.current.set(cacheKey, url);
    return url;
  }

  async function handleSamplePreview(targetVoiceId?: string) {
    const id = targetVoiceId ?? voiceId;
    const voice = elevenLabsVoices.find((v) => v.voice_id === id);
    if (!voice?.preview_url) {
      setError("No sample preview available for this voice.");
      return;
    }

    setError(null);
    stopPreview();
    const source = targetVoiceId ? "browser" : "form";

    try {
      await playPreviewAudio(voice.voice_id, "sample", voice.preview_url, source);
    } catch (err) {
      previewSourceRef.current = null;
      setPreviewState(null);
      previewAudioRef.current = null;
      setError(err instanceof Error ? err.message : "Failed to play preview");
    }
  }

  async function handleV2Preview(targetVoiceId: string) {
    setError(null);
    stopPreview();
    setPreviewState({
      voiceId: targetVoiceId,
      mode: "v2",
      status: "loading",
    });

    try {
      const url = await fetchLivePreviewUrl(
        targetVoiceId,
        "eleven_multilingual_v2"
      );
      await playPreviewAudio(targetVoiceId, "v2", url, "browser");
    } catch (err) {
      previewSourceRef.current = null;
      setPreviewState(null);
      previewAudioRef.current = null;
      setError(err instanceof Error ? err.message : "Failed to play V2 preview");
    }
  }

  async function handleSpeakerPreview(entry: VoiceAssignment) {
    const modelId = resolveSpeakerTtsModel(entry);
    setError(null);
    stopPreview();
    setPreviewState({
      voiceId: entry.voiceId,
      mode: "speaker",
      status: "loading",
      speakerId: entry.speakerId,
      modelId,
    });

    try {
      const url = await fetchLivePreviewUrl(entry.voiceId, modelId);
      await playPreviewAudio(entry.voiceId, "speaker", url, "speaker", {
        speakerId: entry.speakerId,
        modelId,
      });
    } catch (err) {
      previewSourceRef.current = null;
      setPreviewState(null);
      previewAudioRef.current = null;
      setError(
        err instanceof Error ? err.message : "Failed to play speaker preview"
      );
    }
  }

  function toggleBrowser() {
    setBrowserOpen((open) => {
      if (open && previewSourceRef.current === "browser") {
        stopPreview();
      }
      return !open;
    });
  }

  function selectVoiceForAssignment(id: string) {
    stopPreview();
    setVoiceId(id);
    document.getElementById("assign-speaker-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  const speakersByVoiceId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const entry of entries) {
      const existing = map.get(entry.voiceId) ?? [];
      existing.push(entry.speakerId);
      map.set(entry.voiceId, existing);
    }
    for (const [voiceIdKey, speakers] of map) {
      map.set(voiceIdKey, [...speakers].sort());
    }
    return map;
  }, [entries]);

  function toggleFacetFilter(
    category: FacetCategory | "custom" | "collection",
    value: string
  ) {
    if (category === "custom") {
      setCustomFacetFilters((prev) =>
        prev.includes(value)
          ? prev.filter((item) => item !== value)
          : [...prev, value]
      );
      return;
    }

    if (category === "collection") {
      setCollectionFacetFilters((prev) =>
        prev.includes(value)
          ? prev.filter((item) => item !== value)
          : [...prev, value]
      );
      return;
    }

    setFacetFilters((prev) => {
      const current = prev[category];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...prev, [category]: next };
    });
  }

  function clearFacetFilters() {
    setFacetFilters(EMPTY_FACET_FILTERS);
    setCustomFacetFilters([]);
    setCollectionFacetFilters([]);
  }

  const facetOptions = useMemo(
    () => ({
      gender: buildFacetOptions(elevenLabsVoices, "gender"),
      age: buildFacetOptions(elevenLabsVoices, "age"),
      accent: buildFacetOptions(elevenLabsVoices, "accent"),
      use_case: buildFacetOptions(elevenLabsVoices, "use_case"),
      descriptive: buildFacetOptions(elevenLabsVoices, "descriptive"),
    }),
    [elevenLabsVoices]
  );

  const customFacetOptions = useMemo(
    () => buildCustomFacetOptions(elevenLabsVoices, voiceCustomTags),
    [elevenLabsVoices, voiceCustomTags]
  );

  const collectionFacetOptions = useMemo(
    () => buildCollectionFacetOptions(elevenLabsVoices, voiceCollections),
    [elevenLabsVoices, voiceCollections]
  );

  const hasActiveFacetFilters = useMemo(
    () =>
      FACET_GROUPS.some((group) => facetFilters[group.category].length > 0) ||
      customFacetFilters.length > 0 ||
      collectionFacetFilters.length > 0,
    [facetFilters, customFacetFilters, collectionFacetFilters]
  );

  const filteredBrowserVoices = useMemo(
    () =>
      elevenLabsVoices.filter((voice) =>
        voiceMatchesFacetFilters(
          voice,
          facetFilters,
          customFacetFilters,
          voiceCustomTags,
          collectionFacetFilters
        )
      ),
    [
      elevenLabsVoices,
      facetFilters,
      customFacetFilters,
      voiceCustomTags,
      collectionFacetFilters,
    ]
  );

  const selectedVoice = elevenLabsVoices.find((v) => v.voice_id === voiceId);
  const canPreview = Boolean(selectedVoice?.preview_url);
  const isFormSampleActive =
    previewState?.voiceId === voiceId && previewState.mode === "sample";

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-8">
      <AppHeader
        title="Voice Management"
        subtitle={`Assign ElevenLabs voices to speaker IDs. Provider: ${CURRENT_TTS_PROVIDER}`}
      />

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-500">
          Unassigned Speakers
        </h2>
        {loading ? (
          <p className="text-sm text-slate-500">Scanning transcripts…</p>
        ) : unassignedSpeakers.length === 0 ? (
          <p className="text-sm text-slate-600">All speakers assigned ✅</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-600">
              Found in transcripts but not yet in voices.json — click to fill
              the form below.
            </p>
            <ul className="flex flex-wrap gap-2">
              {unassignedSpeakers.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => selectUnassignedSpeaker(id)}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs uppercase transition-colors ${
                      speakerId === id
                        ? "border-amber-500 bg-amber-50 text-amber-900"
                        : "border-amber-200 bg-amber-50/50 text-amber-800 hover:border-amber-400 hover:bg-amber-50"
                    }`}
                  >
                    {id}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section
        id="assign-speaker-form"
        className="mb-8 rounded-lg border border-slate-200 bg-white p-4"
      >
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-slate-500">
          Add / Update Speaker
        </h2>
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">speaker_id</span>
            <input
              id="speaker-id-input"
              type="text"
              value={speakerId}
              onChange={(event) => setSpeakerId(event.target.value)}
              placeholder="e.g. henry_iv"
              required
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
            />
          </label>
          <div className="flex flex-[2] flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">ElevenLabs voice</span>
            <div className="flex gap-2">
              <select
                value={voiceId}
                onChange={(event) => {
                  stopPreview();
                  setVoiceId(event.target.value);
                }}
                required
                disabled={elevenLabsVoices.length === 0}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 disabled:bg-slate-100"
              >
                {elevenLabsVoices.length === 0 ? (
                  <option value="">No voices loaded</option>
                ) : (
                  elevenLabsVoices.map((voice) => {
                    const note = voiceNotes[voice.voice_id];
                    const label = note
                      ? `${voice.name} — ${note.slice(0, 40)}${note.length > 40 ? "…" : ""}`
                      : voice.name;
                    return (
                      <option key={voice.voice_id} value={voice.voice_id}>
                        {label}
                      </option>
                    );
                  })
                )}
              </select>
              <button
                type="button"
                onClick={() => handleSamplePreview()}
                disabled={
                  !canPreview || isFormSampleActive || elevenLabsVoices.length === 0
                }
                title={
                  canPreview
                    ? "Play ElevenLabs static sample (hosted preview)"
                    : "No sample preview available for this voice"
                }
                aria-label="Play sample preview for selected voice"
                className="flex h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isFormSampleActive ? (
                  <SpinnerIcon className="h-3.5 w-3.5" />
                ) : (
                  <PlayIcon className="h-3.5 w-3.5 translate-x-0.5" />
                )}
                Sample
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving || elevenLabsVoices.length === 0}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {saving ? "Saving…" : "Add / Update"}
          </button>
        </form>
      </section>

      <section className="mb-8 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <button
          type="button"
          onClick={toggleBrowser}
          aria-expanded={browserOpen}
          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50"
        >
          <div>
            <h2 className="text-sm font-medium uppercase tracking-wide text-slate-500">
              Voice Browser & Notes
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {browserOpen
                ? "Preview each voice (static sample or live v2 TTS) and jot personal notes."
                : loading
                  ? "Loading voices…"
                  : `${elevenLabsVoices.length} voice${elevenLabsVoices.length === 1 ? "" : "s"} — expand to browse, preview, and add notes`}
            </p>
          </div>
          <ChevronIcon open={browserOpen} />
        </button>

        {browserOpen && (
          <div className="border-t border-slate-200 px-4 pb-4 pt-3">
            <p className="mb-3 text-sm text-slate-600">
              Notes auto-save locally and are never sent to ElevenLabs.
            </p>

            {loading ? (
              <p className="text-sm text-slate-500">Loading voices…</p>
            ) : elevenLabsVoices.length === 0 ? (
              <p className="text-sm text-slate-500">No voices loaded.</p>
            ) : (
              <>
                <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600">
                      Filter voices
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">
                        {filteredBrowserVoices.length} of{" "}
                        {elevenLabsVoices.length} voices
                      </span>
                      {hasActiveFacetFilters && (
                        <button
                          type="button"
                          onClick={clearFacetFilters}
                          className="text-xs text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-4 lg:gap-y-3">
                    {FACET_GROUPS.map((group) => (
                      <FacetFilterGroup
                        key={group.category}
                        label={group.label}
                        category={group.category}
                        options={facetOptions[group.category]}
                        selected={facetFilters[group.category]}
                        onToggle={toggleFacetFilter}
                      />
                    ))}
                    <FacetFilterGroup
                      label="Collection"
                      category="collection"
                      options={collectionFacetOptions}
                      selected={collectionFacetFilters}
                      onToggle={toggleFacetFilter}
                      formatLabel={(value) =>
                        formatCollectionLabel(value, voiceCollections)
                      }
                    />
                    <FacetFilterGroup
                      label="Custom"
                      options={customFacetOptions}
                      selected={customFacetFilters}
                      onToggle={toggleFacetFilter}
                      formatLabel={formatCustomTagLabel}
                    />
                  </div>
                </div>

                {filteredBrowserVoices.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No voices match this filter.
                  </p>
                ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="w-28 px-3 py-3 font-medium">Preview</th>
                      <th className="px-4 py-3 font-medium">Voice</th>
                      <th className="px-4 py-3 font-medium">Note & custom tags</th>
                      <th className="w-24 px-4 py-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredBrowserVoices.map((voice) => {
                      const isSamplePlaying =
                        previewState?.voiceId === voice.voice_id &&
                        previewState.mode === "sample" &&
                        previewState.status === "playing";
                      const isV2Loading =
                        previewState?.voiceId === voice.voice_id &&
                        previewState.mode === "v2" &&
                        previewState.status === "loading";
                      const isV2Playing =
                        previewState?.voiceId === voice.voice_id &&
                        previewState.mode === "v2" &&
                        previewState.status === "playing";
                      const isSelected = voiceId === voice.voice_id;
                      const assignedSpeakers =
                        speakersByVoiceId.get(voice.voice_id) ?? [];

                      return (
                        <tr
                          key={voice.voice_id}
                          className={isSelected ? "bg-slate-50" : undefined}
                        >
                          <td className="px-3 py-3 align-top">
                            <div className="flex flex-col gap-1">
                              <button
                                type="button"
                                onClick={() => handleSamplePreview(voice.voice_id)}
                                disabled={!voice.preview_url || isSamplePlaying}
                                title="ElevenLabs static sample (hosted preview)"
                                aria-label={`Sample preview for ${voice.name}`}
                                className="flex h-7 items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 text-[10px] font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isSamplePlaying ? (
                                  <SpinnerIcon className="h-3 w-3" />
                                ) : (
                                  <PlayIcon className="h-2.5 w-2.5 translate-x-0.5" />
                                )}
                                Sample
                              </button>
                              <button
                                type="button"
                                onClick={() => handleV2Preview(voice.voice_id)}
                                disabled={isV2Loading || isV2Playing}
                                title="Live TTS preview using eleven_multilingual_v2"
                                aria-label={`V2 preview for ${voice.name}`}
                                className="flex h-7 items-center justify-center gap-1 rounded border border-violet-300 bg-violet-50 px-2 text-[10px] font-medium text-violet-800 transition-colors hover:border-violet-400 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isV2Loading || isV2Playing ? (
                                  <SpinnerIcon className="h-3 w-3" />
                                ) : null}
                                v2
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-slate-800">
                                {voice.name}
                              </span>
                              {voice.labels?.gender && (
                                <VoiceMetaBadge>
                                  {formatVoiceLabel(voice.labels.gender)}
                                </VoiceMetaBadge>
                              )}
                              {voice.labels?.accent && (
                                <VoiceMetaBadge>
                                  {formatVoiceLabel(voice.labels.accent)}
                                </VoiceMetaBadge>
                              )}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                              {voice.voice_id}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top pb-10">
                            <VoiceNoteField
                              voiceId={voice.voice_id}
                              initialNote={voiceNotes[voice.voice_id] ?? ""}
                              onSaved={handleNoteSaved}
                            />
                            <VoiceCustomTagFields
                              voiceId={voice.voice_id}
                              initialTags={voiceCustomTags[voice.voice_id] ?? []}
                              onSaved={handleCustomTagsSaved}
                            />
                            {(voiceCustomTags[voice.voice_id] ?? []).length >
                              0 && (
                              <div className="mt-3 flex flex-wrap gap-1">
                                {(voiceCustomTags[voice.voice_id] ?? []).map(
                                  (tag) => (
                                    <VoiceMetaBadge key={tag}>
                                      {formatCustomTagLabel(tag)}
                                    </VoiceMetaBadge>
                                  )
                                )}
                              </div>
                            )}
                            {assignedSpeakers.length > 0 ? (
                              <div className="mt-2 flex flex-wrap items-center gap-1">
                                <span className="text-[10px] text-slate-400">
                                  Assigned to:
                                </span>
                                {assignedSpeakers.map((id) => (
                                  <span
                                    key={id}
                                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600"
                                  >
                                    {id}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-2 text-[10px] text-slate-300">
                                Not yet assigned
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <button
                              type="button"
                              onClick={() =>
                                selectVoiceForAssignment(voice.voice_id)
                              }
                              className={`rounded border px-2 py-1 text-xs font-medium transition-colors ${
                                isSelected
                                  ? "border-slate-900 bg-slate-900 text-white"
                                  : "border-slate-200 text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                              }`}
                            >
                              {isSelected ? "Selected" : "Use"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <section className="mb-8 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-500">
          Clear Assignments by Episode
        </h2>
        <p className="mb-3 text-sm text-slate-600">
          Remove voice assignments for all speakers that appear in a selected
          transcript file. Audio cache is preserved.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">Episode</span>
            <select
              value={clearEpisodeFilename}
              onChange={(event) => setClearEpisodeFilename(event.target.value)}
              disabled={loading || clearingByEpisode || transcriptFiles.length === 0}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500 disabled:bg-slate-100"
            >
              {transcriptFiles.length === 0 ? (
                <option value="">No transcript files found</option>
              ) : (
                transcriptFiles.map((file) => (
                  <option key={file} value={file}>
                    {file}
                  </option>
                ))
              )}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void handleClearByEpisode()}
            disabled={
              loading ||
              clearingByEpisode ||
              !clearEpisodeFilename ||
              transcriptFiles.length === 0
            }
            className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {clearingByEpisode ? "Clearing…" : "Clear"}
          </button>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-500">
          Configured Speakers
        </h2>

        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-slate-500">
            No speakers configured yet. Add one above.
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Speaker</th>
                  <th className="px-4 py-3 font-medium">Voice</th>
                  <th className="px-4 py-3 font-medium">Model</th>
                  <th className="px-4 py-3 font-medium">Provider</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const selectedModel = entry.model ?? "";
                  const resolvedModel = resolveSpeakerTtsModel(entry);
                  const showEmotionWarning =
                    selectedModel === "eleven_multilingual_v2";
                  const isSpeakerPreviewActive =
                    previewState?.mode === "speaker" &&
                    previewState.speakerId === entry.speakerId;
                  const isSpeakerPreviewLoading =
                    isSpeakerPreviewActive &&
                    previewState.status === "loading";
                  const isSpeakerPreviewPlaying =
                    isSpeakerPreviewActive &&
                    previewState.status === "playing";

                  return (
                  <tr key={entry.speakerId}>
                    <td className="px-4 py-3 font-mono text-xs uppercase">
                      {entry.speakerId}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeakerPreview(entry)}
                          disabled={isSpeakerPreviewLoading || isSpeakerPreviewPlaying}
                          title={`Preview with ${resolvedModel}`}
                          aria-label={`Preview ${entry.speakerId} using ${resolvedModel}`}
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isSpeakerPreviewLoading || isSpeakerPreviewPlaying ? (
                            <SpinnerIcon className="h-3.5 w-3.5" />
                          ) : (
                            <PlayIcon className="h-3 w-3 translate-x-0.5" />
                          )}
                        </button>
                        <span className="min-w-0">{voiceLabel(entry.voiceId)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedModel}
                          onChange={(event) =>
                            void handleModelChange(
                              entry.speakerId,
                              event.target.value
                            )
                          }
                          aria-label={`TTS model for ${entry.speakerId}`}
                          className="max-w-[12rem] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                        >
                          {SPEAKER_MODEL_SELECT_OPTIONS.map((option) => (
                            <option key={option.label} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {showEmotionWarning && (
                          <span
                            title="Emotion tags like [excited] are not supported on eleven_multilingual_v2 and will be ignored during synthesis."
                            className="cursor-help text-amber-600"
                            aria-label="Emotion tags are not supported on eleven_multilingual_v2"
                          >
                            <svg
                              className="h-4 w-4"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                            </svg>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {entry.provider}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleDelete(entry.speakerId)}
                        className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
