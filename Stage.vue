<script setup lang="ts">
import { theme } from "./session";
import { timerText } from "./studio";
import { ref } from "vue";
import Landscape from "./Landscape.vue";
import { view as v, prefs, digits, date, remaining, end } from "./studio";
defineProps<{
  vertical: boolean;
  immersive?: boolean;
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
  <main
    :class="{
      vertical,
      immersive,
      [theme.art === 'room'
        ? 'study'
        : theme.art === 'lake'
          ? 'sunset'
          : theme.art]: true,
      still: prefs.scene === 1,
      lake: prefs.scene === 2,
      quiet: !v.motion,
      plain: !v.art,
      withDisc: v.disc,
    }"
    :style="{ '--accent': v.hue }"
  >
    <div class="backdrop-holder">
      <Transition name="backdrop-blend">
        <div
          class="backdrop"
          :key="`${theme.art}-${prefs.scene}-${v.art}-${bg}`"
          :style="{
            filter: 'brightness(' + v.light + '%) blur(' + v.blur + 'px)',
            transform: v.blur ? 'scale(1.15)' : 'none',
          }"
        >
          <Landscape
            v-if="v.art && prefs.scene && !bg"
            :art="theme.art"
            :scene="prefs.scene"
            :vertical="vertical"
          />
          <div
            v-if="v.art && bg"
            class="photo"
            :style="{ backgroundImage: 'url(' + bg + ')' }"
          ></div>
          <div v-if="!prefs.scene && v.art && !bg" class="warm"></div>
        </div>
      </Transition>
    </div>
    <div
      v-if="v.art && bg && (v.song || v.clock || v.progress)"
      class="shade"
    ></div>
    <div
      class="birds"
      v-if="
        v.art &&
        v.detail &&
        prefs.scene &&
        !bg &&
        ['lake', 'forest', 'sea'].includes(theme.art)
      "
    >
      <svg
        viewBox="0 0 160 70"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path
          d="M0 18 Q14 12 24 24 Q31 10 48 9 M70 44 Q80 44 87 51 Q92 40 107 39 M115 8 Q125 7 132 14 Q138 5 150 3"
        />
      </svg>
    </div>
    <div class="weather" v-if="v.art && v.motion && v.detail && !bg"></div>
    <div
      class="ambient-particles"
      aria-hidden="true"
      v-if="
        v.art &&
        v.motion &&
        v.detail &&
        prefs.scene &&
        !bg &&
        ['forest', 'cafe', 'night'].includes(theme.art)
      "
    >
      <i
        v-for="n in 12"
        :key="n"
        :style="{
          '--x': 8 + ((n * 37) % 83) + '%',
          '--y': 9 + ((n * 23) % 63) + '%',
          '--delay': -n * 1.7 + 's',
          '--duration': 14 + ((n * 7) % 11) + 's',
          '--size': 1 + (n % 3) + 'px',
        }"
      ></i>
    </div>
    <div v-show="v.disc" class="disc">
      <div class="spin" :class="{ playing }">
        <div
          class="label"
          :style="cover ? { backgroundImage: 'url(' + cover + ')' } : {}"
        ></div>
      </div>
    </div>
    <div class="clock" v-if="v.clock">
      <time>{{ digits }}</time>
      <div v-if="v.detail">
        {{ timerText || date }}
      </div>
    </div>
    <section>
      <div class="caption" v-if="v.detail && !prefs.scene">
        <i></i>STEREO　/　33 ⅓ RPM
      </div>
      <h1 v-if="v.song && title" :key="title">{{ title }}</h1>
      <div v-if="v.song && title" class="artist">{{ artist }}</div>
      <canvas
        ref="canvas"
        :style="{ visibility: wave ? 'visible' : 'hidden' }"
        width="1200"
        height="140"
      ></canvas>
      <div v-if="v.progress" class="line">
        <div :style="{ width: progress + '%' }"></div>
      </div>
      <footer v-if="v.progress">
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
  background: var(--paper);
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
.vertical section canvas {
  height: 7cqw;
  margin-top: 4cqw;
}
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}

.backdrop,
.warm,
.shade,
canvas.land {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
}
.warm {
  background:
    radial-gradient(ellipse at 6% 115%, #bb7657, transparent 54%),
    linear-gradient(124deg, #e1c2a3, #f8efdf 44%, var(--paper) 80%, #d7b9a2);
}
main .photo {
  opacity: 1;
}
main .photo:after {
  display: none;
}
.shade {
  background: linear-gradient(90deg, #fffaee44, #fffaeed9);
}
.lake .shade {
  background: linear-gradient(#06192755, #07132baa);
}
.still .shade {
  background: #edfbff99;
}
main.still {
  background: #ccdee1;
  --ink: #1d3b48;
  --muted: #2c4e5c;
}
main.lake {
  background: #162138;
  --ink: #fff9eb;
  --muted: #fff5df;
}
.lake section,
.lake .clock {
  text-shadow: 0 2px 12px #131128;
}
main .line {
  background: color-mix(in srgb, currentColor 30%, transparent);
}
section canvas {
}
section canvas {
  background: none;
}
.lake section {
  left: 8%;
  top: 74%;
  width: 32%;
}
.lake h1,
.still h1 {
  font-size: 2.15cqw;
  margin: 0 0 0.35em;
  letter-spacing: 0.045em;
}
.lake section canvas,
.still section canvas {
  height: 2.3cqw;
  margin: 1.2cqw 0;
}
.clock,
.birds {
  position: absolute;
  left: 50%;
  top: 41%;
  transform: translate(-50%, -50%);
  text-align: center;
  white-space: nowrap;
  color: var(--ink);
  font: 1.18cqw system-ui;
  letter-spacing: 0.24em;
  text-transform: uppercase;
}
time {
  display: block;
  font:
    300 11cqw/1.2 "Helvetica Neue",
    Arial,
    sans-serif;
  letter-spacing: -0.05em;
  font-variant-numeric: tabular-nums;
  margin-bottom: 0.1em;
}
.birds {
  width: 7%;
  left: 30%;
  top: 34%;
  opacity: 0.7;
}
.birds svg {
  width: 100%;
  height: auto;
}
main:not(.quiet) .birds {
  animation: glide 24s ease-in-out infinite alternate;
}
@keyframes glide {
  to {
    translate: 4cqw -1cqw;
  }
}
.still section {
  left: 32%;
  top: 70%;
  text-align: center;
}
.still h1 {
  font-size: 1.75cqw;
}
.still .artist {
  font-size: 1.1cqw;
}
main:not(.still) .clock,
.still.withDisc .clock {
  top: 17%;
  left: 71%;
  font-size: 0.86cqw;
}
main:not(.still) time,
.still.withDisc time {
  font-size: 4.7cqw;
}
main.withDisc section {
  left: 53%;
  width: 36%;
  top: 50%;
  text-align: left;
}
main.vertical section {
  left: 8%;
  width: 76%;
  top: 60%;
  transform: none;
}
main.vertical.withDisc section {
  top: 55%;
}
main.vertical h1 {
  font-size: 4.9cqw;
}
.vertical .artist {
  font-size: 2.8cqw;
}
main.vertical .clock {
  font-size: 2.45cqw;
  top: 32%;
  left: 46%;
}
.vertical .clock time {
  font-size: 18cqw;
}
main.vertical.withDisc .clock {
  top: 8%;
  font-size: 1.8cqw;
}
main.vertical.withDisc time {
  font-size: 7cqw;
}
main.vertical canvas:not(.land) {
  height: 6cqw;
  margin: 2cqw 0;
}
main.vertical .birds {
  width: 13%;
  top: 20%;
}
.quiet * {
  animation: none !important;
}
.lake:not(.withDisc) section {
  background: radial-gradient(ellipse, #16213866, transparent 72%);
}
.lake:not(.withDisc) section {
  background: none;
}
.lake:not(.withDisc) section:has(h1)::before {
  content: "";
  position: absolute;
  inset: -3cqw;
  z-index: -1;
  background: radial-gradient(ellipse at 30% 50%, #10192a99, transparent 70%);
}
main.vertical .clock {
  font-size: 2.2cqw;
}
main.vertical.withDisc .clock {
  top: 7%;
}
main.vertical.withDisc time {
  font-size: 6cqw;
}
main .clock div {
  color: color-mix(in srgb, var(--ink) 70%, var(--accent));
}

main.night {
  --ink: #fff7df;
  --muted: #d3dff2;
}
main.night .shade {
  background: #0f162c85;
}
main.study .clock {
  left: 27%;
  top: 27%;
}
main.night .clock {
  top: 43%;
}
main.vertical.study .clock {
  left: 41%;
  top: 28%;
}
main.vertical.study .clock time {
  font-size: 13cqw;
}
main.vertical:not(.withDisc):is(.study, .cafe, .sea) section {
  top: 67%;
}
main:is(.study, .cafe) section {
  top: 80%;
  text-shadow: 0 1px 6px #150c13;
}
main.lake:not(.withDisc):is(.study, .cafe, .sea) section:has(h1)::before {
  background: radial-gradient(ellipse at 32% 50%, #14111cc9, transparent 78%);
}
.weather {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.backdrop-holder {
  position: absolute;
  inset: 0;
  overflow: hidden;
  isolation: isolate;
}
.backdrop-blend-leave-active {
  z-index: 1;
  transition: opacity 1.4s ease-in-out;
  pointer-events: none;
}
.backdrop-blend-leave-to {
  opacity: 0;
}
.quiet .backdrop-blend-leave-active {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .backdrop-blend-leave-active {
    transition: none;
  }
}
main.study .weather {
  bottom: 34%;
  background: repeating-linear-gradient(
    102deg,
    #bde5ff22 0 1px,
    transparent 2px 51px
  );
  mask: repeating-linear-gradient(
    180deg,
    transparent 0 40px,
    #0007 67px,
    transparent 100px
  );
  animation: rain 5s linear infinite;
}
@keyframes rain {
  to {
    mask-position: 0 300px;
  }
}
.night .weather,
.cafe .weather,
.sea .weather {
  background: radial-gradient(ellipse at 71% 41%, #ffd29636, transparent 48%);
  animation: breathe 8s ease-in-out infinite alternate;
}
main.sea .weather::after,
main.sunset .weather::after {
  content: "";
  position: absolute;
  inset: 61% 0 0;
  background: repeating-linear-gradient(
    174deg,
    transparent 0 20px,
    #ffe2b512 21px 22px,
    transparent 23px 43px
  );
  mask-image: linear-gradient(transparent, #0008 35%, transparent 95%);
  animation: ripple 20s ease-in-out infinite alternate;
}
@keyframes ripple {
  to {
    transform: translateX(3%) scale(1.05);
    opacity: 0.45;
  }
}
@keyframes breathe {
  to {
    opacity: 0.12;
  }
}
main.immersive {
  width: 100vw;
  height: 100dvh;
  aspect-ratio: auto;
}
main.immersive canvas.land {
  object-fit: cover;
}
.ambient-particles {
  position: absolute;
  inset: 0;
  opacity: 0.72;
  pointer-events: none;
  overflow: hidden;
}
.ambient-particles i {
  position: absolute;
  left: var(--x);
  top: var(--y);
  height: var(--size);
  width: var(--size);
  border-radius: 50%;
  background: #fff2bf;
  opacity: 0;
  animation: float-dust var(--duration) var(--delay) ease-in-out infinite;
}
main.cafe .ambient-particles {
  inset: 32% 0 18%;
  opacity: 0.5;
}
main.night .ambient-particles i {
  background: #e3efff;
  animation-name: soft-star;
}
main.forest .ambient-particles i {
  background: #fffde4;
}
@keyframes float-dust {
  0%,
  100% {
    transform: translate(0, 12px);
    opacity: 0;
  }
  45% {
    transform: translate(14px, -20px);
    opacity: 0.55;
  }
  75% {
    transform: translate(24px, -32px);
    opacity: 0.12;
  }
}
@keyframes soft-star {
  0%,
  100% {
    opacity: 0.08;
  }
  50% {
    opacity: 0.66;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ambient-particles {
    display: none;
  }
}
</style>
