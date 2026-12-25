import { prefs, timer, wall, view, labels, planRounds } from "./studio";
import {
  level,
  levels,
  mode,
  volume,
  setLevel,
  setTrackLevel,
  loud,
  outputVolume,
  setOutput,
  gentleSwitch,
  consistentVolume,
  clear,
  list,
} from "./player";
import {
  themeId,
  chosen,
  musicWanted,
  backgroundWanted,
  wanted,
  validMix,
  sourceType,
  pauseAll,
  forgetLocal,
  parkLocal,
  resumePending,
  homeMessage,
} from "./session";
import { themes, tracks } from "./collection";
import { upgradeLevels } from "./nature";

// This whitelist never sees a File, track metadata or a blob URL.
export function settings() {
  return {
    version: 4,
    theme: themeId.value,
    scene: prefs.scene,
    portrait: prefs.vertical,
    layers: { ...view.value },
    minutes: prefs.minutes,
    focus: { ...timer },
    rounds: timer.type === 2 ? planRounds.value : 0,
    mix: [...wanted.value],
    playBackground: backgroundWanted.value,
    levels: [...levels.value],
    music: sourceType.value === "library" ? chosen.value : null,
    playMusic: musicWanted.value && sourceType.value === "library",
    volume: volume.value,
    ambient: level.value,
    mode: mode.value,
    output: outputVolume.value,
    gentle: gentleSwitch.value,
    consistent: consistentVolume.value,
  };
}
const integer = (n: unknown, max: number, min = 0) =>
  typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
const gain = (n: unknown) => typeof n === "number" && n >= 0 && n <= 1;
const bool = (b: unknown) => typeof b === "boolean";
function keys(o: object, shape: object) {
  return (
    o &&
    typeof o === "object" &&
    !Array.isArray(o) &&
    Object.keys(o).sort().join("|") === Object.keys(shape).sort().join("|") &&
    Object.keys(shape).every((k) => Object.hasOwn(o, k))
  );
}
export function parseConfig(text: string) {
  if (text.length > 8192) throw Error();
  const raw = JSON.parse(text);
  const shape = settings();
  const legacy = raw?.version === 1 || raw?.version === 2 || raw?.version === 3;
  let migrated = raw;
  if (legacy) {
    const { playBackground, consistent, rounds, ...previous } = shape;
    const { output, gentle, ...first } = previous;
    if (!keys(raw, raw.version === 1 ? first : previous)) throw Error();
    migrated = {
      ...raw,
      ...(raw.version === 1 ? { output: 1, gentle: true } : {}),
      version: 4,
      levels:
        raw.version <= 2 ? upgradeLevels(raw.levels, shape.levels) : raw.levels,
      playBackground: true,
      consistent: true,
      rounds: 0,
    };
  }
  const s = migrated as ReturnType<typeof settings>;
  if (
    !keys(s, shape) ||
    s.version !== 4 ||
    !integer(s.theme, themes.length - 1) ||
    !integer(s.scene, 2) ||
    !bool(s.portrait) ||
    !integer(s.minutes, 180, 1) ||
    !keys(s.layers, shape.layers) ||
    !Object.keys(labels).every((k) =>
      bool(s.layers[k as keyof typeof labels]),
    ) ||
    !integer(s.layers.blur, 25) ||
    !integer(s.layers.light, 130, 30) ||
    typeof s.layers.hue !== "string" ||
    !/^#[0-9a-f]{6}$/i.test(s.layers.hue) ||
    !keys(s.focus, shape.focus) ||
    !integer(s.focus.type, 2) ||
    !integer(s.focus.rest, 60, 1) ||
    !bool(s.focus.remind) ||
    !bool(s.focus.stop) ||
    ![0, 2, 4].includes(s.rounds) ||
    (s.focus.type !== 2 && s.rounds !== 0) ||
    !validMix(s.mix) ||
    !bool(s.playBackground) ||
    !Array.isArray(s.levels) ||
    s.levels.length !== levels.value.length ||
    !s.levels.every(gain) ||
    !(s.music === null || integer(s.music, tracks.length - 1)) ||
    !bool(s.playMusic) ||
    !gain(s.volume) ||
    !gain(s.ambient) ||
    !integer(s.mode, 3) ||
    !gain(s.output) ||
    !bool(s.gentle) ||
    !bool(s.consistent)
  )
    throw Error();
  return s;
}
export function applyConfig(
  s: ReturnType<typeof settings>,
  preserveLocal = false,
) {
  const keepCurrent =
    preserveLocal &&
    s.music === null &&
    sourceType.value === "local" &&
    list.value.length > 0;
  pauseAll();
  if (!keepCurrent) {
    if (preserveLocal && sourceType.value === "local") parkLocal();
    clear();
  }
  if (!preserveLocal) forgetLocal();
  wall();
  themeId.value = s.theme;
  prefs.scene = s.scene;
  prefs.vertical = s.portrait;
  Object.assign(view.value, s.layers);
  prefs.minutes = s.minutes;
  Object.assign(timer, s.focus);
  planRounds.value = s.rounds;
  wanted.value = [...s.mix];
  backgroundWanted.value = s.playBackground;
  s.levels.forEach((v, i) => setTrackLevel(i, v));
  chosen.value = s.music ?? themes[s.theme].track;
  sourceType.value = keepCurrent ? "local" : "library";
  musicWanted.value = s.music !== null && s.playMusic;
  loud(s.volume);
  setLevel(s.ambient);
  mode.value = s.mode;
  setOutput(s.output);
  gentleSwitch.value = s.gentle;
  consistentVolume.value = s.consistent;
  resumePending.value = true;
  homeMessage.value = "已载入配置，点开始试听";
}
export function downloadConfig() {
  const text = JSON.stringify(settings(), null, 2);
  parseConfig(text);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  link.download = "Pure-Music.scene.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
