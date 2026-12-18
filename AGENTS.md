# AGENTS.md (mistral-stt)

[SKILL.md](./SKILL.md) owns the client architecture, invocation, defaults, output format, and speaker-label semantics.

### Operating Principles

- Preserve the Skill's client architecture; keep the Bash and Windows entrypoints as delegation-only wrappers.
- Keep stdout limited to the requested transcript format; diagnostics belong on stderr because attachment handlers insert stdout into user turns.
- Never print `MISTRAL_API_KEY` or request headers in diagnostics.
- Validate arguments and credentials before invoking the Mistral API.
- Preserve positional invocation for `transcribe_mistral`: `transcribe.sh {file} {lang} {model} {diarize}` where `diarize` is `no|raw|cluster` (default: `cluster`).
- Preserve the new positional interface for `transcribe_mistral` callers (`file`, `lang`, `model`, `diarize`).

### Discovered Constraints

- Mistral returns JSON for Voxtral transcriptions; parse `text` for plain output and `segments` for diarization.
- Diarization modes: `raw` preserves provider `speaker_id` values; `cluster` applies local speaker clustering/normalization with `noiseThreshold` (default `0.02`) and emits stable `Speaker N` labels.
- Default model is `voxtral-mini-transcribe-3`; use a Voxtral transcription model compatible with the requested mode.
