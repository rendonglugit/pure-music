// Original stereo textures, generated only when switched on. No network samples.
export const sounds = [
  "雨声",
  "海浪",
  "溪流",
  "风吹树林",
  "夜间虫鸣",
  "雷雨",
  "篝火",
  "风扇",
  "白噪声",
  "粉红噪声",
  "棕噪声",
  "窗边细雨",
  "远处海浪",
  "山间风声",
  "车厢低频",
];
export const categories = [
  { name: "自然", ids: [0, 1, 2, 3, 4, 5, 11, 12, 13] },
  { name: "室内", ids: [6, 7, 14] },
  { name: "噪音", ids: [8, 9, 10] },
];
const tau = 2 * Math.PI;
export const originalSoundCount = 11;
export function upgradeLevels(values: unknown, defaults: number[]) {
  if (!Array.isArray(values)) return values;
  return values.length === originalSoundCount
    ? [...values, ...defaults.slice(originalSoundCount).map(() => 0.78)]
    : values;
}
export type LandscapePCM = {
  rate: number;
  channels: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
};
export function renderLandscape(
  id: number,
  variation = Math.floor(Math.random() * 2000000),
) {
  const kind = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 1, 3, 7][id];
  if (kind === undefined) throw new RangeError("Unknown background sound");
  const rate = 24000,
    length = [31, 43, 33, 39, 43, 47, 31, 21, 17, 19, 23, 37, 47, 43, 31][id];
  const frames = rate * length,
    overlap = rate / 2;
  const channels: LandscapePCM["channels"] = [
    new Float32Array(frames),
    new Float32Array(frames),
  ];
  let seed = 981 + id + (Math.abs(Math.floor(variation)) % 2000000);
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Shared macro motion gives both ears a coherent landscape; different variants
  // change the slow envelope as well as the individual noise and transients.
  const shift = random() * tau,
    shift2 = random() * tau;
  const waves = (id === 12 ? 3 : 4) + Math.floor(random() * 3);
  for (let ear = 0; ear < 2; ear++) {
    const a = new Float32Array(frames + overlap);
    let bass = 0,
      mid = 0,
      high = 0,
      slow = 0,
      brown = 0,
      drift = 0;
    const pink = new Float32Array(13);
    for (let i = 0; i < a.length; i++) {
      const n = random() * 2 - 1,
        t = i / rate,
        x = (tau * t) / length;
      bass += 0.022 * (n - bass);
      mid += 0.17 * (n - mid);
      high += 0.55 * (n - high);
      slow += 0.003 * (n - slow);
      switch (kind) {
        case 0:
        case 5:
          a[i] =
            (0.52 * bass +
              (id === 11 ? 0.08 : 0.19) * mid +
              (id === 11 ? 0.022 : 0.07) * high) *
            (0.9 +
              0.065 * Math.cos(x * 2 + shift) +
              0.035 * Math.sin(x * 7 + shift2));
          break;
        case 1: {
          const wave =
            x * waves + shift + 0.78 * Math.sin(x * 3 + shift2) + ear * 0.07;
          const swell = (0.5 + 0.5 * Math.sin(wave)) ** 2,
            foam = (0.5 + 0.5 * Math.sin(wave - 0.95)) ** 4;
          a[i] =
            (bass - slow) * (0.28 + 1.45 * swell) +
            mid * (0.05 + (id === 12 ? 0.12 : 0.32) * foam) +
            high * (id === 12 ? 0.012 : 0.06) * foam;
          break;
        }
        case 2:
          a[i] = 0.21 * bass + 0.23 * (mid - bass) + 0.055 * high;
          break;
        case 3: {
          const gust =
            (0.55 +
              0.32 * Math.sin(3 * x + shift + Math.sin(5 * x + shift2)) +
              0.11 * Math.cos(9 * x + shift2)) **
            2;
          a[i] =
            (bass - slow) * (0.45 + gust) +
            (0.03 + (id === 13 ? 0.1 : 0.24) * gust) * (mid - bass) +
            (id === 13 ? 0.012 : 0.035) * high * (1 + Math.sin(41 * x) * 0.35);
          break;
        }
        case 4:
          a[i] = 0.41 * (bass - slow) + 0.05 * mid + 0.012 * high;
          break;
        case 6:
          a[i] = 0.9 * (bass - slow) + 0.05 * mid;
          break;
        case 7: {
          const blade =
            tau * (id === 14 ? 48 : 87) * t + 0.46 * Math.sin(2 * x);
          a[i] =
            (0.72 * (bass - slow) +
              (id === 14 ? 0.065 : 0.15) * mid +
              (id === 14 ? 0.008 : 0.022) * high) *
              (0.94 + 0.06 * Math.sin(blade)) +
            0.023 * Math.sin(blade) +
            0.009 * Math.sin(blade * 2);
          break;
        }
        case 8:
          a[i] = n * 0.1;
          break;
        case 9: {
          // Voss-McCartney: octave-spaced sample-and-hold bands plus white.
          const k = Math.min(12, 31 - Math.clz32((i + 1) & -(i + 1)));
          pink[k] = n;
          let sum = random() * 2 - 1;
          for (const band of pink) sum += band;
          a[i] = sum * 0.034;
          break;
        }
        case 10:
          brown = 0.998 * brown + 0.022 * n;
          drift += 0.00085 * (brown - drift);
          a[i] = brown - drift;
          break;
      }
    }
    // Short transient envelopes. Modulo addressing preserves tails at the seam.
    function event(
      at: number,
      seconds: number,
      fn: (u: number, t: number) => number,
    ) {
      const start = Math.floor(at * rate);
      for (let j = 0; j < seconds * rate; j++) {
        const u = j / (seconds * rate);
        const index = (start + j) % frames;
        const value = fn(u, j / rate) * Math.min(1, u * 45, (1 - u) * 30);
        a[index] += value;
        if (index < overlap) a[frames + index] += value;
      }
    }
    if (kind <= 2 || kind === 5) {
      for (let d = 0; d < length * [56, 11, 26, 0, 0, 69][kind]; d++) {
        const hz =
          kind === 2 ? 380 + random() ** 2 * 1200 : 650 + random() * 2700;
        const amp =
          (0.009 + random() ** 4 * 0.054) *
          (id === 11 ? 0.26 : id === 12 ? 0.09 : kind === 1 ? 0.25 : 1);
        event(
          random() * length,
          kind === 2 ? 0.09 + random() * 0.09 : 0.012 + 0.035 * random(),
          (u, t) =>
            amp *
            Math.exp(-6 * u) *
            (Math.sin(tau * hz * t * (1 + (kind === 2 ? 0.29 : -0.06) * u)) +
              (random() - 0.5) * (kind === 2 ? 0.2 : 1.6)),
        );
      }
    }
    if (kind === 5)
      for (const at of [
        length * (0.08 + random() * 0.22),
        length * (0.54 + random() * 0.27),
      ]) {
        let rumble = 0;
        event(at, 8, (u, t) => {
          rumble += 0.014 * (random() * 2 - 1 - rumble);
          return (
            rumble *
            Math.exp(-3 * u) *
            Math.min(1, 8 * u) *
            (3 + Math.cos(t * 7) + 0.6 * Math.cos(t * 11))
          );
        });
      }
    if (kind === 4)
      for (let d = 0; d < 47; d++) {
        const hz = 2100 + random() * 1300,
          beat = 0.067 + random() * 0.04,
          start = random() * length;
        for (let j = 0; j < 4; j++)
          event(
            start + j * beat,
            0.052,
            (u, t) =>
              0.024 *
              Math.sin(u * Math.PI) ** 2 *
              Math.sin(tau * hz * t * (1 + 0.016 * u)),
          );
      }
    if (kind === 6)
      for (let d = 0; d < 340; d++) {
        const amp = 0.035 + random() ** 4 * 0.24,
          hz = 200 + random() * 1000;
        event(
          random() * length,
          0.015 + random() * 0.09,
          (u, t) =>
            amp *
            Math.exp(-6 * u) *
            (0.7 * Math.sin(tau * hz * t * (1 - 0.4 * u)) + random() - 0.5),
        );
      }
    if (kind < 8) {
      let softened = a[0];
      for (let i = 0; i < a.length; i++) {
        softened += 0.58 * (a[i] - softened);
        a[i] = softened;
      }
    }
    const dest = channels[ear]!;
    let mean = 0;
    for (let i = 0; i < frames; i++) {
      const gain = (Math.min(1, i / overlap) * Math.PI) / 2;
      dest[i] =
        i < overlap
          ? a[i] * Math.sin(gain) + a[i + frames] * Math.cos(gain)
          : a[i];
      mean += dest[i];
    }
    mean /= frames;
    let energy = 0;
    for (let i = 0; i < frames; i++) {
      dest[i] -= mean;
      energy += dest[i] ** 2;
    }
    const target = [
      0.082, 0.085, 0.075, 0.075, 0.06, 0.08, 0.075, 0.072, 0.044, 0.061, 0.087,
      0.062, 0.064, 0.066, 0.067,
    ][id];
    const scale = target / Math.max(1e-7, Math.sqrt(energy / frames));
    for (let i = 0; i < frames; i++)
      dest[i] = 0.52 * Math.tanh((dest[i] * scale) / 0.52);
  }
  return { rate, channels } satisfies LandscapePCM;
}
export function audioBuffer(ctx: AudioContext, pcm: LandscapePCM) {
  const buffer = ctx.createBuffer(2, pcm.channels[0].length, pcm.rate);
  for (const i of [0, 1] as const) buffer.copyToChannel(pcm.channels[i], i);
  return buffer;
}
export function landscapeAudio(ctx: AudioContext, id: number, seed?: number) {
  return audioBuffer(ctx, renderLandscape(id, seed));
}
