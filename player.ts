import { computed, reactive, ref, watch } from "vue";
import { tracks, trackArtist, groupOf, measuredGain } from "./collection";
import { parseBlob } from "music-metadata";
import { sounds } from "./nature";
import { Soundscape } from "./soundscape";
import { locked, recordMode, sleepLevel } from "./studio";
export const outputVolume = ref(1),
  gentleSwitch = ref(true),
  consistentVolume = ref(true);
try {
  const s = JSON.parse(localStorage.getItem("pure.audio.2") || "null");
  if (s && Number.isFinite(s.output) && s.output >= 0 && s.output <= 1)
    outputVolume.value = s.output;
  if (typeof s?.gentle === "boolean") gentleSwitch.value = s.gentle;
  if (typeof s?.consistent === "boolean") consistentVolume.value = s.consistent;
} catch {}
watch([outputVolume, gentleSwitch, consistentVolume], () => {
  try {
    localStorage.setItem(
      "pure.audio.2",
      JSON.stringify({
        output: outputVolume.value,
        gentle: gentleSwitch.value,
        consistent: consistentVolume.value,
      }),
    );
  } catch {}
});
export const mode = ref(0),
  level = ref(0.42),
  levels = ref(sounds.map(() => 0.78)),
  activeSounds = ref<number[]>([]);
const streams = new Map<number, Soundscape>();
export const streamStates = reactive(
  new Map<number, "preparing" | "evolving" | "loop">(),
);
let ambient: GainNode;
const retiring = new Set<Soundscape>();
export const soundscapeMode = ref<"preparing" | "evolving" | "loop">(
  "preparing",
);
function syncSoundscapeMode() {
  const states = [...streamStates.values()];
  soundscapeMode.value = states.includes("loop")
    ? "loop"
    : states.length && states.every((s) => s === "evolving")
      ? "evolving"
      : "preparing";
}
export function setLevel(value: number) {
  level.value = value;
  ambient?.gain.setTargetAtTime(value, context.currentTime, 0.045);
}
export function setTrackLevel(id: number, value: number) {
  levels.value[id] = value;
  streams.get(id)?.mix.gain.setTargetAtTime(value, context.currentTime, 0.045);
}
export function stopSound(id: number, immediate = false) {
  const stream = streams.get(id);
  if (!stream) return;
  streams.delete(id);
  streamStates.delete(id);
  syncSoundscapeMode();
  activeSounds.value = [...streams.keys()];
  retiring.add(stream);
  stream.stop(immediate, () => retiring.delete(stream));
  while (retiring.size > 3) {
    const old = retiring.values().next().value!;
    retiring.delete(old);
    old.dispose();
  }
}
export function silence(immediate = false) {
  for (const id of streams.keys()) stopSound(id, immediate);
  if (immediate) {
    for (const stream of retiring) stream.dispose();
    retiring.clear();
  }
}
export function startSound(id: number) {
  if (streams.has(id)) return;
  if (
    streams.size >= 3 ||
    !Number.isInteger(id) ||
    id < 0 ||
    id >= sounds.length
  )
    return;
  try {
    start();
    const stream = new Soundscape(
      context,
      id,
      ambient,
      levels.value[id],
      (state) => {
        if (streams.get(id) !== stream) return;
        if (state === "failed") {
          stopSound(id, true);
          error.value = "背景音无法加载，请减少混音后重试";
        } else {
          streamStates.set(id, state);
          syncSoundscapeMode();
        }
      },
    );
    streams.set(id, stream);
    streamStates.set(id, "preparing");
    syncSoundscapeMode();
    activeSounds.value = [...streams.keys()];
    stream.begin();
  } catch {
    error.value = "当前浏览器无法启动背景音";
  }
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
  starting = ref(false),
  position = ref(0),
  duration = ref(0),
  volume = ref(0.75),
  error = ref("");
let context: AudioContext,
  analyser: AnalyserNode,
  master: GainNode,
  outputGain: GainNode,
  sleepGain: GainNode,
  limiter: DynamicsCompressorNode;
const decks = [new Audio(), new Audio()];
const deckGains = new Map<HTMLAudioElement, GainNode>();
const prepared = new Map<HTMLAudioElement, Track>();
const matchGains = new Map<HTMLAudioElement, GainNode>();
function matchLevel(t?: Track) {
  return consistentVolume.value && t?.builtin !== undefined
    ? measuredGain(t.builtin)
    : 1;
}
watch(consistentVolume, () => {
  if (!context) return;
  for (const a of decks)
    matchGains
      .get(a)
      ?.gain.setTargetAtTime(
        matchLevel(prepared.get(a)),
        context.currentTime,
        0.08,
      );
});
const fadeTimers = new Map<HTMLAudioElement, number>();
const canFade = () => gentleSwitch.value && !locked.value && !recordMode.value;
const softCut = () => gentleSwitch.value && !canFade();
let tailFade: HTMLAudioElement | undefined;
let outgoing: HTMLAudioElement | undefined;
let reminder: OscillatorNode | undefined;
function finishOutgoing(preload = true) {
  const old = outgoing;
  outgoing = undefined;
  if (!old) return;
  cancelFade(old);
  deckLevel(old, 0);
  prepare(old, preload ? list.value[index.value + 1] : undefined);
}
watch(
  [locked, recordMode, gentleSwitch],
  () => {
    if (locked.value || recordMode.value) {
      if (reminder) {
        reminder.stop();
        reminder = undefined;
      }
    }
    if (!canFade()) {
      finishOutgoing();
      tailFade = undefined;
      deckLevel(decks[active], 1);
    } else if (tailFade) {
      deckLevel(tailFade, 1);
      tailFade = undefined;
    }
  },
  { flush: "sync" },
);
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
  if (tailFade === a) tailFade = undefined;
  a.pause();
  if (t) prepared.set(a, t);
  else prepared.delete(a);
  // Reset gain only after the previous media has paused; the outgoing deck retains its own gain.
  const matched = matchGains.get(a)?.gain;
  if (matched) {
    matched.cancelScheduledValues(context.currentTime);
    matched.setValueAtTime(matchLevel(t), context.currentTime);
  }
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
    sleepGain = context.createGain();
    sleepGain.gain.value = sleepLevel.value;
    limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 4;
    limiter.ratio.value = 18;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.17;
    ambient.connect(sleepGain);
    master
      .connect(sleepGain)
      .connect(limiter)
      .connect(outputGain)
      .connect(analyser)
      .connect(context.destination);
    decks.forEach((a) => {
      const g = context.createGain();
      deckGains.set(a, g);
      const matched = context.createGain();
      matched.gain.value = matchLevel(prepared.get(a));
      matchGains.set(a, matched);
      context
        .createMediaElementSource(a)
        .connect(g)
        .connect(matched)
        .connect(master);
    });
  }
  void context.resume().catch(() => {
    error.value = "声音无法启动，请再次点击播放";
  });
}
// Timer reminders pass through the same limiter and global output gain.
window.addEventListener("pure-timer-ready", () => {
  try {
    start();
  } catch {
    /* A timer can run without audio support. */
  }
});
window.addEventListener("pure-timer-reminder", () => {
  if (
    !context ||
    context.state !== "running" ||
    locked.value ||
    recordMode.value ||
    !outputVolume.value
  )
    return;
  const tone = context.createOscillator(),
    gain = context.createGain();
  tone.frequency.value = 588;
  gain.gain.setValueAtTime(0.035, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.8);
  tone.connect(gain).connect(limiter);
  if (reminder) reminder.stop();
  reminder = tone;
  tone.onended = () => {
    if (reminder === tone) reminder = undefined;
    tone.disconnect();
    gain.disconnect();
  };
  tone.start();
  tone.stop(context.currentTime + 0.9);
});
watch(
  sleepLevel,
  (value) => {
    if (sleepGain)
      sleepGain.gain.setTargetAtTime(value, context.currentTime, 0.15);
  },
  { flush: "post" },
);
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
export function mixReading() {
  if (!analyser) return { peak: -Infinity, rms: -Infinity };
  analyser.getFloatTimeDomainData(meterBuffer);
  let peak = 0,
    energy = 0;
  for (const sample of meterBuffer) {
    peak = Math.max(peak, Math.abs(sample));
    energy += sample * sample;
  }
  const rms = Math.sqrt(energy / meterBuffer.length);
  return {
    peak: peak > 0 ? 20 * Math.log10(peak) : -Infinity,
    rms: rms > 0 ? 20 * Math.log10(rms) : -Infinity,
  };
}
export function seek(t: number) {
  if (tailFade) {
    deckLevel(tailFade, 1, 0.15);
    tailFade = undefined;
  }
  if (duration.value)
    decks[active].currentTime = Math.max(0, Math.min(duration.value, t));
}
export function library(i: number) {
  const group = groupOf(i);
  const target = group.indexOf(i);
  if (target < 0) return;
  if (
    list.value.length === group.length &&
    list.value.every((t, j) => t.builtin === group[j])
  ) {
    if (index.value !== target || !playing.value) select(target);
    return;
  }
  if (current.value?.builtin === undefined) clear();
  list.value = group.map((builtin) => ({
    title: tracks[builtin].title,
    artist: trackArtist(builtin),
    builtin,
  }));
  select(target);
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
  else if (!outgoing) prepare(decks[1 - active], list.value[index.value + 1]);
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
  try {
    start();
  } catch {
    error.value = "当前浏览器无法启动声音";
    return;
  }
  starting.value = true;
  const token = ++version;
  const a = decks[active];
  if (a.paused) deckLevel(a, gentleSwitch.value ? 0 : 1);
  try {
    await a.play();
  } catch (e) {
    if (token !== version || !current.value) return;
    starting.value = false;
    finishOutgoing();
    if (e instanceof DOMException && e.name === "NotAllowedError") {
      error.value = "请点击播放以允许音频";
      return;
    }
    current.value.bad = true;
    error.value = "无法播放 · " + current.value.title;
    advance(1, true);
  } finally {
    if (token === version) starting.value = false;
  }
}
export function pauseMusic() {
  version++;
  starting.value = false;
  tailFade = undefined;
  finishOutgoing(false);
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
  finishOutgoing(false);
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
    const left = a.duration - a.currentTime;
    if (
      softCut() &&
      a === decks[active] &&
      playing.value &&
      !a.paused &&
      Number.isFinite(left) &&
      left > 0 &&
      left <= 0.7 &&
      tailFade !== a
    ) {
      tailFade = a;
      deckLevel(a, 0, left);
    } else if (tailFade === a && left > 0.8) {
      tailFade = undefined;
      deckLevel(a, 1, 0.15);
    }
    // Overlap only in listening mode; keep exact ended-driven cue boundaries in recordings.
    if (
      canFade() &&
      playing.value &&
      a === decks[active] &&
      !a.paused &&
      Number.isFinite(a.duration) &&
      a.duration > 3 &&
      a.duration - a.currentTime < 1.25 &&
      (mode.value !== 0 || index.value < list.value.length - 1)
    )
      advance(1, true);
  };
  a.onplaying = () => {
    if (a.paused || a !== decks[active]) return;
    if (outgoing) {
      const previous = outgoing;
      if (canFade()) {
        cancelFade(previous);
        deckLevel(previous, 0, 1.05);
        fadeTimers.set(
          previous,
          window.setTimeout(() => {
            if (outgoing === previous) finishOutgoing();
          }, 1100),
        );
      } else finishOutgoing();
    }
    tailFade = undefined;
    deckLevel(a, 1, canFade() ? 1.05 : softCut() ? 0.38 : 0);
    starting.value = false;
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
    // Keep the old deck until the successor really starts, or stop it on timeout.
    outgoing = old;
    fadeTimers.set(
      old,
      window.setTimeout(() => {
        if (outgoing === old) finishOutgoing();
      }, 3000),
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
  starting.value = false;
  finishOutgoing(false);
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
        starting.value = false;
        decks[active].pause();
      }
      return;
    }
    if (i < index.value) index.value--;
  }
  if (!outgoing) prepare(decks[1 - active], list.value[index.value + 1]);
}
