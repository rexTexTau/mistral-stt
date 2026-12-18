---
name: mistral-stt
description: Transcribe audio files using Mistral AI Voxtral.
---

# Mistral STT Skill

Standalone direct Node.js client for Mistral's Voxtral transcription API. The canonical client is `scripts/transcribe.mjs`. `scripts/transcribe.sh` (POSIX) and `scripts/transcribe.bat` / `scripts/transcribe.cmd` (Windows) are thin wrapper entrypoints. There are no curl fallbacks or Python parser dependencies.

## Usage

```bash
# Default: diarization is on (cluster mode)
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh audio.ogg

# Explicit modes
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh --file audio.ogg --lang ru --diarize cluster
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh --file audio.ogg --diarize raw
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh --file audio.ogg --diarize no

# Windows
set MISTRAL_API_KEY=xxx && scripts\transcribe.bat --file audio.ogg --diarize cluster --noise-threshold 0.02
```

- Outputs transcript text to stdout; diagnostics/errors go to stderr.
- Fails fast when the file or `MISTRAL_API_KEY` is missing.

## CLI Options

- `--file`, `-f` — audio file path.
- `--lang`, `--language`, `-l` — optional language code; omit for provider auto-detection.
- `--model`, `-m` — Mistral transcription model; default: `voxtral-mini-transcribe-3`.
- `--diarize`, `-d` — `no` | `raw` | `cluster` (default: `cluster`).
- `--noise-threshold` — cluster-mode noise threshold, `0 <= n < 1` (default: `0.02`).
- `--help`, `-h` — usage.

## Diarization Modes

- `cluster` (default): requests diarization and applies local speaker clustering/normalization. Low-volume speaker fragments below `--noise-threshold` are merged into the nearest stable speaker; output uses stable `Speaker N` labels and collapses consecutive same-speaker segments.
- `raw`: requests diarization and preserves provider `speaker_id` values without local merging/renaming.
- `no`: disables diarization and outputs plain transcript text.

## Dependencies

- Node.js 18+ with built-in `fetch`, `FormData`, and `Blob`.
- Internet access.
- `MISTRAL_API_KEY` environment variable.

## Notes

- Default diarization is `cluster` (on by default).
- Default model is `voxtral-mini-transcribe-3` (can be overridden with `--model`). Use a Voxtral transcription model that supports your selected diarization mode.
- `--noise-threshold` applies only to `cluster` mode.
- Positional invocation: `transcribe.sh {file} {lang} {model} {diarize}` where `diarize` is `no|raw|cluster`.
