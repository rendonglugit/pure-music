import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
const catalog = JSON.parse(readFileSync("catalog.json"));
const levels = JSON.parse(readFileSync("music-levels.generated.json"));
const tracks = catalog.filter((t) => t.kind === "original");
assert.equal(tracks.length, 4);
assert.equal(new Set(catalog.map((t) => t.id)).size, catalog.length);
let seconds = 0;
for (const t of catalog) {
  const f = "dist/music/" + t.id + ".mp3";
  if (!existsSync(f)) {
    assert(
      process.env.PURE_ALLOW_MISSING_LEGACY === "1" && t.kind === "licensed",
    );
    continue;
  }
  const m = levels[t.id];
  assert(
    m &&
      Number.isFinite(m.lufs) &&
      Number.isFinite(m.truePeak) &&
      Number.isFinite(m.gainDb),
  );
  assert(
    m.gainDb <= 6 &&
      m.truePeak + m.gainDb <= -2.99 &&
      m.lufs + m.gainDb <= -21.99,
  );
  assert.equal(statSync(f).size, m.bytes);
  if (t.kind !== "original") continue;
  assert(
    Math.abs(m.lufs + m.gainDb + 22) < 0.1,
    "Original loudness must match target",
  );
  const probe = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      f,
    ],
    { encoding: "utf8" },
  );
  assert.equal(probe.status, 0);
  const actual = Number(probe.stdout.trim()),
    [min, sec] = t.length.split(":").map(Number);
  assert(Math.abs(actual - (min * 60 + sec)) < 0.2);
  seconds += actual;
  const p = spawnSync(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostdin",
      "-i",
      f,
      "-af",
      "silencedetect=noise=-48dB:d=4",
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8", maxBuffer: 1024 * 1024 },
  );
  assert.equal(p.status, 0);
  for (const x of p.stderr.matchAll(/silence_duration: ([0-9.]+)/g))
    assert(Number(x[1]) < 5, "Unexpected long silence");
  console.log(
    "PASS generated music",
    t.id,
    actual.toFixed(2) + "s",
    m.lufs + " LUFS",
    m.truePeak + " dBTP",
    m.gainDb + " dB",
    "sha256=" + createHash("sha256").update(readFileSync(f)).digest("hex"),
  );
}
assert(seconds > 1200);
console.log(
  "PASS catalog loudness and source peak headroom, original duration " +
    seconds.toFixed(1) +
    "s",
);
