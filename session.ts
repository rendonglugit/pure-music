import { computed, ref, watch } from "vue";
import { themes, tracks } from "./collection";
import {
  activeSounds,
  level,
  levels,
  setLevel,
  setTrackLevel,
  sound,
  silence,
  playing,
  volume,
  loud,
  mode,
  library,
  current,
  index,
  toggle,
  pauseMusic,
  clear,
  select,
  list,
} from "./player";
import { prefs, view, focus, wall, timer } from "./studio";
export const themeId = ref(0),
  theme = computed(() => themes[themeId.value]);
export const wanted = ref<number[]>([...themes[0].mix]),
  musicWanted = ref(true);
export const chosen = ref(0),
  sourceType = ref<"local" | "library">("library");
export const hasSound = computed(
  () => playing.value || activeSounds.value.length > 0,
);
export const resumePending = ref(true);
export const homeMessage = ref("");
export const storageKey = "pure.session.1";
function remember() {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        theme: themeId.value,
        mix: wanted.value,
        levels: levels.value,
        master: level.value,
        music: volume.value,
        chosen: chosen.value,
        source: sourceType.value,
        mode: mode.value,
        musicWanted: musicWanted.value,
      }),
    );
  } catch {}
}
const valid = (n: number, max: number) =>
  Number.isInteger(n) && n >= 0 && n < max;
const gain = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;
export function validMix(ids: number[]) {
  return (
    Array.isArray(ids) &&
    ids.length <= 3 &&
    new Set(ids).size === ids.length &&
    ids.every((i) => valid(i, levels.value.length))
  );
}
try {
  const s = JSON.parse(localStorage.getItem(storageKey) || "null");
  if (
    s &&
    valid(s.theme, themes.length) &&
    validMix(s.mix) &&
    Array.isArray(s.levels) &&
    s.levels.length === levels.value.length &&
    s.levels.every(gain) &&
    gain(s.master) &&
    gain(s.music)
  ) {
    themeId.value = s.theme;
    wanted.value = s.mix;
    levels.value = s.levels;
    level.value = s.master;
    volume.value = s.music;
    if (valid(s.mode, 4)) mode.value = s.mode;
    if (valid(s.chosen, tracks.length)) chosen.value = s.chosen;
    if (s.source === "local") {
      sourceType.value = "local";
      homeMessage.value = "本地歌单需重新选择文件";
    }
    musicWanted.value = s.musicWanted !== false;
  } else mode.value = 1;
} catch {}
watch(
  [
    themeId,
    wanted,
    levels,
    level,
    volume,
    chosen,
    sourceType,
    mode,
    musicWanted,
  ],
  remember,
  { deep: true },
);
watch(current, (t) => {
  if (t) {
    sourceType.value = t.builtin === undefined ? "local" : "library";
    if (t.builtin !== undefined) chosen.value = t.builtin;
    homeMessage.value = "";
  }
});
watch(playing, (on) => {
  if (on) {
    musicWanted.value = true;
    resumePending.value = false;
  }
});
export function background(i: number) {
  if (resumePending.value && !playing.value) musicWanted.value = false;
  resumePending.value = false;
  if (i < 0) silence();
  else sound(i);
  wanted.value = [...activeSounds.value];
}
export function musicOnly() {
  if (playing.value) {
    pauseMusic();
    musicWanted.value = false;
    return;
  }
  if (current.value) toggle();
  else {
    sourceType.value = "library";
    library(chosen.value);
  }
  musicWanted.value = true;
  resumePending.value = false;
}
export function pickTrack(i: number) {
  sourceType.value = "library";
  chosen.value = i;
  musicWanted.value = true;
  resumePending.value = false;
  if (current.value?.builtin === undefined && list.value.length) parkLocal();
  library(i);
}
// Keep local File references in this tab only. Album art is parsed again after switching back.
const parked = ref<File[]>([]);
export const localTracks = computed(() => parked.value);
function parkLocal() {
  parked.value = list.value.flatMap((t) => (t.file ? [t.file] : []));
}
export function forgetLocal() {
  parked.value = [];
}
export function pauseAll() {
  if (hasSound.value) {
    musicWanted.value = playing.value;
    wanted.value = [...activeSounds.value];
  }
  pauseMusic();
  silence();
  resumePending.value = true;
}
export function startAll() {
  if (hasSound.value) {
    pauseAll();
    return;
  }
  if (musicWanted.value || !wanted.value.length) {
    if (current.value) toggle();
    else if (sourceType.value === "library") library(chosen.value);
    else homeMessage.value = "请在音乐中重新导入本地歌单，或点选内置曲目";
  }
  for (const i of wanted.value) sound(i);
  resumePending.value = false;
}
export function visual(i: number) {
  themeId.value = i;
  const t = theme.value;
  prefs.scene = t.template;
  const v = view.value;
  Object.assign(v, {
    art: true,
    song: true,
    disc: t.template === 0,
    clock: !!t.minutes,
    wave: t.template !== 1,
    progress: t.template === 0,
    detail: true,
    motion: true,
    light: 100,
    blur: 0,
    hue: t.hue,
  });
}
export function launch(i: number) {
  visual(i);
  const t = theme.value;
  silence();
  setLevel(0.36);
  for (const id of t.mix) {
    setTrackLevel(id, 0.66);
    sound(id);
  }
  wanted.value = [...t.mix];
  mode.value = 1;
  pickTrack(t.track);
  wall();
  view.value.clock = !!t.minutes;
  if (t.minutes) {
    timer.type = 0;
    timer.stop = false;
    prefs.minutes = t.minutes;
    focus(true);
  }
}
export function restoreDefaults() {
  pauseAll();
  clear();
  forgetLocal();
  wall();
  visual(0);
  prefs.minutes = 25;
  prefs.vertical = innerWidth < innerHeight;
  sourceType.value = "library";
  chosen.value = 0;
  mode.value = 1;
  musicWanted.value = true;
  wanted.value = [2];
  levels.value.forEach((_, i) => setTrackLevel(i, 0.78));
  setLevel(0.42);
  loud(0.75);
  homeMessage.value = "";
}
