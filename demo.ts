// Original 16-second pentatonic miniature, rendered only on demand.
export function demo() {
  const rate = 22050,
    n = 16 * rate,
    bytes = new ArrayBuffer(44 + n * 2),
    out = new DataView(bytes);
  const str = (p: number, s: string) =>
    [...s].forEach((x, i) => out.setUint8(p + i, x.charCodeAt(0)));
  str(0, "RIFF");
  out.setUint32(4, n * 2 + 36, true);
  str(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, "data");
  out.setUint32(40, n * 2, true);
  const notes = [
    0, 7, 14, 16, 12, 7, 4, 7, -3, 4, 9, 14, 16, 19, 16, 12, -5, 2, 7, 9, 14, 9,
    7, 2, 0, 7, 12, 16, 14, 7, 0,
  ];
  const mix = new Float32Array(n);
  notes.forEach((note, j) => {
    const f = 220 * 2 ** (note / 12);
    for (let k = 0; k < rate * 3 && k + (j * rate) / 2 < n; k++) {
      const t = k / rate,
        a = 2 * Math.PI * f * t;
      mix[k + (j * rate) / 2] +=
        (Math.sin(a) +
          0.22 * Math.sin(2.003 * a) +
          0.09 * Math.sin(3 * a) +
          0.25 * Math.sin(a * 0.5)) *
        Math.min(1, t * 25) *
        Math.exp(-1.8 * t);
    }
  });
  mix.forEach((s, i) =>
    out.setInt16(
      44 + i * 2,
      Math.tanh(s * 0.45) * 24000 * Math.min(1, (n - i) / rate),
      true,
    ),
  );
  return new File([bytes], "暮色航线.wav", { type: "audio/wav" });
}
