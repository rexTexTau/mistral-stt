import test from "node:test";
import assert from "node:assert/strict";

import {
  formatClusteredSegments,
  formatRawDiarizedSegments,
  parseArgs,
} from "./transcribe.mjs";

test("parseArgs applies defaults", () => {
  const options = parseArgs(["sample.ogg"]);

  assert.deepEqual(options, {
    file: "sample.ogg",
    language: "",
    model: "voxtral-mini-transcribe-3",
    diarize: "cluster",
    noiseThreshold: 0.02,
    help: false,
  });
});

test("parseArgs supports flags and noise threshold", () => {
  const options = parseArgs([
    "--file",
    "sample.ogg",
    "--lang",
    "en",
    "--model",
    "voxtral-mini-transcribe-3",
    "--diarize",
    "raw",
    "--noise-threshold",
    "0.1",
  ]);

  assert.equal(options.file, "sample.ogg");
  assert.equal(options.language, "en");
  assert.equal(options.diarize, "raw");
  assert.equal(options.noiseThreshold, 0.1);
});

test("parseArgs supports positional args and empty language for auto-detect", () => {
  const options = parseArgs(["sample.ogg", "", "voxtral-mini-transcribe-3", "no"]);
  assert.equal(options.file, "sample.ogg");
  assert.equal(options.language, "");
  assert.equal(options.model, "voxtral-mini-transcribe-3");
  assert.equal(options.diarize, "no");
});

test("parseArgs rejects invalid diarize mode", () => {
  assert.throws(
    () => parseArgs(["sample.ogg", "en", "voxtral-mini-transcribe-3", "true"]),
    /diarize must be one of: no, raw, cluster/,
  );
});

test("parseArgs rejects invalid noise threshold", () => {
  assert.throws(
    () => parseArgs(["--file", "sample.ogg", "--noise-threshold", "2"]),
    /noise-threshold must be a number >= 0 and < 1/,
  );
});

test("formatRawDiarizedSegments preserves provider speaker ids", () => {
  const text = formatRawDiarizedSegments([
    { start: 0, speaker_id: "speaker_1", text: "Hello" },
    { start: 1.2, speaker_id: "speaker_2", text: "Hi there" },
  ]);

  assert.equal(text, "[00:00:00|speaker_1] Hello\n[00:00:01|speaker_2] Hi there");
});

test("formatClusteredSegments merges unstable speaker and collapses consecutive labels", () => {
  const text = formatClusteredSegments(
    [
      { start: 0, end: 1, speaker_id: "speaker_1", text: "Hello there" },
      { start: 1, end: 2, speaker_id: "speaker_2", text: "um" },
      { start: 2, end: 3, speaker_id: "speaker_1", text: "how are you" },
      { start: 3, end: 4, speaker_id: "speaker_9", text: "I am fine thanks" },
    ],
    { noiseThreshold: 0.2 },
  );

  assert.equal(
    text,
    "[00:00:00 Speaker 1]: Hello there um how are you\n[00:00:03 Speaker 2]: I am fine thanks",
  );
});
