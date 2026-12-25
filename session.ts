import { computed, ref, watch } from "vue";
import { themes, tracks } from "./collection";
import { upgradeLevels, sounds } from "./nature";
import {
  activeSounds,
  level,
  levels,
  setLevel,
  setTrackLevel,
  startSound,
  stopSound,
  silence,
  playing,
  error,
  starting,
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
  setOutput,
  gentleSwitch,
  consistentVolume,
  advance,
  seek,
  position,
} from "./player";
import { prefs, view, focus, wall, timer, remaining } from "./studio";
const defaultTheme = 1; // New visitors see the signature rainy study; existing preferences are restored below.
export const themeId = ref(defaultTheme),
  theme = computed(() => themes[themeId.value]);
export const wanted = ref<number[]>([...themes[defaultTheme].mix]),
  musicWanted = ref(true),
  backgroundWanted = ref(true);
export const chosen = ref(themes[defaultTheme].track),
  sourceType = ref<"local" | "library">("library");
export const hasSound = computed(
  () => starting.value || playing.value || activeSounds.value.length > 0,
);
export const resumePending = ref(true);
export const hasSavedSession = ref(false);
export const homeMessage = ref("");
export const storageKey = "pure.session.1";
type SceneView = (typeof prefs.views)[number];
const sceneViews = new Map<number, { template: number; layers: SceneView }>();
export const recentScenes = ref<number[]>([]);
export const starredScenes = ref<number[]>([]);
const visualKey = "pure.scenes.2";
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
        backgroundWanted: backgroundWanted.value,
      }),
    );
  } catch {}
}
const valid = (n: number, max: number) =>
  Number.isInteger(n) && n >= 0 && n < max;
const gain = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;
function sceneIds(x: unknown): number[] {
  return Array.isArray(x)
    ? [...new Set(x.filter((i) => valid(i, themes.length)))].slice(
        0,
        themes.length,
      )
    : [];
}
try {
  const data = JSON.parse(localStorage.getItem(visualKey) || "null");
  if (data) {
    recentScenes.value = sceneIds(data.recent);
    starredScenes.value = sceneIds(data.stars);
    for (const row of data.views ?? []) {
      if (
        !Array.isArray(row) ||
        !valid(row[0], themes.length) ||
        !valid(row[1]?.template, 3)
      )
        continue;
      const layers = row[1]?.layers,
        sample = prefs.views[0];
      if (
        layers &&
        Object.keys(sample).every(
          (k) => typeof layers[k] === typeof sample[k as keyof SceneView],
        ) &&
        Number.isFinite(layers.light) &&
        Number.isFinite(layers.blur) &&
        /^#[0-9a-f]{6}$/i.test(layers.hue)
      ) {
        const clean = { ...sample };
        for (const k of Object.keys(sample) as (keyof SceneView)[])
          if (typeof sample[k] === "boolean")
            (clean as Record<string, unknown>)[k] = layers[k];
        clean.light = Math.max(30, Math.min(130, layers.light));
        clean.blur = Math.max(0, Math.min(25, layers.blur));
        clean.hue = layers.hue;
        sceneViews.set(row[0], { template: row[1].template, layers: clean });
      }
    }
  }
} catch {}
function rememberVisual() {
  sceneViews.set(themeId.value, {
    template: prefs.scene,
    layers: { ...view.value },
  });
  try {
    localStorage.setItem(
      visualKey,
      JSON.stringify({
        recent: recentScenes.value,
        stars: starredScenes.value,
        views: [...sceneViews],
      }),
    );
  } catch {}
}
watch([themeId, view, recentScenes, starredScenes], rememberVisual, {
  deep: true,
  flush: "post",
});
export function starScene(i: number) {
  starredScenes.value = starredScenes.value.includes(i)
    ? starredScenes.value.filter((n) => n !== i)
    : [...starredScenes.value, i];
}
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
  if (s) s.levels = upgradeLevels(s.levels, levels.value);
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
    hasSavedSession.value = true;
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
    backgroundWanted.value = s.backgroundWanted !== false;
  }
} catch {}
if (!hasSavedSession.value) {
  mode.value = 1;
  prefs.scene = themes[defaultTheme].template;
  view.value.hue = themes[defaultTheme].hue;
  view.value.clock = false; // A first-use preview is silent and has no running timer.
}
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
    backgroundWanted,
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
// Selection, independent channel intent, and actual playback are separate.
function syncBackground() {
  if (resumePending.value || !backgroundWanted.value) {
    silence();
    return;
  }
  for (const id of [...activeSounds.value])
    if (!wanted.value.includes(id)) stopSound(id);
  for (const id of wanted.value)
    if (!activeSounds.value.includes(id)) startSound(id);
}
watch([starting, playing], ([loading, on]) => {
  if (loading || on) {
    musicWanted.value = true;
    resumePending.value = false;
    syncBackground();
  }
});
export function background(i: number) {
  if (i < 0) wanted.value = [];
  else if (wanted.value.includes(i))
    wanted.value = wanted.value.filter((id) => id !== i);
  else if (wanted.value.length < 3 && valid(i, levels.value.length)) {
    wanted.value = [...wanted.value, i];
    // A deliberate addition while a listening session is live enables the mix,
    // including after the last active layer was removed. A globally paused page
    // stays silent until the user starts a channel.
    backgroundWanted.value = true;
  }
  if (playing.value || starting.value) resumePending.value = false;
  syncBackground();
}
function ensureBackgroundSelection() {
  if (!wanted.value.length)
    wanted.value = theme.value.mix.length ? [...theme.value.mix] : [2];
}
export function toggleBackground() {
  if (activeSounds.value.length) {
    backgroundWanted.value = false;
    silence();
    return;
  }
  // Starting the background channel is independent: don't start/restart music.
  if (resumePending.value && !playing.value && !starting.value)
    musicWanted.value = false;
  ensureBackgroundSelection();
  backgroundWanted.value = true;
  resumePending.value = false;
  syncBackground();
  homeMessage.value = "";
}
export function retryBackground() {
  backgroundWanted.value = true;
  resumePending.value = false;
  syncBackground();
}
export function ambientOnly() {
  pauseMusic();
  musicWanted.value = false;
  backgroundWanted.value = true;
  resumePending.value = false;
  ensureBackgroundSelection();
  syncBackground();
  homeMessage.value = "";
}
export function musicOnly() {
  if (playing.value || starting.value) {
    pauseMusic();
    musicWanted.value = false;
    return;
  }
  if (!current.value && sourceType.value === "local") {
    error.value = "请重新导入本地歌单，或在歌单中选择内置音乐";
    return;
  }
  musicWanted.value = true;
  resumePending.value = false;
  if (current.value) toggle();
  else {
    sourceType.value = "library";
    library(chosen.value);
  }
  syncBackground();
}
export function pickTrack(i: number) {
  sourceType.value = "library";
  chosen.value = i;
  musicWanted.value = true;
  resumePending.value = false;
  if (current.value?.builtin === undefined && list.value.length) parkLocal();
  library(i);
  syncBackground();
}
// Keep local File references in this tab only. Album art is parsed again after switching back.
const parked = ref<File[]>([]);
export const localTracks = computed(() => parked.value);
export function parkLocal() {
  parked.value = list.value.flatMap((t) => (t.file ? [t.file] : []));
}
export function forgetLocal() {
  parked.value = [];
}
export function pauseAll(immediate = false) {
  // Pause is not a mutation of the chosen sources, mute preference or playlist.
  resumePending.value = true;
  pauseMusic();
  silence(immediate);
}
export function startAll() {
  if (hasSound.value) {
    pauseAll();
    return;
  }
  resumePending.value = false;
  if (musicWanted.value) {
    if (current.value) toggle();
    else if (sourceType.value === "library") library(chosen.value);
    else homeMessage.value = "请在音乐中重新导入本地歌单，或点选内置曲目";
  }
  syncBackground();
  if (activeSounds.value.length && sourceType.value !== "local")
    homeMessage.value = "";
  if (!musicWanted.value && (!backgroundWanted.value || !wanted.value.length)) {
    resumePending.value = true;
    homeMessage.value = "请在音乐或背景音面板开启声音";
  }
}
window.addEventListener("pure-system-play", () => {
  if (!hasSound.value) startAll();
});
window.addEventListener("pure-system-pause", () => pauseAll());
// System controls follow the listening session, including background-only use.
// A redundant play request is not an instruction to enable a disabled channel.
if ("mediaSession" in navigator) {
  const media = navigator.mediaSession;
  const set = (
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ) => {
    try {
      media.setActionHandler(action, handler);
    } catch {}
  };
  set("play", () => window.dispatchEvent(new Event("pure-system-play")));
  set("pause", () => window.dispatchEvent(new Event("pure-system-pause")));
  const musicActions: [MediaSessionAction, MediaSessionActionHandler][] = [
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
  let activated = false;
  let controls: boolean | undefined;
  watch(
    [
      current,
      playing,
      starting,
      activeSounds,
      musicWanted,
      backgroundWanted,
      wanted,
    ],
    () => {
      if (hasSound.value) activated = true;
      const useMusic =
        !!current.value &&
        (playing.value ||
          starting.value ||
          (!hasSound.value && musicWanted.value));
      const bgIds = activeSounds.value.length
        ? activeSounds.value
        : activated && backgroundWanted.value
          ? wanted.value
          : [];
      const metadata = useMusic
        ? {
            title: current.value!.title,
            artist: current.value!.artist,
            album: "Pure Music",
          }
        : bgIds.length
          ? {
              title: bgIds.map((i) => sounds[i]).join(" · "),
              artist: "声音空间",
              album: "Pure Music",
            }
          : null;
      if (controls !== useMusic) {
        controls = useMusic;
        for (const [action, handler] of musicActions)
          set(action, useMusic ? handler : null);
      }
      try {
        if (typeof MediaMetadata !== "undefined")
          media.metadata = metadata ? new MediaMetadata(metadata) : null;
        media.playbackState = hasSound.value
          ? "playing"
          : metadata
            ? "paused"
            : "none";
      } catch {}
    },
    { deep: true, immediate: true },
  );
}
export function visual(i: number, reset = false) {
  if (!valid(i, themes.length)) return;
  recentScenes.value = [i, ...recentScenes.value.filter((n) => n !== i)].slice(
    0,
    themes.length,
  );
  if (i === themeId.value && !reset) return;
  rememberVisual();
  const previous = { ...view.value };
  themeId.value = i;
  const t = theme.value;
  const saved = !reset ? sceneViews.get(i) : undefined;
  prefs.scene = saved?.template ?? t.template;
  const v = view.value;
  Object.assign(
    v,
    saved?.layers ?? {
      art: true,
      song: reset ? true : previous.song,
      disc: t.template === 0,
      clock: !!t.minutes,
      wave: reset ? t.template !== 1 : previous.wave,
      progress: reset ? t.template === 0 : previous.progress,
      detail: reset ? true : previous.detail,
      motion: reset ? true : previous.motion,
      light: reset ? 100 : previous.light,
      blur: reset ? 0 : previous.blur,
      hue: t.hue,
    },
  );
  if (!reset && remaining.value !== null) v.clock = true;
}
// Curated gentle mixes. Applying is explicit, keeps imported music in the tab,
// and uses only the procedural background layers.
export const studyPresets = [
  {
    name: "雨夜专注",
    scene: 1,
    minutes: 50,
    mix: [11, 9],
    gains: [0.8, 0.42],
    master: 0.4,
    desc: "窗边细雨 · 粉红噪声",
  },
  {
    name: "湖畔阅读",
    scene: 0,
    minutes: 60,
    mix: [2, 13],
    gains: [0.72, 0.48],
    master: 0.4,
    desc: "溪流 · 山间风声",
  },
  {
    name: "星夜深读",
    scene: 5,
    minutes: 120,
    mix: [4, 10],
    gains: [0.36, 0.55],
    master: 0.34,
    desc: "远处虫鸣 · 棕噪声",
  },
];
export const mixPresets = [
  { name: "细雨阅读", mix: [11, 9], gains: [0.8, 0.42], master: 0.4 },
  { name: "森林清醒", mix: [2, 13], gains: [0.72, 0.48], master: 0.4 },
  { name: "海边放松", mix: [12, 10], gains: [0.75, 0.3], master: 0.39 },
  { name: "深夜安静", mix: [4, 10], gains: [0.36, 0.55], master: 0.34 },
];
export function applyMixPreset(i: number) {
  const preset = mixPresets[i];
  if (!preset) return;
  wanted.value = [...preset.mix];
  backgroundWanted.value = true;
  setLevel(preset.master);
  preset.mix.forEach((id, n) => setTrackLevel(id, preset.gains[n]));
  if (playing.value || starting.value) resumePending.value = false;
  syncBackground();
}
export function startStudyPreset(i: number, minutes?: number) {
  const preset = studyPresets[i];
  if (!preset) return;
  pauseMusic();
  visual(preset.scene, true);
  view.value.clock = true;
  view.value.wave = false;
  musicWanted.value = false;
  backgroundWanted.value = true;
  resumePending.value = false;
  setLevel(preset.master);
  preset.mix.forEach((id, n) => setTrackLevel(id, preset.gains[n]));
  wanted.value = [...preset.mix];
  syncBackground();
  wall();
  timer.type = 0;
  timer.stop = false;
  timer.remind = false;
  prefs.minutes = minutes ?? preset.minutes;
  focus(true);
  homeMessage.value = "";
}
// A deliberate, timer-free calm space, using the same three-layer engine.
// Keep the imported local playlist in the tab and respect the master volume.
export function startQuietBackground() {
  const preset = mixPresets[1];
  pauseMusic();
  visual(2, true);
  view.value.clock = false;
  view.value.wave = false;
  musicWanted.value = false;
  backgroundWanted.value = true;
  resumePending.value = false;
  setLevel(preset.master);
  preset.mix.forEach((id, n) => setTrackLevel(id, preset.gains[n]));
  wanted.value = [...preset.mix];
  syncBackground();
  wall();
  timer.type = 0;
  timer.stop = false;
  timer.remind = false;
  // wall() shows the clock by default; this preset deliberately has no timer.
  view.value.clock = false;
  homeMessage.value = "";
}
export function launch(i: number) {
  visual(i, true);
  const t = theme.value;
  backgroundWanted.value = true;
  resumePending.value = false;
  setLevel(0.36);
  for (const id of t.mix) setTrackLevel(id, 0.66);
  wanted.value = [...t.mix];
  syncBackground();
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
  sceneViews.clear();
  visual(defaultTheme, true);
  view.value.clock = false;
  sceneViews.clear();
  prefs.minutes = 25;
  prefs.vertical = innerWidth < innerHeight;
  sourceType.value = "library";
  chosen.value = themes[defaultTheme].track;
  mode.value = 1;
  musicWanted.value = true;
  backgroundWanted.value = true;
  wanted.value = [...themes[defaultTheme].mix];
  levels.value.forEach((_, i) => setTrackLevel(i, 0.78));
  setLevel(0.42);
  loud(0.75);
  setOutput(1);
  gentleSwitch.value = true;
  consistentVolume.value = true;
  homeMessage.value = "";
}
