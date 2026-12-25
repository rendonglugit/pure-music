<script setup lang="ts">
import { mural } from "./murals";
import { computed, ref, watch, watchEffect } from "vue";
import rainWide from "./art/room-wide.webp";
import rainPortrait from "./art/room-portrait.webp";
import forestWide from "./art/forest-wide.webp";
import forestPortrait from "./art/forest-portrait.webp";
const props = defineProps<{ art: string; scene: number; vertical: boolean }>();
const paper = ref<HTMLCanvasElement>();
// Distinct portrait paintings, not a crop of the corresponding landscape.
// Keep the original procedural illustration behind the image until it actually
// loads; cache misses or decode failures never leave the output blank.
const signature = computed(() =>
  props.art === "room"
    ? props.vertical
      ? rainPortrait
      : rainWide
    : props.art === "forest"
      ? props.vertical
        ? forestPortrait
        : forestWide
      : "",
);
const readyAsset = ref("");
watch(signature, () => (readyAsset.value = ""), { flush: "sync" });
function loaded(event: Event) {
  const el = event.currentTarget as HTMLImageElement;
  if (el.dataset.asset === signature.value && el.naturalWidth > 0)
    readyAsset.value = signature.value;
}
watchEffect(() => {
  const el = paper.value;
  if (!el) return;
  const night = props.art === "lake",
    tall = props.vertical;
  const w = (el.width = tall ? 1080 : 1920),
    h = (el.height = tall ? 1920 : 1080);
  const c = el.getContext("2d")!;
  if (!["forest", "lake"].includes(props.art)) return mural(c, props.art, w, h);
  let seed = 134;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function wash(y: number, colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, h);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    c.fillStyle = g;
    c.fillRect(0, y, w, h - y);
  }
  function dot(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  const sun = w * (tall ? 0.61 : 0.69),
    sy = h * (tall ? 0.34 : 0.39),
    water = h * (tall ? 0.49 : 0.61);
  wash(
    0,
    night
      ? [
          "#152343",
          "#464778",
          "#bc7283",
          "#ffaf77",
          "#ef8270",
          "#253550",
          "#102037",
        ]
      : ["#8da8b5", "#dae4df", "#f9efdf", "#95b1bc", "#486775"],
  );
  if (night) {
    for (let i = 0; i < 390; i++)
      dot(rand() * w, rand() * sy, rand() * 1.6, "#fff9");
    const glow = c.createRadialGradient(sun, sy, 0, sun, sy, w * 0.42);
    glow.addColorStop(0, "#ffcd82");
    glow.addColorStop(1, "#ff966000");
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    dot(sun, sy, Math.min(w, h) * 0.074, "#fff2c2");
    for (let i = 0; i < 75; i++) {
      const x = w * rand(),
        y = h * (0.15 + rand() * 0.28);
      c.fillStyle = "#ffd6ac15";
      c.beginPath();
      c.ellipse(x, y, rand() * w * 0.16, rand() * 4, -0.03, 0, Math.PI * 2);
      c.fill();
    }
  }
  function ridge(
    base: number,
    amp: number,
    color: string,
    j: number,
    bottom: number,
  ) {
    c.beginPath();
    c.moveTo(0, bottom);
    let noise = 0;
    for (let x = 0; x <= w; x += 2) {
      const u = x / w;
      noise = 0.92 * noise + rand() * 6 - 3;
      const height =
        Math.abs(u - 0.64) * 1.65 +
        0.16 * Math.sin(13 * u + j) +
        0.08 * Math.sin(41 * u + j) +
        0.03 * Math.cos(99 * u);
      c.lineTo(x, base - amp * height + noise);
    }
    c.lineTo(w, bottom);
    c.fillStyle = color;
    c.fill();
  }
  const colors = night
    ? ["#99617b", "#664f72", "#413d61", "#252c4a"]
    : ["#96b3bc88", "#86a2ae99", "#547888b8", "#375966"];
  colors.forEach((color, i) =>
    ridge(
      (night ? water : h * 0.76) + (i - 2) * h * 0.045,
      h * (night ? 0.23 : 0.145),
      color,
      3 * i,
      night ? water : h,
    ),
  );
  if (night) {
    wash(water, ["#ef9678", "#955875", "#424065", "#242e50", "#101c34"]);
    for (let i = 0; i < 2300; i++) {
      const t = rand(),
        y = water + (h - water) * t,
        x = rand() * w;
      c.fillStyle =
        Math.abs(x - sun) < (rand() + 0.15) * w * (0.07 + t * 0.13)
          ? "#ffda9677"
          : "#24234538";
      c.fillRect(x, y, rand() * w * 0.033, rand() * 3);
    }
    const x = sun - w * 0.075,
      y = water + h * 0.055,
      s = w * 0.047;
    c.fillStyle = "#1b233a";
    c.beginPath();
    c.moveTo(x - s * 0.45, y);
    c.lineTo(x + s * 0.45, y);
    c.lineTo(x + s * 0.28, y + s * 0.1);
    c.lineTo(x - s * 0.3, y + s * 0.1);
    c.fill();
    c.fillStyle = "#fff2c9";
    c.beginPath();
    c.moveTo(x, y - s);
    c.lineTo(x, y - s * 0.06);
    c.lineTo(x - s * 0.37, y - s * 0.06);
    c.fill();
    c.fillStyle = "#ffd7aa";
    c.beginPath();
    c.moveTo(x + 4, y - s * 0.72);
    c.lineTo(x + 4, y - s * 0.06);
    c.lineTo(x + s * 0.33, y - s * 0.06);
    c.fill();
    ridge(h * 0.98, h * 0.31, "#151f36", 5, h);
  } else wash(h * 0.56, ["#eef6f300", "#d8e9eb99", "#bdd3da33"]);
  for (let i = 0; i < 110; i++) {
    const x = rand() * w,
      edge = Math.abs(x / w - 0.5) * 2;
    if (edge < 0.53) continue;
    const y = h * (1.09 - edge * 0.13),
      size = h * edge ** 5 * (0.11 + rand() * 0.34);
    c.fillStyle = night ? "#10192a" : "#25455966";
    for (let j = 0; j < 24; j++) {
      const r = (size * (j + 1)) / 175,
        top = y - size + (j * size) / 25;
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x - r * rand(), top + size * 0.14);
      c.lineTo(x + r * rand(), top + size * 0.14);
      c.fill();
    }
  }
  const pixels = c.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rand() - 0.5) * 13;
    for (let k = 0; k < 3; k++) pixels.data[i + k] += n;
  }
  c.putImageData(pixels, 0, 0);
});
</script>
<template>
  <canvas
    v-if="!signature || readyAsset !== signature"
    class="land"
    ref="paper"
    aria-hidden="true"
  />
  <img
    v-if="signature"
    :key="signature"
    :src="signature"
    :data-asset="signature"
    :class="{ ready: readyAsset === signature }"
    class="land-art"
    decoding="async"
    alt=""
    aria-hidden="true"
    @load="loaded"
  />
</template>
