import { computed, ref } from "vue";
import { parseBlob } from "music-metadata";
type Track = {
  file: File;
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
  error = ref(""),
  repeat = ref(false);
let context: AudioContext, analyser: AnalyserNode, master: GainNode;
const decks = [new Audio(), new Audio()];
let active = 0,
  version = 0;
function prepare(a: HTMLAudioElement, t?: Track) {
  if (a.src) URL.revokeObjectURL(a.src);
  a.removeAttribute("src");
  if (t) a.src = URL.createObjectURL(t.file);
  a.load();
}
function start() {
  if (!context) {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 4096;
    master = context.createGain();
    master.gain.value = volume.value;
    analyser.connect(master).connect(context.destination);
    decks.forEach((a) => context.createMediaElementSource(a).connect(analyser));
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
export function add(files: File[]) {
  if (!files.length) return;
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
        const { common } = await parseBlob(t.file, { duration: false });
        if (!list.value.includes(t)) return;
        if (common.title?.trim() && !t.edited) t.title = common.title;
        if (common.artist) t.artist = common.artist;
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
export function toggle() {
  if (!current.value) return;
  if (decks[active].paused) void play();
  else {
    version++;
    decks[active].pause();
  }
}
export function select(i: number) {
  const t = list.value[i];
  if (!t) return;
  version++;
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
    playing.value = true;
    t.bad = false;
  };
  a.onpause = () => (playing.value = false);
  a.onended = () => advance(1, true);
  prepare(old, list.value[i + 1]);
  void play();
}
export function advance(dir: number, auto = false) {
  const n = list.value.length;
  for (let k = 1; k <= n; k++) {
    const i = index.value + k * dir;
    if (auto && !repeat.value && i >= n) break;
    const j = (i + n) % n;
    if (!list.value[j].bad) return select(j);
  }
  playing.value = false;
}
export function clear() {
  version++;
  for (const a of decks) {
    a.pause();
    prepare(a);
  }
  for (const t of list.value) if (t.cover) URL.revokeObjectURL(t.cover);
  list.value = [];
  index.value = position.value = duration.value = 0;
  playing.value = false;
  error.value = "";
}
export function draw(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!,
    bins = new Uint8Array(2048);
  let last = 0;
  function frame(now: number) {
    requestAnimationFrame(frame);
    if (now - last < 33 || !analyser || canvas.style.visibility === "hidden")
      return;
    last = now;
    analyser.getByteFrequencyData(bins);
    ctx.clearRect(0, 0, 1200, 140);
    ctx.fillStyle = "#855039";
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
  }
  requestAnimationFrame(frame);
}
