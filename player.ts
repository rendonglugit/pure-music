import { computed, ref, watch } from "vue";
import { tracks, artist } from "./collection";
import { parseBlob } from "music-metadata";
import { landscapeAudio, sounds } from "./nature";
import { locked, recordMode } from "./studio";
export const outputVolume = ref(1),
  gentleSwitch = ref(true);
try {
  const s = JSON.parse(localStorage.getItem("pure.audio.2") || "null");
  if (s && Number.isFinite(s.output) && s.output >= 0 && s.output <= 1)
    outputVolume.value = s.output;
  if (typeof s?.gentle === "boolean") gentleSwitch.value = s.gentle;
} catch {}
watch([outputVolume, gentleSwitch], () => {
  try {
    localStorage.setItem(
      "pure.audio.2",
      JSON.stringify({
        output: outputVolume.value,
        gentle: gentleSwitch.value,
      }),
    );
  } catch {}
});
export const mode = ref(0),
  level = ref(0.42),
  levels = ref(sounds.map(() => 0.78)),
  activeSounds = ref<number[]>([]);
const streams = new Map<
  number,
  { source: AudioBufferSourceNode; mix: GainNode }
>();
let ambient: GainNode;
export function setLevel(value: number) {
  level.value = value;
  ambient?.gain.setTargetAtTime(value, context.currentTime, 0.045);
}
export function setTrackLevel(id: number, value: number) {
  levels.value[id] = value;
  streams.get(id)?.mix.gain.setTargetAtTime(value, context.currentTime, 0.045);
}
function stopSound(id: number) {
  const node = streams.get(id);
  if (!node) return;
  const { source, mix } = node;
  mix.gain.setTargetAtTime(0, context.currentTime, 0.045);
  source.onended = () => {
    source.disconnect();
    mix.disconnect();
    source.buffer = null;
  };
  source.stop(context.currentTime + 0.32);
  streams.delete(id);
  activeSounds.value = [...streams.keys()];
}
export function silence() {
  for (const id of streams.keys()) stopSound(id);
}
export function sound(id: number) {
  if (streams.has(id)) return stopSound(id);
  if (streams.size >= 3) return;
  start();
  const source = context.createBufferSource(),
    mix = context.createGain();
  source.buffer = landscapeAudio(context, id);
  source.loop = true;
  source.connect(mix).connect(ambient);
  mix.gain.value = 0;
  mix.gain.setTargetAtTime(levels.value[id], context.currentTime, 0.14);
  source.start();
  streams.set(id, { source, mix });
  activeSounds.value = [...streams.keys()];
}
type Track = {
  builtin?: number;
  artistEdited?: boolean;
  file?: File;
  title: string;
  artist: string;
  cover?: string;
  bad?: boolean;
  edited?: boolean;
};
export const list = ref<Track[]>([]),
  index = ref(0),
  current = computed(() => list.value[index.value]),
  playing = ref(false),
  position = ref(0),
  duration = ref(0),
  volume = ref(0.75),
  error = ref("");
let context: AudioContext,
  analyser: AnalyserNode,
  master: GainNode,
  outputGain: GainNode;
const decks = [new Audio(), new Audio()];
const deckGains = new Map<HTMLAudioElement, GainNode>();
const prepared = new Map<HTMLAudioElement, Track>();
const fadeTimers = new Map<HTMLAudioElement, number>();
const canFade = () => gentleSwitch.value && !locked.value && !recordMode.value;
function cancelFade(a: HTMLAudioElement) {
  window.clearTimeout(fadeTimers.get(a));
  fadeTimers.delete(a);
}
function deckLevel(a: HTMLAudioElement, value: number, fade = 0) {
  const g = deckGains.get(a)?.gain;
  if (!g) return;
  const time = context.currentTime;
  g.cancelScheduledValues(time);
  g.setValueAtTime(g.value, time);
  if (fade) g.linearRampToValueAtTime(value, time + fade);
  else g.setValueAtTime(value, time);
}
let active = 0,
  version = 0;
function prepare(a: HTMLAudioElement, t?: Track) {
  cancelFade(a);
  a.pause();
  if (t) prepared.set(a, t);
  else prepared.delete(a);
  if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
  a.removeAttribute("src");
  if (t?.file) a.src = URL.createObjectURL(t.file);
  else if (t?.builtin !== undefined)
    a.src = new URL(
      "./music/" + tracks[t.builtin].id + ".mp3",
      document.baseURI,
    ).href;
  a.load();
}
function start() {
  if (!context) {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 4096;
    master = context.createGain();
    master.gain.value = volume.value;
    ambient = context.createGain();
    ambient.gain.value = level.value;
    outputGain = context.createGain();
    outputGain.gain.value = outputVolume.value;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 4;
    limiter.ratio.value = 18;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.17;
    ambient.connect(limiter);
    master
      .connect(limiter)
      .connect(outputGain)
      .connect(analyser)
      .connect(context.destination);
    decks.forEach((a) => {
      const g = context.createGain();
      deckGains.set(a, g);
      context.createMediaElementSource(a).connect(g).connect(master);
    });
  }
  void context.resume();
}
export function loud(v: number) {
  volume.value = Math.max(0, Math.min(1, v));
  if (master)
    master.gain.setTargetAtTime(volume.value, context.currentTime, 0.055);
}
export function setOutput(v: number) {
  outputVolume.value = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  if (outputGain)
    outputGain.gain.setTargetAtTime(
      outputVolume.value,
      context.currentTime,
      0.055,
    );
}
const meterBuffer = new Float32Array(4096);
export function peakDb() {
  if (!analyser || (!playing.value && !activeSounds.value.length))
    return -Infinity;
  analyser.getFloatTimeDomainData(meterBuffer);
  let peak = 0;
  for (const s of meterBuffer) peak = Math.max(peak, Math.abs(s));
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}
export function seek(t: number) {
  if (duration.value)
    decks[active].currentTime = Math.max(0, Math.min(duration.value, t));
}
export function library(i: number) {
  if (
    list.value.length === tracks.length &&
    list.value.every((t, j) => t.builtin === j)
  ) {
    if (index.value !== i || !playing.value) select(i);
    return;
  }
  clear();
  list.value = tracks.map((t, builtin) => ({
    title: t.title,
    artist,
    builtin,
  }));
  select(i);
}
export function add(files: File[]) {
  if (!files.length) return;
  if (current.value?.builtin !== undefined) clear();
  const first = !list.value.length,
    offset = list.value.length;
  for (const file of files)
    list.value.push({
      file,
      title: file.name.replace(/\.[^.]+$/, "") || file.name,

      artist: "本地音乐",
    });
  if (first) select(0);
  else prepare(decks[1 - active], list.value[index.value + 1]);
  void (async () => {
    for (const t of list.value.slice(offset)) {
      try {
        const { common } = await parseBlob(t.file!, { duration: false });
        if (!list.value.includes(t)) return;
        if (common.title?.trim() && !t.edited) t.title = common.title;
        if (!t.artistEdited && common.artist) t.artist = common.artist;
        const pic = common.picture?.[0];
        if (pic && /^image\/(jpeg|png|webp)$/i.test(pic.format))
          t.cover = URL.createObjectURL(
            new Blob([new Uint8Array(pic.data)], { type: pic.format }),
          );
      } catch {
        /* Untagged media can still play. */
      }
    }
  })();
}
async function play() {
  start();
  const token = ++version;
  const a = decks[active];
  if (a.paused) deckLevel(a, canFade() ? 0 : 1);
  try {
    await decks[active].play();
  } catch (e) {
    if (token !== version || !current.value) return;
    if (e instanceof DOMException && e.name === "NotAllowedError") {
      error.value = "请点击播放以允许音频";
      return;
    }
    current.value.bad = true;
    error.value = "无法播放 · " + current.value.title;
    advance(1, true);
  }
}
export function pauseMusic() {
  version++;
  decks.forEach((a) => {
    cancelFade(a);
    a.pause();
    deckLevel(a, 1);
  });
  prepare(decks[1 - active], list.value[index.value + 1]);
  playing.value = false;
}
export function toggle() {
  if (!current.value) return;
  if (decks[active].paused) void play();
  else pauseMusic();
}
export const playId = ref(0);
export function select(i: number) {
  const t = list.value[i];
  if (!t) return;
  version++;
  playId.value++;
  const old = decks[active];
  const fading = canFade() && !!context && !old.paused && !old.ended;
  const successor = decks[1 - active];
  if (fadeTimers.has(successor)) {
    cancelFade(successor);
    successor.pause();
  }
  if (!fading) old.pause();
  old.ontimeupdate =
    old.onended =
    old.onplaying =
    old.onpause =
    old.ondurationchange =
    old.onerror =
      null;
  const preloaded = prepared.get(successor) === t && !!successor.src;
  active = 1 - active;
  const a = decks[active];
  if (!preloaded) prepare(a, t);
  index.value = i;
  playing.value = false;
  position.value = 0;
  duration.value = a.duration || 0;
  a.ondurationchange = () => (duration.value = a.duration || 0);
  a.ontimeupdate = () => {
    position.value = a.currentTime;
    // Overlap only in listening mode; keep exact ended-driven cue boundaries in recordings.
    if (
      canFade() &&
      playing.value &&
      a === decks[active] &&
      !a.paused &&
      Number.isFinite(a.duration) &&
      a.duration > 3 &&
      a.duration - a.currentTime < 0.65 &&
      (mode.value !== 0 || index.value < list.value.length - 1)
    )
      advance(1, true);
  };
  a.onplaying = () => {
    if (a.paused || a !== decks[active]) return;
    deckLevel(a, 1, canFade() ? 0.65 : 0);
    window.dispatchEvent(new CustomEvent("track-playing", { detail: t }));
    playing.value = true;
    t.bad = false;
  };
  a.onpause = () => {
    if (a.paused) playing.value = false;
  };
  a.onended = () => advance(1, true);
  a.onerror = () => {
    if (
      active >= 0 &&
      decks[active] === a &&
      a.error &&
      playing.value &&
      !t.bad
    ) {
      t.bad = true;
      error.value = "解码中断 · " + t.title;
      playing.value = false;
      advance(1, true);
    }
  };
  if (fading) {
    deckLevel(old, 0, 0.55);
    fadeTimers.set(
      old,
      window.setTimeout(() => {
        fadeTimers.delete(old);
        if (old !== decks[active]) prepare(old, list.value[index.value + 1]);
      }, 600),
    );
  } else prepare(old, list.value[i + 1]);
  void play();
}
export function advance(dir: number, auto = false) {
  const n = list.value.length;
  if (!n) return;
  if (auto && mode.value === 2 && !current.value?.bad)
    return select(index.value);
  if (mode.value === 3) {
    const candidates = list.value
      .map((t, i) => (t.bad || i === index.value ? -1 : i))
      .filter((i) => i >= 0);
    if (candidates.length)
      return select(candidates[Math.floor(Math.random() * candidates.length)]);
  }
  for (let k = 1; k <= n; k++) {
    const i = index.value + k * dir;
    if (auto && mode.value === 0 && i >= n) break;
    const j = (i + n) % n;
    if (!list.value[j].bad) return select(j);
  }
  playing.value = false;
}
export function clear() {
  version++;
  for (const a of decks) {
    cancelFade(a);
    deckLevel(a, 1);
    a.onended =
      a.onerror =
      a.ontimeupdate =
      a.onpause =
      a.onplaying =
      a.ondurationchange =
        null;
    a.pause();
    prepare(a);
  }
  for (const t of list.value) if (t.cover) URL.revokeObjectURL(t.cover);
  list.value = [];
  index.value = position.value = duration.value = 0;
  playing.value = false;
  error.value = "";
}

// System playback controls where supported. No permission or background-audio promise.
if ("mediaSession" in navigator) {
  const media = navigator.mediaSession;
  const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
    ["play", () => window.dispatchEvent(new Event("pure-system-play"))],
    ["pause", () => window.dispatchEvent(new Event("pure-system-pause"))],
    ["previoustrack", () => advance(-1)],
    ["nexttrack", () => advance(1)],
    ["seekbackward", (d) => seek(position.value - (d.seekOffset ?? 10))],
    ["seekforward", (d) => seek(position.value + (d.seekOffset ?? 10))],
    [
      "seekto",
      (d) => {
        if (d.seekTime !== undefined) seek(d.seekTime);
      },
    ],
  ];
  for (const [action, handler] of actions)
    try {
      media.setActionHandler(action, handler);
    } catch {}
  watch(
    [current, playing],
    () => {
      try {
        const t = current.value;
        media.metadata =
          t && typeof MediaMetadata !== "undefined"
            ? new MediaMetadata({
                title: t.title,
                artist: t.artist,
                album: "Pure Music",
              })
            : null;
        media.playbackState = t
          ? playing.value
            ? "playing"
            : "paused"
          : "none";
      } catch {}
    },
    { deep: true },
  );
}
export function draw(
  canvas: HTMLCanvasElement,
  color: () => string,
  mirror: () => HTMLCanvasElement | undefined,
) {
  const ctx = canvas.getContext("2d")!,
    bins = new Uint8Array(2048);
  let last = 0;
  function frame(now: number) {
    if (
      !analyser ||
      canvas.style.visibility === "hidden" ||
      (!playing.value && !activeSounds.value.length)
    ) {
      ctx.clearRect(0, 0, 1200, 140);
      mirror()?.getContext("2d")?.clearRect(0, 0, 1200, 140);
      window.setTimeout(() => requestAnimationFrame(frame), 150);
      return;
    }
    requestAnimationFrame(frame);
    if (now - last < 33 || !analyser || canvas.style.visibility === "hidden")
      return;
    last = now;
    analyser.getByteFrequencyData(bins);
    ctx.clearRect(0, 0, 1200, 140);
    ctx.fillStyle = color();
    let left = 2;
    for (let i = 0; i < 100; i++) {
      const end = Math.max(
        left + 1,
        Math.round(2 * Math.pow(650, (i + 1) / 100)),
      );
      let peak = 0;
      for (; left < end; left++) peak = Math.max(peak, bins[left]);
      const h = peak * 0.51 + 4;
      ctx.fillRect(i * 12, 70 - h / 2, 5, h);
    }
    const replica = mirror();
    if (replica) {
      const copy = replica.getContext("2d");
      copy?.clearRect(0, 0, 1200, 140);
      copy?.drawImage(canvas, 0, 0);
    }
  }
  requestAnimationFrame(frame);
}

// Keep the active deck intact when editing other rows.
export function editQueue(i: number, move: boolean) {
  const track = list.value[i];
  if (!track) return;
  if (move) {
    if (!i) return;
    const activeTrack = current.value;
    list.value.splice(i, 1);
    list.value.splice(i - 1, 0, track);
    index.value = list.value.indexOf(activeTrack);
  } else {
    if (list.value.length === 1) return clear();
    if (track.cover) URL.revokeObjectURL(track.cover);
    list.value.splice(i, 1);
    if (i === index.value) {
      const resume = !decks[active].paused;
      select(Math.min(i, list.value.length - 1));
      if (!resume) {
        version++;
        decks[active].pause();
      }
      return;
    }
    if (i < index.value) index.value--;
  }
  prepare(decks[1 - active], list.value[index.value + 1]);
}
