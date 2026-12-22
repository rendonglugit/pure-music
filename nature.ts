// Original seamless stereo soundscapes. Every modulation has an integer
// number of periods. Droplets crossing the boundary wrap to the first frame.
export function landscapeAudio(ctx: AudioContext, kind: number) {
  const rate = 24000,
    N = rate * 32,
    b = ctx.createBuffer(2, N, rate);
  let seed = 981 + kind;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ear = 0; ear < 2; ear++) {
    const a = b.getChannelData(ear);
    let bass = 0,
      mid = 0,
      high = 0,
      slow = 0;
    for (let i = 0; i < N; i++) {
      const x = (2 * Math.PI * i) / N,
        n = rand() * 2 - 1;
      bass += 0.022 * (n - bass);
      mid += 0.17 * (n - mid);
      high += 0.55 * (n - high);
      slow += 0.003 * (n - slow);
      const swell =
        (0.5 + 0.5 * Math.sin(x * 4 + 0.5 * Math.sin(x * 3) + ear * 0.13)) ** 2;
      const foam =
        (0.5 + 0.5 * Math.sin(x * 4 - 0.95 + 0.55 * Math.sin(x * 3))) ** 4;
      a[i] =
        kind === 0
          ? (0.52 * bass + 0.19 * mid + 0.07 * high) *
            (0.85 + 0.1 * Math.cos(x * 3) + 0.05 * Math.sin(x * 13))
          : kind === 1
            ? (bass - slow) * (0.28 + 1.45 * swell) +
              mid * (0.05 + 0.32 * foam) +
              high * 0.06 * foam
            : 0.21 * bass + 0.23 * (mid - bass) + 0.055 * high;
    }
    for (let d = 0; d < (kind === 0 ? 1800 : kind === 1 ? 350 : 840); d++) {
      const start = Math.floor(rand() * N),
        pitch = kind === 2 ? 380 + rand() ** 2 * 1200 : 850 + rand() * 4400;
      const amp = (0.01 + rand() ** 4 * 0.085) * (kind === 1 ? 0.25 : 1),
        length = kind === 2 ? 0.09 + rand() * 0.09 : 0.012 + 0.035 * rand();
      let phase = 0;
      for (let j = 0; j < rate * length; j++) {
        const u = j / rate / length;
        phase +=
          ((2 * Math.PI * pitch) / rate) *
          (1 + (kind === 2 ? 0.58 : -0.12) * u);
        a[(start + j) % N] +=
          amp *
          Math.min(1, u * 26) *
          Math.exp(-6 * u) *
          (Math.sin(phase) + (rand() - 0.5) * (kind === 2 ? 0.2 : 1.6));
      }
    }
    const delta = a[N - 1] - a[0];
    for (let i = 0; i < 400; i++) a[i] += delta * (1 - i / 400);
  }
  return b;
}
