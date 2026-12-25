import assert from "node:assert/strict";
import { renderLandscape, sounds } from "../nature.ts";
function stats(samples) {
  let sum = 0,
    energy = 0,
    peak = 0;
  for (const v of samples) {
    assert(Number.isFinite(v));
    sum += v;
    energy += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  return {
    rms: Math.sqrt(energy / samples.length),
    dc: Math.abs(sum / samples.length),
    peak,
  };
}
for (const [id, name] of sounds.entries()) {
  const a = renderLandscape(id, 123456),
    b = renderLandscape(id, 789012);
  assert.equal(a.rate, 24000);
  assert.equal(a.channels.length, 2);
  assert.equal(a.channels[0].length, a.channels[1].length);
  for (let channel = 0; channel < 2; channel++) {
    const first = stats(a.channels[channel]),
      next = stats(b.channels[channel]);
    assert(
      first.rms > 0.025 &&
        first.rms < 0.12 &&
        next.rms > 0.025 &&
        next.rms < 0.12,
      name,
    );
    assert(first.dc < 0.003 && next.dc < 0.003, name);
    assert(first.peak <= 0.52001 && next.peak <= 0.52001, name);
    assert(
      Math.abs(first.rms - next.rms) / first.rms < 0.13,
      name + " level change",
    );
    assert(
      a.channels[channel]
        .slice(10000, 12000)
        .some((v, i) => v !== b.channels[channel][10000 + i]),
      name + " independent variant",
    );
  }
}
console.log(
  "PASS 30 independent PCM variants: finite, RMS consistency, DC and sample-peak bounds",
);
