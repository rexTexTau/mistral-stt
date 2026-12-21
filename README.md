![Mistral STT Skill Logo](/logo/mistral-stt_192.png)

# Mistral STT Skill

> An independent AI agent skill for Speech-to-Text transcription and speaker diarization using Mistral's Voxtral API.

## Requirements

- Node.js 18+ (built-in `fetch`, `FormData`, `Blob`)
- `MISTRAL_API_KEY` environment variable
- Internet access

## Installation

This skill is designed to be agent-agnostic. It works with any AI coding assistant that supports local skill directories (OpenCode, Cursor, Claude Code, Cline, GitHub Copilot, etc.).

### Option 1: Universal Local Install (Recommended)

```bash
git clone https://github.com/rexTexTau/mistral-stt.git ~/.agents/skills/mistral-stt
```

Adjust `~/.agents/skills/` to match your agent's expected directory if different (for example `~/.cursor/skills/` or `~/.config/opencode/skills/`).

### Option 2: Agent-Native Commands (examples)

If your agent supports direct GitHub repository installation, use its native command (verify for your agent/version):

- **OpenCode**: `opencode skill add rexTexTau/mistral-stt`
- **Claude Code**: `/plugin add rexTexTau/mistral-stt`
- **Cursor / Cline**: copy or symlink this repo into `.cursor/skills/mistral-stt` or `.cline/skills/mistral-stt`

### Option 3: Agensi

Install this skill from the [Mistral STT page on Agensi](https://www.agensi.io/skills/mistral-stt) and follow the platform setup instructions. If you don't have an Agensi account yet, you can sign up via [this referral link](https://www.agensi.io/r/REXTEXTAU).

## Usage

The script outputs transcript text to stdout. Diagnostics/errors go to stderr.

### POSIX (bash)

```bash
# Default: diarization on (cluster mode)
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh audio.ogg

# Raw diarization (preserve provider speaker_id values)
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh --file audio.ogg --diarize raw

# Plain transcript (no diarization)
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh --file audio.ogg --diarize no

# Cluster diarization with custom noise threshold
MISTRAL_API_KEY=xxx ./scripts/transcribe.sh --file audio.ogg --lang ru --diarize cluster --noise-threshold 0.02
```

### Windows (cmd / PowerShell)

```bat
set MISTRAL_API_KEY=xxx && scripts\transcribe.bat --file audio.ogg --diarize cluster
```

```powershell
$env:MISTRAL_API_KEY="xxx"; node .\scripts\transcribe.mjs --file audio.ogg --diarize raw
```

## CLI Options

- `--file`, `-f` — audio file path
- `--lang`, `--language`, `-l` — optional language code; omit for provider auto-detection
- `--model`, `-m` — Mistral transcription model (default: `voxtral-mini-transcribe-3`)
- `--diarize`, `-d` — `no` | `raw` | `cluster` (default: `cluster`)
- `--noise-threshold` — cluster-mode noise threshold, `0 <= n < 1` (default: `0.02`)
- `--help`, `-h` — show usage

Positional invocation (used by the recipe): `transcribe.sh {file} {lang} {model} {diarize}`.

## Diarization Modes

- `cluster` (default): diarization on. Applies local speaker clustering/normalization. Low-volume speaker fragments below `--noise-threshold` are merged into the nearest stable speaker; output uses stable `Speaker N` labels and collapses consecutive same-speaker segments.
- `raw`: diarization on. Preserves provider `speaker_id` values without local merging/renaming.
- `no`: diarization off. Outputs plain transcript text.

Notes:
- Default model is `voxtral-mini-transcribe-3` (override with `--model` when needed).
- Use a Voxtral transcription model compatible with the selected diarization mode.
- `--noise-threshold` applies only to `cluster` mode.

## Repository Structure

- `SKILL.md` / `AGENTS.md` — agent-facing skill contract and operating rules.
- `recipes/` — recipe template for agent runtimes that support skill recipes.
- `scripts/transcribe.mjs` — canonical Node.js client.
- `scripts/transcribe.sh` — POSIX wrapper.
- `scripts/transcribe.bat` / `scripts/transcribe.cmd` — Windows wrappers.
- `samples/` — local-only sample audio download location (not committed).

## Recipe

`recipes/transcribe-mistral.json` is a template for runtimes that support skill recipes. It passes positional args as:

```text
{skill_dir}/scripts/transcribe.sh {file} {lang} {model} {diarize}
```

Defaults: empty language (auto-detect), `voxtral-mini-transcribe-3`, `cluster`.

## Sample

Real multi-speaker interview sample (not committed; download locally for testing):

- File: `samples/yarmonics-447627-interview.lq.mp3`
- Source: [Freesound](https://freesound.org/people/Yarmonics/sounds/447627/)
- Author: Yarmonics (Freesound)
- Description: "What do you think of Gt Yarmouth interview of international students.m4a" (multi-speaker interview).
- License: CC0 1.0 (Public Domain Dedication) — no attribution required
- License URL: http://creativecommons.org/publicdomain/zero/1.0/

Download:

```powershell
New-Item -ItemType Directory -Force samples | Out-Null
curl.exe --ssl-no-revoke -L "https://cdn.freesound.org/previews/447/447627_9109395-lq.mp3" -o "samples/yarmonics-447627-interview.lq.mp3"
```

```bash
mkdir -p samples
curl -L "https://cdn.freesound.org/previews/447/447627_9109395-lq.mp3" -o "samples/yarmonics-447627-interview.lq.mp3"
```

Example runs:

```bash
node ./scripts/transcribe.mjs --file ./samples/yarmonics-447627-interview.lq.mp3 --diarize no
node ./scripts/transcribe.mjs --file ./samples/yarmonics-447627-interview.lq.mp3 --diarize raw
node ./scripts/transcribe.mjs --file ./samples/yarmonics-447627-interview.lq.mp3 --diarize cluster
```

## Updating

To update the skill to the latest version, pull the latest changes:

```bash
git -C ~/.agents/skills/mistral-stt pull
# Or for project-local:
git -C .agents/skills/mistral-stt pull
```

## License

Copyright 2026 George Volsky.

Licensed under the Apache License, Version 2.0. See [`LICENSE`](./LICENSE) for the full text and [`NOTICE`](./NOTICE) for attribution information.

## Disclaimer

Mistral, Mistral AI, Voxtral, and any related names or marks are trademarks of their respective owners. This project is an independent, unofficial community skill and is not affiliated with, endorsed by, or sponsored by Mistral AI.

## P.S. 

"Metallized" (embossed gradient) logo made from SVG using [Vector Alchemist](https://codepen.io/editor/rextextau/pen/01a289da-49ee-71e0-b6a8-98c6fe7a4e26?orientation=left&panel=files&show=split).
