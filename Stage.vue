<script setup lang="ts">
import { ref } from "vue";
defineProps<{
  vertical: boolean;
  playing: boolean;
  title: string;
  artist: string;
  cover?: string;
  bg: string;
  progress: number;
  time: string;
  total: string;
  wave: boolean;
}>();
const canvas = ref<HTMLCanvasElement>();
defineExpose({ canvas });
</script>
<template>
  <main :class="{ vertical }">
    <div
      class="photo"
      :style="{ backgroundImage: bg ? 'url(' + bg + ')' : 'none' }"
    ></div>
    <div class="disc">
      <div class="spin" :class="{ playing }">
        <div
          class="label"
          :style="cover ? { backgroundImage: 'url(' + cover + ')' } : {}"
        ></div>
      </div>
    </div>
    <section>
      <div class="caption"><i></i> STEREO &nbsp; / &nbsp; 33 ⅓ RPM</div>
      <h1 :key="title">{{ title }}</h1>
      <div class="artist">{{ artist }}</div>
      <canvas
        ref="canvas"
        :style="{ visibility: wave ? 'visible' : 'hidden' }"
        width="1200"
        height="140"
      ></canvas>
      <div class="line"><div :style="{ width: progress + '%' }"></div></div>
      <footer>
        <span>{{ time }}</span>{{ total }}
      </footer>
    </section>
  </main>
</template>
<style>
:root {
  --paper: #e8dfd2;
  --ink: #382f29;
  --muted: #705949;
  --accent: #af5030;
}
main {
  container-type: size;
  position: relative;
  width: min(100vw, 177.77778dvh);
  aspect-ratio: 16/9;
  overflow: hidden;
  color: var(--ink);
  background:
    radial-gradient(ellipse at 6% 115%, #bb7657, transparent 54%),
    linear-gradient(124deg, #e1c2a3, #f8efdf 44%, var(--paper) 80%, #d7b9a2);
}
main.vertical {
  width: min(100vw, 56.25dvh);
  aspect-ratio: 9/16;
}
.photo {
  position: absolute;
  inset: 0;
  background: center/cover;
  opacity: 0.56;
}
.photo:after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 23%, #fff5e6d4 60%);
}
.vertical .photo:after {
  background: linear-gradient(transparent 30%, #fff5e6df 60%);
}
.disc,
.spin,
.label,
.label:after {
  position: absolute;
  border-radius: 50%;
  aspect-ratio: 1;
}
.disc {
  width: 32.3%;
  left: 30%;
  top: 48%;
  transform: translate(-50%, -50%);
  background: repeating-radial-gradient(
    #171616 0 0.5px,
    #2b2927 max(1.6px, 0.12cqw),
    #171616 max(3px, 0.23cqw)
  );
  box-shadow:
    inset 0 0 0 0.38cqw #181716,
    0 2cqw 3cqw #48241052,
    0 0.5cqw 0.7cqw #351c1155;
}
.spin,
.disc:before {
  inset: 0;
}
.disc:before {
  content: "";
  position: absolute;
  border-radius: 50%;
  background: repeating-conic-gradient(
    from 12deg,
    #0007,
    transparent 19deg,
    #fff3 42deg,
    transparent 65deg,
    #0006 104deg,
    #fff1 133deg,
    #0007 180deg
  );
  mask: repeating-radial-gradient(black 0 13%, #0005 13.4% 13.9%);
}
.spin {
  animation: turn 24s linear infinite paused;
}
.playing {
  animation-play-state: running;
}
@keyframes turn {
  to {
    transform: rotate(360deg);
  }
}
.label {
  inset: 32%;
  background:
    radial-gradient(circle at 52% 33%, #ffe1aa 0 14%, transparent 14.5%),
    linear-gradient(155deg, transparent 52%, #a24329 52%),
    linear-gradient(24deg, #7a3225 43%, #e59560 43%);
  background-size: cover;
  background-position: center;
  box-shadow:
    0 0 0 0.7cqw #121212,
    0 0 0 0.76cqw #555;
}
.label:after {
  content: "";
  inset: 46%;
  background: var(--paper);
  box-shadow: inset 0 0.15cqw 0.23cqw #000a;
}
section {
  position: absolute;
  top: 48%;
  transform: translateY(-50%);
  left: 53%;
  width: 36%;
  font: 1.28cqw system-ui;
  color: var(--muted);
}
.caption,
footer {
  font-size: 0.94cqw;
  font-variant-numeric: tabular-nums;
}
.caption {
  letter-spacing: 0.18em;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.85em;
}
.caption i {
  width: 0.75em;
  height: 0.75em;
  border-radius: 100%;
  background: var(--accent);
}
h1,
.artist {
  overflow: hidden;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
h1 {
  font:
    500 2.95cqw/1.14 Georgia,
    "Songti SC",
    serif;
  color: var(--ink);
  margin: 0.62em 0 0.24em;
  animation: fade 0.8s;
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
.artist {
  -webkit-line-clamp: 1;
}
canvas {
  display: block;
  width: 100%;
  height: 4cqw;
  margin: 2.5cqw 0 1cqw;
}
.line {
  height: 2px;
  background: #382f2933;
}
.line div {
  background: var(--accent);
  height: 100%;
}
footer {
  display: flex;
  justify-content: space-between;
  margin-top: 0.7em;
}
.vertical .disc {
  width: 63%;
  left: 46%;
  top: 32%;
}
.vertical section {
  top: 55%;
  left: 8%;
  width: 76%;
  transform: none;
  font-size: 3cqw;
}
.vertical h1 {
  font-size: 5.2cqw;
}
.vertical .caption,
.vertical footer {
  font-size: 2cqw;
}
.vertical canvas {
  height: 7cqw;
  margin-top: 4cqw;
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}
</style>
