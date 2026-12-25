// Deterministically render Pure Music's original long-form instrumental scores.
// No sampled instruments, reference recordings, network or external music source.
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  statSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
const catalog = JSON.parse(readFileSync("catalog.json", "utf8"));
const dir = "public/music";
mkdirSync(dir, { recursive: true });
const rate = 32000,
  tau = 2 * Math.PI;
const scores = [
  {
    id: "pm-window-light",
    bpm: 56,
    bars: 72,
    seed: 1241,
    voice: "felt",
    root: 48,
    chords: [
      [0, 7, 14, 16, 23],
      [2, 9, 12, 17, 21],
      [-3, 4, 11, 14, 19],
      [5, 12, 16, 19, 23],
      [0, 7, 11, 16, 21],
      [4, 11, 14, 19, 23],
      [2, 9, 14, 17, 21],
      [-5, 2, 9, 12, 16],
    ],
  },
  {
    id: "pm-paper-clouds",
    bpm: 64,
    bars: 80,
    seed: 3177,
    voice: "keys",
    root: 50,
    chords: [
      [0, 7, 14, 17, 21],
      [-5, 2, 9, 12, 16],
      [-3, 4, 11, 14, 19],
      [2, 9, 12, 17, 21],
      [0, 7, 12, 16, 21],
      [5, 12, 16, 21, 24],
      [3, 10, 14, 17, 22],
      [-5, 2, 9, 14, 16],
    ],
  },
  {
    id: "pm-blue-hour",
    bpm: 52,
    bars: 72,
    seed: 6401,
    voice: "harp",
    root: 45,
    chords: [
      [0, 7, 12, 15, 21],
      [3, 10, 14, 17, 22],
      [-2, 5, 12, 15, 19],
      [5, 12, 15, 19, 24],
      [0, 7, 14, 15, 22],
      [-5, 2, 9, 12, 17],
      [3, 10, 12, 17, 21],
      [-2, 5, 12, 14, 19],
    ],
  },
  {
    id: "pm-still-orbit",
    bpm: 48,
    bars: 72,
    seed: 9227,
    voice: "air",
    root: 43,
    chords: [
      [0, 7, 12, 19, 26],
      [5, 12, 16, 19, 24],
      [-3, 4, 11, 14, 21],
      [2, 9, 14, 16, 21],
      [0, 7, 14, 16, 23],
      [-5, 2, 9, 14, 17],
      [5, 12, 17, 21, 24],
      [2, 9, 12, 16, 19],
    ],
  },
];
const style = {
  felt: {
    attack: 0.017,
    decay: 1.25,
    partials: [1, 0.27, 0.095, 0.025],
    length: 4,
  },
  keys: {
    attack: 0.027,
    decay: 1.65,
    partials: [1, 0.18, 0.05, 0.028],
    length: 4.6,
  },
  harp: {
    attack: 0.012,
    decay: 0.87,
    partials: [1, 0.21, 0.11, 0.042],
    length: 3.4,
  },
  air: {
    attack: 0.22,
    decay: 2.4,
    partials: [1, 0.105, 0.052, 0.018],
    length: 6,
  },
};
function run(args, input) {
  const p = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", ...args], {
    input,
    encoding: null,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (p.error || p.status !== 0) throw new Error(String(p.error || p.stderr));
  return p.stderr.toString();
}
function render(s) {
  let seed = s.seed;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const beat = 60 / s.bpm,
    end = 0.15 + s.bars * 4 * beat,
    duration = Math.ceil(end + 4);
  const n = duration * rate,
    left = new Float32Array(n),
    right = new Float32Array(n),
    cache = new Map(),
    v = style[s.voice];
  // Timbre is synthesized with slowly damped, mildly inharmonic partials.
  function voice(note, pad = false) {
    const key = note + ":" + pad;
    if (cache.has(key)) return cache.get(key);
    const f = 440 * 2 ** ((note - 69) / 12),
      len = Math.ceil(rate * (pad ? 4 * beat + 3.5 : v.length)),
      a = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / rate,
        x = tau * f * t;
      if (pad) {
        const e = Math.min(1, t / 1.45) * Math.min(1, (len - i) / rate / 2.8);
        a[i] =
          e *
          (Math.sin(x) * 0.7 +
            Math.sin(x * 1.0018) * 0.18 +
            Math.sin(x * 2) * 0.055 +
            Math.sin(x * 0.5) * 0.065);
      } else {
        const e =
          (1 - Math.exp(-t / v.attack)) *
          Math.exp(-t / v.decay) *
          Math.min(1, (len - i) / rate / 0.35);
        a[i] =
          e *
          (Math.sin(x) +
            v.partials[1] * Math.sin(x * 2.001) * Math.exp(-t * 0.6) +
            v.partials[2] * Math.sin(x * 3.003) * Math.exp(-t * 1.35) +
            v.partials[3] * Math.sin(x * 4.008) * Math.exp(-t * 2));
      }
    }
    cache.set(key, a);
    return a;
  }
  function note(at, pitch, vol, pan, pad = false) {
    const a = voice(pitch, pad),
      start = Math.round(at * rate),
      l = Math.cos(((pan + 1) * Math.PI) / 4) * vol,
      r = Math.sin(((pan + 1) * Math.PI) / 4) * vol;
    for (let i = 0; i < a.length && start + i < n; i++) {
      const sample = a[i];
      left[start + i] += sample * l;
      right[start + i] += sample * r;
    }
  }
  const patterns = [
    [0, 1.5, 3],
    [0.25, 2.25],
    [0, 1, 2.75],
    [0.5, 2.5, 3.5],
  ];
  for (let bar = 0; bar < s.bars; bar++) {
    const section = Math.floor(bar / 8),
      within = bar % 8,
      t = 0.15 + bar * 4 * beat;
    const last = bar === s.bars - 1;
    const chord =
        s.chords[last ? 0 : (within + (section % 3 === 2 ? 2 : 0)) % 8],
      ch = chord.map((x) => x + s.root);
    const ebb =
      0.82 + 0.13 * Math.sin(section * 0.78) + 0.04 * Math.sin(bar * 0.21);
    note(t, ch[0], 0.075 * ebb, -0.15);
    if (!last && s.voice !== "air" && bar % 2 === 0)
      note(t + 2.25 * beat, ch[1], 0.045 * ebb, 0.1);
    // Moving soft harmony, restrained to avoid dominant bass or exposed attacks.
    for (let k = 1; k < 4; k++)
      note(
        t + 0.13 * k,
        ch[k],
        (s.voice === "air" ? 0.048 : 0.025) * ebb,
        (k - 2) * 0.25,
        true,
      );
    if (last) {
      note(t + 0.65 * beat, ch[3] + 12, 0.035, 0.1);
      continue;
    }
    const pat = patterns[(within + section) % patterns.length];
    for (let j = 0; j < pat.length; j++) {
      if (s.voice === "air" && j > 0 && within % 2 === 0) continue;
      const i = 2 + Math.floor(random() * 3);
      let p = ch[i] + (s.voice === "harp" && j === 0 ? 12 : 0);
      if (p > 83) p -= 12;
      note(
        t + (pat[j] + (random() - 0.5) * 0.065) * beat,
        p,
        (0.045 + random() * 0.027) * ebb,
        (random() - 0.5) * 0.65,
      );
    }
    if (within === 5 && section % 2 === 1)
      note(t + 3.3 * beat, ch[2] + 12, 0.028 * ebb, 0.35);
  }
  // Diffuse stereo room tails from decorrelated taps, no direct short loop.
  const pcm = Buffer.alloc(n * 4),
    taps = [
      [0.078, 0.09],
      [0.131, 0.065],
      [0.221, 0.045],
      [0.377, 0.025],
      [0.61, 0.018],
    ].map(([t, g]) => [Math.round(t * rate), g]);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let l = left[i],
      r = right[i];
    for (const [d, g] of taps)
      if (i >= d) {
        l += right[i - d] * g;
        r += left[i - d] * g;
      }
    const envelope = 2.35 * Math.min(1, i / rate / 0.9, (n - i) / rate / 2.2);
    l *= envelope;
    r *= envelope;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    pcm.writeInt16LE(
      Math.round(Math.max(-0.93, Math.min(0.93, l)) * 32767),
      i * 4,
    );
    pcm.writeInt16LE(
      Math.round(Math.max(-0.93, Math.min(0.93, r)) * 32767),
      i * 4 + 2,
    );
  }
  if (!Number.isFinite(peak) || peak > 0.93 || peak < 0.05)
    throw Error("Original score peak outside expected range " + peak);
  run(
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "s16le",
      "-ar",
      String(rate),
      "-ac",
      "2",
      "-i",
      "pipe:0",
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "96k",
      join(dir, s.id + ".mp3"),
    ],
    pcm,
  );
  return duration;
}
function analyze(path) {
  const log = run([
    "-i",
    path,
    "-vn",
    "-af",
    "loudnorm=I=-22:TP=-3:LRA=11:print_format=json",
    "-f",
    "null",
    "-",
  ]);
  const match = log.match(/\{\s*"input_i"[\s\S]*?\}/);
  if (!match) throw Error("Missing loudness measurement: " + path);
  const m = JSON.parse(match[0]),
    i = Number(m.input_i),
    tp = Number(m.input_tp);
  if (!Number.isFinite(i) || !Number.isFinite(tp))
    throw Error("Silent or invalid track: " + path);
  const db = Math.min(6, -22 - i, -3 - tp);
  return {
    lufs: i,
    truePeak: tp,
    gainDb: Number(db.toFixed(2)),
    bytes: statSync(path).size,
  };
}
for (const s of scores) {
  const t = catalog.find((t) => t.id === s.id);
  if (!t || t.kind !== "original")
    throw Error("Missing original catalog entry: " + s.id);
  const actual = render(s);
  const [m, sec] = t.length.split(":").map(Number);
  if (actual !== m * 60 + sec)
    throw Error("Duration mismatch " + s.id + " " + actual);
}
const result = {};
for (const t of catalog) {
  const path = join(dir, t.id + ".mp3");
  if (!existsSync(path)) {
    if (
      process.env.PURE_ALLOW_MISSING_LEGACY === "1" &&
      t.kind !== "original"
    ) {
      console.warn("Local-only missing licensed recording " + t.id);
      continue;
    }
    throw Error("Missing catalog asset " + t.id);
  }
  result[t.id] = analyze(path);
  console.log(t.id, JSON.stringify(result[t.id]));
}
writeFileSync(
  "music-levels.generated.json",
  JSON.stringify(result, null, 2) + "\n",
);
