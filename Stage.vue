<script setup lang="ts">
import { theme } from "./session";
import { timerText } from "./studio";
import { ref } from "vue";
import Landscape from "./Landscape.vue";
import { view as v, prefs, digits, date, remaining, end } from "./studio";
defineProps<{
  vertical: boolean;
  immersive?: boolean;
  landing?: boolean;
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
      withDetail: v.detail,
      'signature-room': theme.art === 'room' && !bg && v.art && !!prefs.scene,
      'signature-forest':
        theme.art === 'forest' && !bg && v.art && !!prefs.scene,
      'signature-vinyl': theme.art === 'vinyl' && !bg && v.art && !prefs.scene,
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
    <section v-show="!landing">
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

/* Signature art direction, v0.12. Each scene is a finished composition, not
   a UI card. These rules affect only the three original built-in artworks. */
img.land-art {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  pointer-events: none;
}
img.land-art.ready {
  opacity: 1;
}

/* Rainy study: warm light on the desk at right, editorial clock and
   song information in the dark, cool window/desk area on the left. */
main.signature-room:not(.withDisc) {
  --ink: #fcf3df;
  --muted: #e1d4bd;
}
main.signature-room:not(.withDisc) .clock {
  left: 26%;
  top: 35%;
  font-size: 1.05cqw;
  letter-spacing: 0.19em;
  text-shadow: 0 2px 15px #08131c99;
}
main.signature-room:not(.withDisc) .clock time {
  font-size: 8.2cqw;
  font-weight: 300;
  letter-spacing: -0.052em;
  line-height: 1.06;
  margin-bottom: 0.2em;
}
main.signature-room:not(.withDisc) section {
  left: 8.3%;
  top: 68.5%;
  transform: none;
  width: 36%;
  text-align: left;
  text-shadow: 0 2px 10px #100d0dbb;
}
main.signature-room:not(.withDisc) h1 {
  font-size: 2.55cqw;
  font-weight: 500;
  letter-spacing: 0.018em;
}
main.signature-room:not(.withDisc) .artist {
  font-size: 1.06cqw;
}
main.signature-room:not(.withDisc) section:has(h1)::before {
  background: radial-gradient(ellipse at 28% 50%, #0d162777, transparent 76%);
}
main.signature-room .weather {
  inset: 0 42% 37% 0;
  opacity: 0.32;
  mask-image: linear-gradient(transparent, #000a 15%, #0007 80%, transparent);
}
main.vertical.signature-room:not(.withDisc) .clock {
  left: 46%;
  top: 29%;
  font-size: 2.45cqw;
}
main.vertical.signature-room:not(.withDisc) .clock time {
  font-size: 16.7cqw;
}
main.vertical.signature-room:not(.withDisc) section {
  left: 8.7%;
  top: 73%;
  width: 70%;
}
main.vertical.signature-room:not(.withDisc) h1 {
  font-size: 5cqw;
}
main.vertical.signature-room:not(.withDisc) .artist {
  font-size: 2.6cqw;
}

/* Morning forest: a darker moss-colored clock against the mist-filled
   clearing. The text is grouped in the open center above the forest floor. */
main.signature-forest.still:not(.withDisc) {
  --ink: #233b2e;
  --muted: #304a3b;
}
main.signature-forest.still:not(.withDisc) .clock {
  left: 49%;
  top: 33%;
  font-size: 1.08cqw;
  letter-spacing: 0.19em;
  text-shadow: 0 1px 14px #f1f4db8c;
}
main.signature-forest.still:not(.withDisc) time {
  font-size: 9.5cqw;
  font-weight: 300;
  letter-spacing: -0.055em;
  line-height: 1.05;
  margin-bottom: 0.17em;
}
main.signature-forest.still:not(.withDisc) section {
  left: 28%;
  width: 44%;
  top: 49%;
  transform: none;
  text-align: center;
  text-shadow: 0 1px 7px #eef5e6ca;
}
main.signature-forest.still:not(.withDisc) section:has(h1)::before {
  content: "";
  position: absolute;
  inset: -2cqw -2cqw;
  z-index: -1;
  background: radial-gradient(ellipse, #e9f1db65, transparent 75%);
}
main.signature-forest.still:not(.withDisc) h1 {
  font-size: 1.95cqw;
  letter-spacing: 0.035em;
}
main.signature-forest.still:not(.withDisc) .artist {
  font-size: 1.04cqw;
}
main.signature-forest.still:not(.withDisc):not(:has(.clock)) section {
  top: 40%;
}
main.signature-forest .birds {
  display: none;
}
main.signature-forest .ambient-particles {
  inset: 6% 20% 30%;
  opacity: 0.38;
}
main.vertical.signature-forest.still:not(.withDisc) .clock {
  left: 48%;
  top: 28%;
  font-size: 2.45cqw;
}
main.vertical.signature-forest.still:not(.withDisc) time {
  font-size: 17.8cqw;
}
main.vertical.signature-forest.still:not(.withDisc) section {
  left: 15%;
  width: 70%;
  top: 45%;
}
main.vertical.signature-forest.still:not(.withDisc):not(:has(.clock)) section {
  top: 34%;
}
main.vertical.signature-forest.still:not(.withDisc) h1 {
  font-size: 4.4cqw;
}
main.vertical.signature-forest.still:not(.withDisc) .artist {
  font-size: 2.5cqw;
}

/* Vinyl: physically inspired record surface and matte sleeve, restrained
   warm-paper palette, larger album typography. No baked text or watermark. */
main.signature-vinyl {
  --paper: #d7c1a5;
  --ink: #2d211b;
  --muted: #665348;
}
main.signature-vinyl .warm {
  background:
    repeating-linear-gradient(
      12deg,
      #fff1d908 0 1px,
      #51402f08 1.5px 2.5px,
      transparent 3px 5px
    ),
    radial-gradient(ellipse at 20% 83%, #8e635042 0, transparent 58%),
    radial-gradient(ellipse at 80% 18%, #fdf2dadd, transparent 59%),
    linear-gradient(130deg, #cdaa88, #e5d3b7 50%, #e2c7a5);
}
main.signature-vinyl.withDisc.withDetail .warm::before {
  content: "";
  position: absolute;
  width: 32.5%;
  aspect-ratio: 1;
  left: 12%;
  top: 48%;
  transform: translateY(-50%) rotate(-8deg);
  border-radius: 0.35cqw;
  background:
    repeating-linear-gradient(0deg, #ffffff0b 0 1px, transparent 1px 3px),
    linear-gradient(145deg, #8d4732, #c68056 55%, #743b2e);
  border: 1px solid #ae7b55b0;
  box-shadow:
    0 1.5cqw 2.4cqw #5b352849,
    inset 0 0 4cqw #5e382e31;
}
main.signature-vinyl .disc {
  width: 36%;
  left: 31%;
  top: 48.5%;
  background:
    radial-gradient(
      circle,
      transparent 0 68%,
      #1d1a18 69.5% 70%,
      #0e0d0c 70.4% 100%
    ),
    repeating-radial-gradient(
      #191817 0 0.045cqw,
      #282724 0.06cqw 0.105cqw,
      #151413 0.115cqw 0.2cqw
    );
  box-shadow:
    inset 0 0 0 0.13cqw #302d29,
    inset 0 0 0 0.4cqw #0d0c0c,
    0 0.7cqw 1.25cqw #39241981,
    0 2.7cqw 3.9cqw #573b2a5c;
}
main.signature-vinyl .disc::before {
  background: conic-gradient(
    from 22deg,
    #0000 0deg,
    #fff2 50deg,
    #fff1 75deg,
    #0000 104deg,
    #0003 126deg,
    #ead6b13b 171deg,
    #fff1 193deg,
    #0000 238deg,
    #0005 293deg,
    #fff1 334deg,
    #0000 360deg
  );
  mask: repeating-radial-gradient(black 0 0.2cqw, #0005 0.22cqw 0.26cqw);
}
main.signature-vinyl .label {
  inset: 33%;
  background:
    radial-gradient(circle at 54% 34%, #f2cc8b 0 15%, transparent 15.6%),
    linear-gradient(160deg, transparent 51%, #813924 51% 70%, transparent 70%),
    linear-gradient(23deg, #a65232 42%, #d89b66 42% 75%, #e4ba87 75%);
  background-size: cover;
  background-position: center;
  box-shadow:
    0 0 0 0.15cqw #b7a3846e,
    0 0 0 0.73cqw #101010;
}
main.signature-vinyl .label::after {
  background: #2e2924;
  inset: 46.5%;
}
main.signature-vinyl.withDisc section {
  left: 55%;
  width: 36%;
  top: 33%;
  transform: none;
}
main.signature-vinyl h1 {
  font-size: 3.15cqw;
  line-height: 1.15;
  letter-spacing: -0.018em;
  margin: 0.72em 0 0.28em;
}
main.signature-vinyl .caption {
  font-size: 0.91cqw;
  letter-spacing: 0.22em;
}
main.signature-vinyl .artist {
  font-size: 1.18cqw;
  letter-spacing: 0.02em;
}
main.signature-vinyl section canvas {
  height: 3.6cqw;
  margin: 1.9cqw 0 1.3cqw;
}
main.signature-vinyl .line {
  height: 1px;
}
main.vertical.signature-vinyl.withDisc.withDetail .warm::before {
  width: 59%;
  left: 14%;
  top: 29%;
}
main.vertical.signature-vinyl .disc {
  width: 67%;
  left: 49%;
  top: 29%;
}
main.vertical.signature-vinyl.withDisc section {
  left: 9%;
  width: 75%;
  top: 56%;
}
main.vertical.signature-vinyl h1 {
  font-size: 6.4cqw;
}
main.vertical.signature-vinyl .caption {
  font-size: 2.15cqw;
}
main.vertical.signature-vinyl .artist {
  font-size: 2.65cqw;
}
main.vertical.signature-vinyl section canvas {
  height: 7cqw;
}
</style>
