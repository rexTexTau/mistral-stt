#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { argv, env, stderr, stdout } from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

// --- Constants ---

const API_KEY = env.MISTRAL_API_KEY;
const DEFAULTS = {
  model: "voxtral-mini-transcribe-3",
  endpoint: "https://api.mistral.ai/v1/audio/transcriptions",
  diarize: "cluster",
  noiseThreshold: 0.02,
};
const DIARIZE_MODES = new Set(["no", "raw", "cluster"]);
const CLI_FLAGS = new Map([
  ["--help", "help"],
  ["-h", "help"],
]);
const CLI_VALUES = new Map([
  ["--file", "file"],
  ["-f", "file"],
  ["--lang", "language"],
  ["--language", "language"],
  ["-l", "language"],
  ["--model", "model"],
  ["-m", "model"],
  ["--diarize", "diarize"],
  ["-d", "diarize"],
  ["--noise-threshold", "noiseThreshold"],
]);

// --- CLI ---

function usage() {
  return [
    "Usage:",
    `  MISTRAL_API_KEY=xxx ${argv[1]} <audio-file> [language] [model] [diarize]`,
    `  MISTRAL_API_KEY=xxx ${argv[1]} --file <audio-file> [--lang ru] [--model ${DEFAULTS.model}] [--diarize ${DEFAULTS.diarize}] [--noise-threshold ${DEFAULTS.noiseThreshold}]`,
    "",
    "Options:",
    "  --file, -f             Audio file path",
    "  --lang, -l             Language code (optional; omit for provider auto-detection)",
    "  --model, -m            Mistral model (default: voxtral-mini-transcribe-3)",
    "  --diarize, -d          no | raw | cluster (default: cluster)",
    "  --noise-threshold      Cluster-mode noise threshold, 0 <= n < 1 (default: 0.02)",
    "  --help, -h             Show help",
    "",
    "Outputs transcript to stdout. Diagnostics/errors go to stderr.",
  ].join("\n");
}

function parseArgs(args) {
  const options = {
    file: "",
    language: "",
    model: DEFAULTS.model,
    diarize: DEFAULTS.diarize,
    noiseThreshold: DEFAULTS.noiseThreshold,
    help: false,
  };
  const positional = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (CLI_FLAGS.has(arg)) {
      options[CLI_FLAGS.get(arg)] = true;
      continue;
    }
    if (CLI_VALUES.has(arg)) {
      const key = CLI_VALUES.get(arg);
      const value = args[index + 1];
      if (value === undefined || value.startsWith("-")) {
        throw new Error(`Missing value for ${arg}`);
      }
      if (value === "" && key !== "language") {
        throw new Error(`Missing value for ${arg}`);
      }
      options[key] = value;
      index += 1;
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
    positional.push(arg);
  }

  options.file ||= positional[0] ?? "";
  if (!options.language) options.language = positional[1] ?? "";
  options.model =
    options.model === DEFAULTS.model
      ? (positional[2] ?? options.model)
      : options.model;
  options.diarize =
    options.diarize === DEFAULTS.diarize
      ? (positional[3] ?? options.diarize)
      : options.diarize;

  if (!DIARIZE_MODES.has(options.diarize)) {
    throw new Error("diarize must be one of: no, raw, cluster");
  }

  const noiseThreshold = Number(options.noiseThreshold);
  if (!Number.isFinite(noiseThreshold) || noiseThreshold < 0 || noiseThreshold >= 1) {
    throw new Error("noise-threshold must be a number >= 0 and < 1");
  }
  options.noiseThreshold = noiseThreshold;

  return options;
}

async function assertReadableFile(file) {
  let info;
  try {
    info = await stat(file);
  } catch {
    throw new Error(`Audio file not found: ${file}`);
  }
  if (!info.isFile()) throw new Error(`Audio path is not a file: ${file}`);
}

function createAudioBlob(buffer, file) {
  return new Blob([buffer], { type: guessMimeType(file) });
}

function guessMimeType(file) {
  const lower = file.toLowerCase();
  if (lower.endsWith(".ogg") || lower.endsWith(".oga")) return "audio/ogg";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return "audio/mp4";
  if (lower.endsWith(".webm")) return "audio/webm";
  if (lower.endsWith(".flac")) return "audio/flac";
  return "application/octet-stream";
}

function formatTime(seconds) {
  const safeSeconds = Number.isFinite(Number(seconds)) ? Number(seconds) : 0;
  const hours = Math.floor(safeSeconds / 3600)
    .toString()
    .padStart(2, "0");
  const minutes = Math.floor((safeSeconds % 3600) / 60)
    .toString()
    .padStart(2, "0");
  const wholeSeconds = Math.floor(safeSeconds % 60)
    .toString()
    .padStart(2, "0");
  return `${hours}:${minutes}:${wholeSeconds}`;
}

function formatRawDiarizedSegments(segments) {
  return segments
    .map((segment) => {
      const text = (segment.text ?? "").trim();
      if (!text) return "";
      const speaker = segment.speaker_id ?? segment.speaker_index ?? "unknown";
      return `[${formatTime(segment.start)}|${speaker}] ${text}`;
    })
    .filter(Boolean)
    .join("\n");
}

function normalizeSegments(segments) {
  return segments
    .map((segment) => {
      const text = (segment.text ?? "").trim();
      if (!text) return null;

      let rawId =
        segment.speaker_id !== undefined
          ? segment.speaker_id
          : (segment.speaker_index ?? "0");
      rawId = String(rawId).toLowerCase().replace("speaker_", "").trim();

      return {
        id: rawId,
        text,
        start: Number(segment.start),
        end: Number(segment.end),
      };
    })
    .filter(Boolean);
}

function totalVolumeBySpeaker(timeline) {
  const speakerVolume = {};
  for (const item of timeline) {
    speakerVolume[item.id] = (speakerVolume[item.id] || 0) + item.text.length;
  }
  return speakerVolume;
}

function buildAliasMap(timeline, stableIds, unstableIds) {
  const aliasMap = {};
  for (const id of stableIds) aliasMap[id] = id;

  for (const unstableId of unstableIds) {
    let bestTargetId = null;
    let minDistance = Infinity;
    const unstableSegments = timeline.filter((item) => item.id === unstableId);

    for (const unstableSeg of unstableSegments) {
      for (const stableSeg of timeline) {
        if (!stableIds.includes(stableSeg.id)) continue;

        const distance =
          Math.max(0, unstableSeg.start - stableSeg.end) +
          Math.max(0, stableSeg.start - unstableSeg.end);

        if (distance < minDistance) {
          minDistance = distance;
          bestTargetId = stableSeg.id;
        }
      }
    }

    aliasMap[unstableId] = bestTargetId || unstableId;
  }

  return aliasMap;
}

function renderClusteredTimeline(timeline, aliasMap) {
  const canonicalLabels = {};
  let speakerCounter = 0;
  const finalLines = [];
  let lastPrintedLabel = null;

  for (const item of timeline) {
    const rootId = aliasMap[item.id] || item.id;
    if (!canonicalLabels[rootId]) {
      speakerCounter += 1;
      canonicalLabels[rootId] = `Speaker ${speakerCounter}`;
    }

    const currentLabel = canonicalLabels[rootId];
    if (currentLabel === lastPrintedLabel && finalLines.length > 0) {
      finalLines[finalLines.length - 1] += ` ${item.text}`;
    } else {
      finalLines.push(`[${formatTime(item.start)} ${currentLabel}]: ${item.text}`);
      lastPrintedLabel = currentLabel;
    }
  }

  return finalLines.join("\n");
}

function formatClusteredSegments(
  segments,
  { noiseThreshold = DEFAULTS.noiseThreshold } = {},
) {
  const timeline = normalizeSegments(segments);
  if (timeline.length === 0) return "";

  const speakerVolume = totalVolumeBySpeaker(timeline);
  const totalConversationalWeight = Object.values(speakerVolume).reduce(
    (sum, value) => sum + value,
    0,
  );
  const strictNoiseThreshold = totalConversationalWeight * noiseThreshold;

  const stableIds = Object.keys(speakerVolume).filter(
    (id) => speakerVolume[id] >= strictNoiseThreshold,
  );
  const unstableIds = Object.keys(speakerVolume).filter(
    (id) => speakerVolume[id] < strictNoiseThreshold,
  );

  const aliasMap = buildAliasMap(timeline, stableIds, unstableIds);
  return renderClusteredTimeline(timeline, aliasMap);
}

async function requestTranscription({ file, language, model, diarize }) {
  const audio = await readFile(file);
  const form = new FormData();
  form.append("file", createAudioBlob(audio, file), basename(file));
  form.append("model", model);
  form.append("response_format", "json");
  if (language) form.append("language", language);

  if (diarize !== "no") {
    form.append("diarize", "true");
    form.append("timestamp_granularities", "segment");
  }

  const response = await fetch(DEFAULTS.endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });

  if (!response.ok) {
    const details = await response.text().catch(() => response.statusText);
    throw new Error(`Mistral API error: ${response.status} ${details}`.trim());
  }

  return response.json();
}

async function transcribe({ file, language, model, diarize, noiseThreshold }) {
  await assertReadableFile(file);
  if (!API_KEY) throw new Error("MISTRAL_API_KEY is required");

  const diarizeEnabled = diarize !== "no";
  const effectiveModel = model;

  const data = await requestTranscription({
    file,
    language,
    model: effectiveModel,
    diarize,
  });

  if (diarizeEnabled && Array.isArray(data.segments) && data.segments.length > 0) {
    if (diarize === "raw") {
      return formatRawDiarizedSegments(data.segments) || data.text || "";
    }
    return formatClusteredSegments(data.segments, { noiseThreshold }) || data.text || "";
  }

  return data.text ?? "";
}

function isDirectCliEntrypoint(metaUrl, entryPath) {
  if (!entryPath) return false;
  try {
    return realpathSync(fileURLToPath(metaUrl)) === realpathSync(entryPath);
  } catch {
    return metaUrl === pathToFileURL(entryPath).href;
  }
}

async function main() {
  const options = parseArgs(argv.slice(2));
  if (options.help) {
    stdout.write(`${usage()}\n`);
    return;
  }
  if (!options.file) throw new Error(usage());

  const text = await transcribe(options);
  stdout.write(text.endsWith("\n") ? text : `${text}\n`);
}

if (isDirectCliEntrypoint(import.meta.url, argv[1])) {
  try {
    await main();
  } catch (error) {
    stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  }
}

export {
  formatClusteredSegments,
  formatRawDiarizedSegments,
  formatTime,
  parseArgs,
};