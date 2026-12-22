import { prefs, timer, wall, view, labels } from "./studio";
import {
  level,
  levels,
  mode,
  volume,
  setLevel,
  setTrackLevel,
  loud,
  clear,
} from "./player";
import {
  themeId,
  chosen,
  musicWanted,
  wanted,
  validMix,
  sourceType,
  pauseAll,
  forgetLocal,
  resumePending,
  homeMessage,
} from "./session";
import { themes, tracks } from "./collection";

// This whitelist never sees a File, track metadata or a blob URL.
export function settings() {
  return {
    version: 1,
    theme: themeId.value,
    scene: prefs.scene,
    portrait: prefs.vertical,
    layers: { ...view.value },
    minutes: prefs.minutes,
    focus: { ...timer },
    mix: [...wanted.value],
    levels: [...levels.value],
    music: sourceType.value === "library" ? chosen.value : null,
    playMusic: musicWanted.value && sourceType.value === "library",
    volume: volume.value,
    ambient: level.value,
    mode: mode.value,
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
  const s = JSON.parse(text) as ReturnType<typeof settings>;
  const shape = settings();
  if (
    !keys(s, shape) ||
    s.version !== 1 ||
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
    !validMix(s.mix) ||
    !Array.isArray(s.levels) ||
    s.levels.length !== levels.value.length ||
    !s.levels.every(gain) ||
    !(s.music === null || integer(s.music, tracks.length - 1)) ||
    !bool(s.playMusic) ||
    !gain(s.volume) ||
    !gain(s.ambient) ||
    !integer(s.mode, 3)
  )
    throw Error();
  return s;
}
export function applyConfig(s: ReturnType<typeof settings>) {
  pauseAll();
  clear();
  forgetLocal();
  wall();
  themeId.value = s.theme;
  prefs.scene = s.scene;
  prefs.vertical = s.portrait;
  Object.assign(view.value, s.layers);
  prefs.minutes = s.minutes;
  Object.assign(timer, s.focus);
  wanted.value = s.mix;
  s.levels.forEach((v, i) => setTrackLevel(i, v));
  chosen.value = s.music ?? themes[s.theme].track;
  sourceType.value = "library";
  musicWanted.value = s.music !== null && s.playMusic;
  loud(s.volume);
  setLevel(s.ambient);
  mode.value = s.mode;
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
