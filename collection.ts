import tracks from "./catalog.json";
export { tracks };
import levels from "./music-levels.generated.json";
type MusicMeasurement = {
  lufs: number;
  truePeak: number;
  gainDb: number;
  bytes: number;
};
const measured = levels as Record<string, MusicMeasurement>;
export const trackArtist = (i: number) => tracks[i]?.artist || "";
export const isOriginal = (i: number) => tracks[i]?.kind === "original";
export const trackGroups = [
  {
    label: "学习长听 · 原创合成",
    indices: tracks.flatMap((t, i) => (t.kind === "original" ? [i] : [])),
  },
  {
    label: "精选录音 · Kevin MacLeod",
    indices: tracks.flatMap((t, i) => (t.kind === "licensed" ? [i] : [])),
  },
];
export const groupOf = (i: number) =>
  trackGroups.find((g) => g.indices.includes(i))?.indices || [];
export const measuredGain = (i: number) => {
  const db = measured[tracks[i]?.id]?.gainDb;
  return Number.isFinite(db) ? 10 ** (db / 20) : 1;
};
export const librarySize = Object.values(measured).reduce(
  (total, m) => total + m.bytes,
  0,
);
export const license = "https://creativecommons.org/licenses/by/4.0/";
const repo = "https://github.com/rendonglugit/pure-music";
export const source = (i: number) =>
  isOriginal(i)
    ? repo + "/blob/main/tools/music-build.mjs"
    : "https://incompetech.com/music/royalty-free/index.html?isrc=" +
      tracks[i].id;
export const credit = (i: number) =>
  isOriginal(i)
    ? `"${tracks[i].title}" · Pure Music 原创程序合成（AI 辅助）\n${repo}\n站内生成，不使用第三方录音；录制与投稿时建议标注上述来源。`
    : '"' +
      tracks[i].title +
      '" Kevin MacLeod (incompetech.com)\n' +
      source(i) +
      "\nCC BY 4.0 · " +
      license +
      " · MP3 转码，音量匹配／视频配乐";
export const themes = [
  {
    name: "湖畔日落",
    art: "lake",
    template: 2,
    track: 0,
    mix: [2],
    minutes: 0,
    hue: "#ffce96",
    desc: "弦乐 · 溪流",
  },
  {
    name: "雨夜书房",
    art: "room",
    template: 2,
    track: 1,
    mix: [0],
    minutes: 25,
    hue: "#f5ba81",
    desc: "钢琴 · 雨声 · 25 分钟",
  },
  {
    name: "森林晨读",
    art: "forest",
    template: 1,
    track: 2,
    mix: [3, 2],
    minutes: 50,
    hue: "#385955",
    desc: "钢琴 · 风吹树林 · 50 分钟",
  },
  {
    name: "海边黄昏",
    art: "sea",
    template: 2,
    track: 3,
    mix: [1],
    minutes: 0,
    hue: "#ffdbb0",
    desc: "钢琴 · 海浪",
  },
  {
    name: "暖光咖啡馆",
    art: "cafe",
    template: 2,
    track: 4,
    mix: [6],
    minutes: 0,
    hue: "#ffc895",
    desc: "电钢琴 · 篝火",
  },
  {
    name: "星野专注",
    art: "night",
    template: 1,
    track: 5,
    mix: [4, 10],
    minutes: 25,
    hue: "#bae1f6",
    desc: "氛围 · 虫鸣 · 25 分钟",
  },
  {
    name: "黑胶分享",
    art: "vinyl",
    template: 0,
    track: 6,
    mix: [],
    minutes: 0,
    hue: "#b65839",
    desc: "轻节拍 · 纯音乐",
  },
];
