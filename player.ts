import { computed, ref } from "vue";
import { tracks, artist } from "./collection";
import { parseBlob } from "music-metadata";
import { landscapeAudio, sounds } from "./nature";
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
let context: AudioContext, analyser: AnalyserNode, master: GainNode;
const decks = [new Audio(), new Audio()];
let active = 0,
  version = 0;
function prepare(a: HTMLAudioElement, t?: Track) {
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
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 4;
    limiter.ratio.value = 18;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.17;
    ambient.connect(limiter);
    master.connect(limiter).connect(analyser).connect(context.destination);
    decks.forEach((a) => context.createMediaElementSource(a).connect(master));
  }
  void context.resume();
}
export function loud(v: number) {
  volume.value = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = volume.value;
}
export function seek(t: number) {
  if (duration.value)
    decks[active].currentTime = Math.max(0, Math.min(duration.value, t));
}
export function library(i: number) {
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
  decks[active].pause();
  playing.value = false;
}
export function toggle() {
  if (!current.value) return;
  if (decks[active].paused) void play();
  else {
    version++;
    decks[active].pause();
  }
}
export const playId = ref(0);
export function select(i: number) {
  const t = list.value[i];
  if (!t) return;
  version++;
  playId.value++;
  const old = decks[active];
  old.pause();
  old.ontimeupdate =
    old.onended =
    old.onplaying =
    old.onpause =
    old.ondurationchange =
      null;
  const preloaded = i === index.value + 1 && !!decks[1 - active].src;
  active = 1 - active;
  const a = decks[active];
  if (!preloaded) prepare(a, t);
  index.value = i;
  playing.value = false;
  position.value = 0;
  duration.value = a.duration || 0;
  a.ondurationchange = () => (duration.value = a.duration || 0);
  a.ontimeupdate = () => (position.value = a.currentTime);
  a.onplaying = () => {
    if (a.paused || a !== decks[active]) return;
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
  prepare(old, list.value[i + 1]);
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
