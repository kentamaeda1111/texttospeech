"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppHeader,
  DownloadIcon,
  EmotionPill,
  PlayIcon,
  SpinnerIcon,
  StopIcon,
} from "@/components/ui";
import {
  buildAudioFileName,
  buildCharacterZipName,
  buildEpisodeZipName,
} from "@/lib/audio-file-name";
import type { TranscriptLine } from "@/lib/transcript";
import type { VoiceAssignment } from "@/lib/voiceConfig";
import { resolveSpeakerTtsModel } from "@/lib/tts-models";

function lineAudioKey(line: TranscriptLine, assignment: VoiceAssignment): string {
  const modelId = resolveSpeakerTtsModel(assignment);
  return `${line.speaker}\0${line.emotion}\0${line.text}\0${assignment.voiceId}\0${modelId}`;
}

/** Reader display only — delivery cues like [pause] stay in line.text for TTS. */
function displayTranscriptText(text: string): string {
  return text.replace(/\[[^\]]*\]/g, "").trim();
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function HomePage() {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [voiceAssignments, setVoiceAssignments] = useState<VoiceAssignment[]>(
    []
  );
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [loadingLines, setLoadingLines] = useState(false);
  const [loadingIndex, setLoadingIndex] = useState<number | null>(null);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [downloadingIndex, setDownloadingIndex] = useState<number | null>(null);
  const [selectedLineNumbers, setSelectedLineNumbers] = useState<Set<number>>(
    new Set()
  );
  const [bulkDownloading, setBulkDownloading] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);
  const [characterPanelOpen, setCharacterPanelOpen] = useState(false);
  const [selectedSpeakers, setSelectedSpeakers] = useState<Set<string>>(
    new Set()
  );
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobCacheRef = useRef<Map<string, string>>(new Map());
  const fetchAbortRef = useRef<AbortController | null>(null);

  const assignedSpeakers = new Set(
    voiceAssignments
      .filter((entry) => entry.voiceId.trim() !== "")
      .map((entry) => entry.speakerId)
  );

  const assignmentBySpeaker = new Map(
    voiceAssignments
      .filter((entry) => entry.voiceId.trim() !== "")
      .map((entry) => [entry.speakerId, entry] as const)
  );

  function getLineAssignment(speaker: string): VoiceAssignment | null {
    return assignmentBySpeaker.get(speaker) ?? null;
  }

  const speakerLineCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const line of lines) {
      counts.set(line.speaker, (counts.get(line.speaker) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], undefined, { numeric: true })
    );
  }, [lines]);

  const assignableLinesBySpeaker = useMemo(() => {
    const counts = new Map<string, number>();
    for (const line of lines) {
      if (!assignedSpeakers.has(line.speaker)) continue;
      counts.set(line.speaker, (counts.get(line.speaker) ?? 0) + 1);
    }
    return counts;
  }, [lines, assignedSpeakers]);

  const clearAudioCache = useCallback(() => {
    for (const url of Array.from(audioBlobCacheRef.current.values())) {
      URL.revokeObjectURL(url);
    }
    audioBlobCacheRef.current.clear();
  }, []);

  const stopActivePlayback = useCallback(() => {
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }

    setPlayingIndex(null);
    setLoadingIndex(null);
  }, []);

  async function loadVoiceAssignments() {
    const res = await fetch("/api/voices/config");
    if (!res.ok) {
      throw new Error("Failed to load voice assignments");
    }
    const data = (await res.json()) as { entries: VoiceAssignment[] };
    setVoiceAssignments(data.entries);
  }

  useEffect(() => {
    async function loadFiles() {
      try {
        const [filesRes] = await Promise.all([
          fetch("/api/transcripts"),
          loadVoiceAssignments(),
        ]);

        if (!filesRes.ok) {
          throw new Error("Failed to load transcript list");
        }
        const data = (await filesRes.json()) as { files: string[] };
        setFiles(data.files);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoadingFiles(false);
      }
    }

    loadFiles();

    return () => {
      stopActivePlayback();
      clearAudioCache();
    };
  }, [stopActivePlayback, clearAudioCache]);

  async function startAudioFromUrl(line: TranscriptLine, url: string) {
    const audio = new Audio(url);
    audioRef.current = audio;

    audio.onended = () => {
      setPlayingIndex(null);
      audioRef.current = null;
    };

    audio.onerror = () => {
      setPlayingIndex(null);
      audioRef.current = null;
      setError("Failed to play audio");
    };

    await audio.play();
    setLoadingIndex(null);
    setPlayingIndex(line.index);
  }

  async function selectFile(filename: string) {
    stopActivePlayback();
    clearAudioCache();
    setSelectedFile(filename);
    setSelectedLineNumbers(new Set());
    setSelectedSpeakers(new Set());
    setCharacterPanelOpen(false);
    setLoadingLines(true);
    setError(null);
    setLines([]);

    try {
      await loadVoiceAssignments();
      const res = await fetch(
        `/api/transcripts/${encodeURIComponent(filename)}`
      );
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Failed to load transcript");
      }
      const data = (await res.json()) as { lines: TranscriptLine[] };
      setLines(data.lines);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoadingLines(false);
    }
  }

  async function playLine(line: TranscriptLine) {
    if (playingIndex === line.index) {
      stopActivePlayback();
      return;
    }

    if (loadingIndex === line.index) {
      stopActivePlayback();
      return;
    }

    setError(null);
    stopActivePlayback();

    const assignment = getLineAssignment(line.speaker);
    if (!assignment) return;

    const cacheKey = lineAudioKey(line, assignment);
    const cachedUrl = audioBlobCacheRef.current.get(cacheKey);

    if (cachedUrl) {
      setLoadingIndex(line.index);
      try {
        await startAudioFromUrl(line, cachedUrl);
      } catch (err) {
        setLoadingIndex(null);
        setPlayingIndex(null);
        setError(err instanceof Error ? err.message : "Failed to play audio");
      }
      return;
    }

    setLoadingIndex(line.index);

    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speaker: line.speaker,
          text: line.text,
          emotion: line.emotion,
        }),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "TTS request failed");
      }

      const blob = await res.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      audioBlobCacheRef.current.set(cacheKey, url);

      await startAudioFromUrl(line, url);
      if (controller.signal.aborted) {
        audioRef.current?.pause();
        if (audioRef.current) audioRef.current.currentTime = 0;
        setPlayingIndex(null);
        setLoadingIndex(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setLoadingIndex(null);
      setPlayingIndex(null);
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      if (fetchAbortRef.current === controller) {
        fetchAbortRef.current = null;
      }
    }
  }

  async function cacheLineBlob(
    line: TranscriptLine,
    blob: Blob,
    assignment: VoiceAssignment
  ): Promise<void> {
    const cacheKey = lineAudioKey(line, assignment);
    if (!audioBlobCacheRef.current.has(cacheKey)) {
      audioBlobCacheRef.current.set(cacheKey, URL.createObjectURL(blob));
    }
  }

  async function downloadLine(line: TranscriptLine, lineNumber: number) {
    if (!assignedSpeakers.has(line.speaker)) return;

    setError(null);
    setDownloadingIndex(line.index);

    try {
      const res = await fetch("/api/tts/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speaker: line.speaker,
          text: line.text,
          emotion: line.emotion,
          lineNumber,
        }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Download failed");
      }

      const blob = await res.blob();
      const assignment = getLineAssignment(line.speaker);
      if (assignment) {
        await cacheLineBlob(line, blob, assignment);
      }
      triggerBrowserDownload(
        blob,
        buildAudioFileName(lineNumber, line.speaker)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloadingIndex(null);
    }
  }

  async function downloadZip(
    entries: { line: TranscriptLine; lineNumber: number }[],
    zipFileName?: string
  ) {
    if (!selectedFile || entries.length === 0) return;

    setError(null);
    setBulkDownloading(true);
    setBulkStatus(`Generating ${entries.length} file${entries.length === 1 ? "" : "s"}…`);

    try {
      const res = await fetch("/api/tts/download-zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episodeName: selectedFile,
          zipFileName,
          lines: entries.map(({ line, lineNumber }) => ({
            lineNumber,
            speaker: line.speaker,
            text: line.text,
            emotion: line.emotion,
          })),
        }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Zip download failed");
      }

      const blob = await res.blob();
      triggerBrowserDownload(
        blob,
        zipFileName ?? buildEpisodeZipName(selectedFile)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Zip download failed");
    } finally {
      setBulkDownloading(false);
      setBulkStatus(null);
    }
  }

  function toggleLineSelection(lineNumber: number, hasVoice: boolean) {
    if (!hasVoice) return;
    setSelectedLineNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(lineNumber)) {
        next.delete(lineNumber);
      } else {
        next.add(lineNumber);
      }
      return next;
    });
  }

  function toggleSelectAllAssignable() {
    const assignable = lines
      .map((line, position) => ({ line, lineNumber: position + 1 }))
      .filter(({ line }) => assignedSpeakers.has(line.speaker));

    const allSelected =
      assignable.length > 0 &&
      assignable.every(({ lineNumber }) => selectedLineNumbers.has(lineNumber));

    if (allSelected) {
      setSelectedLineNumbers(new Set());
    } else {
      setSelectedLineNumbers(new Set(assignable.map(({ lineNumber }) => lineNumber)));
    }
  }

  function downloadSelected() {
    const entries = lines
      .map((line, position) => ({ line, lineNumber: position + 1 }))
      .filter(
        ({ lineNumber, line }) =>
          selectedLineNumbers.has(lineNumber) &&
          assignedSpeakers.has(line.speaker)
      );
    void downloadZip(entries);
  }

  function downloadAll() {
    const entries = lines
      .map((line, position) => ({ line, lineNumber: position + 1 }))
      .filter(({ line }) => assignedSpeakers.has(line.speaker));
    void downloadZip(entries);
  }

  function toggleSpeakerSelection(speakerId: string) {
    setSelectedSpeakers((prev) => {
      const next = new Set(prev);
      if (next.has(speakerId)) {
        next.delete(speakerId);
      } else {
        next.add(speakerId);
      }
      return next;
    });
  }

  function downloadByCharacter() {
    if (!selectedFile || selectedSpeakers.size === 0) return;

    const speakerIds = [...selectedSpeakers].sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
    const entries = lines
      .map((line, position) => ({ line, lineNumber: position + 1 }))
      .filter(
        ({ line }) =>
          selectedSpeakers.has(line.speaker) &&
          assignedSpeakers.has(line.speaker)
      );

    if (entries.length === 0) return;

    void downloadZip(entries, buildCharacterZipName(selectedFile, speakerIds));
  }

  const selectedCharacterLineCount = [...selectedSpeakers].reduce(
    (sum, speakerId) => sum + (assignableLinesBySpeaker.get(speakerId) ?? 0),
    0
  );

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-4 py-8">
      <AppHeader
        title="Transcript Reader"
        subtitle="Click a line to hear it read aloud. Click again while playing to stop."
      />

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <section className="mb-8">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-500">
          Episodes
        </h2>
        {loadingFiles ? (
          <p className="text-sm text-slate-500">Loading files…</p>
        ) : files.length === 0 ? (
          <p className="text-sm text-slate-500">
            No transcript files found in <code>/transcript</code>.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {files.map((file) => (
              <li key={file}>
                <button
                  type="button"
                  onClick={() => selectFile(file)}
                  className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                    selectedFile === file
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                  }`}
                >
                  {file}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selectedFile && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-medium">{selectedFile}</h2>
            {!loadingLines && (
              <span className="text-sm text-slate-500">
                {lines.length} line{lines.length === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {!loadingLines && lines.length > 0 && (
            <>
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={
                    lines.some((line) => assignedSpeakers.has(line.speaker)) &&
                    lines
                      .map((line, position) => ({ line, lineNumber: position + 1 }))
                      .filter(({ line }) => assignedSpeakers.has(line.speaker))
                      .every(({ lineNumber }) =>
                        selectedLineNumbers.has(lineNumber)
                      )
                  }
                  onChange={toggleSelectAllAssignable}
                  disabled={bulkDownloading}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Select all
              </label>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={downloadSelected}
                disabled={
                  bulkDownloading || selectedLineNumbers.size === 0
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Download Selected
                {selectedLineNumbers.size > 0
                  ? ` (${selectedLineNumbers.size})`
                  : ""}
              </button>
              <button
                type="button"
                onClick={downloadAll}
                disabled={
                  bulkDownloading ||
                  !lines.some((line) => assignedSpeakers.has(line.speaker))
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Download All
              </button>
              <button
                type="button"
                onClick={() => setCharacterPanelOpen((open) => !open)}
                disabled={bulkDownloading || speakerLineCounts.length === 0}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  characterPanelOpen
                    ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
                    : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                }`}
              >
                By Character
              </button>
              {bulkStatus && (
                <span className="flex items-center gap-2 text-sm text-slate-500">
                  <SpinnerIcon className="h-4 w-4" />
                  {bulkStatus}
                </span>
              )}
            </div>

            {characterPanelOpen && (
              <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-4">
                <h3 className="mb-3 text-sm font-medium text-slate-800">
                  Download by Character
                </h3>
                <ul className="mb-4 max-h-64 space-y-2 overflow-y-auto">
                  {speakerLineCounts.map(([speakerId, lineCount]) => {
                    const assignableCount =
                      assignableLinesBySpeaker.get(speakerId) ?? 0;
                    const hasVoice = assignableCount > 0;

                    return (
                      <li key={speakerId}>
                        <label
                          className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                            hasVoice
                              ? "text-slate-700 hover:bg-slate-50"
                              : "cursor-not-allowed text-slate-400"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selectedSpeakers.has(speakerId)}
                            disabled={!hasVoice || bulkDownloading}
                            onChange={() => toggleSpeakerSelection(speakerId)}
                            className="h-4 w-4 rounded border-slate-300 disabled:opacity-40"
                          />
                          <span className="font-mono text-xs uppercase">
                            {speakerId}
                          </span>
                          <span className="text-slate-500">
                            ({lineCount} line{lineCount === 1 ? "" : "s"}
                            {!hasVoice ? ", no voice assigned" : ""})
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={downloadByCharacter}
                    disabled={
                      bulkDownloading ||
                      selectedSpeakers.size === 0 ||
                      selectedCharacterLineCount === 0
                    }
                    className="rounded-lg border border-slate-900 bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Download Selected Characters
                    {selectedCharacterLineCount > 0
                      ? ` (${selectedCharacterLineCount})`
                      : ""}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCharacterPanelOpen(false);
                      setSelectedSpeakers(new Set());
                    }}
                    disabled={bulkDownloading}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
            </>
          )}

          {loadingLines ? (
            <p className="text-sm text-slate-500">Loading lines…</p>
          ) : (
            <ul className="space-y-2">
              {lines.map((line, position) => {
                const lineNumber = position + 1;
                const isLoading = loadingIndex === line.index;
                const isPlaying = playingIndex === line.index;
                const isDownloading = downloadingIndex === line.index;
                const hasVoice = assignedSpeakers.has(line.speaker);
                const isSelected = selectedLineNumbers.has(lineNumber);

                const rowClassName = isPlaying
                  ? "border-sky-400 bg-sky-100 ring-2 ring-sky-300/70 shadow-sm"
                  : hasVoice
                    ? "border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50"
                    : "cursor-not-allowed border-amber-200 bg-amber-50/50";

                return (
                  <li key={line.index} aria-current={isPlaying ? "true" : undefined}>
                    <div
                      className={`group flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${rowClassName} ${isLoading || isDownloading ? "opacity-90" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!hasVoice || bulkDownloading}
                        onChange={() => toggleLineSelection(lineNumber, hasVoice)}
                        aria-label={`Select line ${lineNumber}`}
                        className="mt-2 h-4 w-4 shrink-0 rounded border-slate-300 disabled:opacity-40"
                      />
                      <button
                        type="button"
                        disabled={!hasVoice || isLoading || bulkDownloading}
                        onClick={() => playLine(line)}
                        aria-label={
                          hasVoice
                            ? isPlaying
                              ? `Stop line ${line.index + 1}`
                              : isLoading
                                ? `Loading line ${line.index + 1}`
                                : `Play line ${line.index + 1}`
                            : `No voice assigned for line ${line.index + 1}`
                        }
                        title={
                          hasVoice
                            ? isPlaying
                              ? "Stop"
                              : isLoading
                                ? "Loading…"
                                : "Play"
                            : "No voice assigned — assign one at /voices"
                        }
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                          isPlaying
                            ? "bg-sky-600 text-white hover:bg-sky-700"
                            : isLoading
                              ? "cursor-wait bg-slate-200 text-slate-600"
                              : hasVoice
                                ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                : "cursor-not-allowed bg-slate-100 text-slate-300 opacity-50"
                        }`}
                      >
                        {isLoading ? (
                          <SpinnerIcon className="h-4 w-4" />
                        ) : isPlaying ? (
                          <StopIcon className="h-3.5 w-3.5" />
                        ) : (
                          <PlayIcon
                            className={`h-4 w-4 translate-x-0.5 ${hasVoice ? "" : "opacity-40"}`}
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={!hasVoice || isDownloading || bulkDownloading}
                        onClick={() => downloadLine(line, lineNumber)}
                        aria-label={
                          hasVoice
                            ? `Download line ${lineNumber} as MP3`
                            : `No voice assigned for line ${lineNumber}`
                        }
                        title={
                          hasVoice
                            ? isDownloading
                              ? "Downloading…"
                              : "Download MP3"
                            : "No voice assigned"
                        }
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                          isDownloading
                            ? "cursor-wait bg-slate-200 text-slate-600"
                            : hasVoice
                              ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              : "cursor-not-allowed bg-slate-100 text-slate-300 opacity-50"
                        }`}
                      >
                        {isDownloading ? (
                          <SpinnerIcon className="h-4 w-4" />
                        ) : (
                          <DownloadIcon className="h-4 w-4" />
                        )}
                      </button>
                      <span className="min-w-0 flex-1">
                        <span className="mb-0.5 flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-medium uppercase tracking-wide text-slate-500">
                            {line.speaker}
                          </span>
                          <EmotionPill emotion={line.emotion} />
                          {!hasVoice && (
                            <Link
                              href="/voices"
                              className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800 hover:bg-amber-200"
                            >
                              no voice assigned
                            </Link>
                          )}
                        </span>
                        <span className="block text-sm leading-relaxed text-slate-800">
                          {displayTranscriptText(line.text)}
                        </span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
