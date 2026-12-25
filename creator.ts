import { ref, computed, shallowRef } from "vue";
import { current, playing } from "./player";
import { credit } from "./collection";
import { recordMode } from "./studio";
export const output = shallowRef<HTMLElement | null>(null),
  message = ref(""),
  safe = ref(false),
  delay = ref(0),
  count = ref(0);
let popup: Window | null = null,
  check = 0;
export function closeOutput() {
  clearInterval(check);
  popup?.close();
  popup = null;
  output.value = null;
  recordMode.value = rolling.value;
}
export function openOutput() {
  closeOutput();
  const w = window.open("", "_blank", "popup,width=1100,height=680");
  if (!w) {
    message.value = "弹窗被拦截，请允许弹窗或用当前页锁定输出";
    return;
  }
  popup = w;
  try {
    const d = w.document;
    d.title = "　";
    for (const style of document.querySelectorAll(
      "style,link[rel=stylesheet]",
    )) {
      const copy = style.cloneNode(true) as HTMLElement;
      if (style instanceof HTMLLinkElement)
        copy.setAttribute("href", style.href);
      d.head.appendChild(copy);
    }
    d.body.style.cssText =
      "margin:0;background:black;display:grid;place-items:center;width:100vw;height:100dvh;overflow:hidden;cursor:none";
    const el = d.createElement("div");
    d.body.appendChild(el);
    output.value = el;
    recordMode.value = true;
    message.value = "";
    check = window.setInterval(() => {
      try {
        if (!w.closed && w.document === d && el.isConnected) return;
      } catch {}
      clearInterval(check);
      popup = null;
      output.value = null;
      recordMode.value = rolling.value;
    }, 700);
  } catch {
    closeOutput();
    message.value = "无法同步窗口，请改用本页锁定";
  }
}
window.addEventListener("pagehide", closeOutput);
let ticker = 0;
export function prepareLock(lock: () => void) {
  if (count.value) return;
  if (!delay.value) {
    lock();
    return;
  }
  count.value = delay.value;
  const finish = performance.now() + delay.value * 1000;
  ticker = window.setInterval(() => {
    count.value = Math.max(0, Math.ceil((finish - performance.now()) / 1000));
    if (!count.value) {
      clearInterval(ticker);
      lock();
    }
  }, 80);
}
export function cancelLock() {
  clearInterval(ticker);
  count.value = 0;
}

type Cue = { time: number; title: string; artist: string; builtin?: number };
const cues = ref<Cue[]>([]);
export const rolling = ref(false);
let start = 0,
  last = -1;
function addCue() {
  if (!rolling.value || !current.value || last === playId.value) return;
  const { title, artist, builtin } = current.value;
  cues.value.push({
    time: Math.floor((performance.now() - start) / 1000),
    title,
    artist,
    builtin,
  });
  last = playId.value;
}
import { playId } from "./player";
window.addEventListener("track-playing", addCue);
export function logToggle() {
  if (rolling.value) {
    rolling.value = false;
    recordMode.value = !!output.value;
    return;
  }
  start = performance.now();
  last = -1;
  cues.value = [];
  rolling.value = true;
  recordMode.value = true;
  if (playing.value) addCue();
}
const pad = (x: number) => String(x).padStart(2, "0");
const stamp = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(pad).join(":");
export const timeline = computed(() => {
  const ids = new Set<number>();
  const lines = cues.value.map((t) => {
    if (t.builtin !== undefined) ids.add(t.builtin);
    return stamp(t.time) + "  " + t.title + " — " + t.artist;
  });
  return [lines.join("\n"), ...[...ids].map(credit)].join("\n\n");
});
