import { computed, reactive, ref, watch } from "vue";
export const names = ["Vinyl", "Still", "Scenery"];
export const labels = {
  art: "背景",
  disc: "唱片 / 封面",
  song: "曲名与作者",
  wave: "频谱",
  clock: "时钟",
  progress: "进度",
  detail: "装饰",
  motion: "动态",
};
export const prefs = reactive({
  scene: 2,
  vertical: innerWidth < innerHeight,
  minutes: 25,
  views: names.map((_, i) => ({
    art: true,
    disc: i === 0,
    song: true,
    wave: i !== 1,
    clock: i === 1,
    progress: i === 0,
    detail: true,
    motion: true,
    light: 100,
    blur: 0,
    hue: ["#af5030", "#336576", "#ffd69e"][i]!,
  })),
});
const key = "pure.studio.2";
try {
  const data = JSON.parse(localStorage.getItem(key) || "null");
  if (
    data &&
    names[data.scene] &&
    Number.isInteger(data.scene) &&
    typeof data.vertical === "boolean"
  ) {
    prefs.scene = data.scene;
    prefs.vertical = data.vertical;
    if (
      Number.isInteger(data.minutes) &&
      data.minutes > 0 &&
      data.minutes <= 180
    )
      prefs.minutes = data.minutes;
    prefs.views.forEach((v, i) => {
      const saved = data.views?.[i];
      if (!saved) return;
      for (const k of Object.keys(labels) as (keyof typeof labels)[])
        if (typeof saved[k] === "boolean") v[k] = saved[k];
      if (Number.isFinite(saved.light))
        v.light = Math.max(30, Math.min(130, saved.light));
      if (Number.isFinite(saved.blur))
        v.blur = Math.max(0, Math.min(25, saved.blur));
      if (/^#[0-9a-f]{6}$/i.test(saved.hue)) v.hue = saved.hue;
    });
  }
} catch {}
watch(prefs, () => {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {}
});
export const view = computed(() => prefs.views[prefs.scene]!);
export const timer = reactive({ type: 0, rest: 5, stop: false, remind: false });
export const now = ref(Date.now()),
  remaining = ref<number | null>(null),
  end = ref(0),
  resting = ref(false);
const timerKey = "pure.timer.1";
try {
  const data = JSON.parse(localStorage.getItem(timerKey) || "null");
  if (
    data &&
    [0, 1, 2].includes(data.type) &&
    Number.isInteger(data.rest) &&
    data.rest >= 1 &&
    data.rest <= 60
  ) {
    timer.type = data.type;
    timer.rest = data.rest;
    timer.stop = data.stop === true;
    timer.remind = data.remind === true;
  }
} catch {}
watch(timer, () => {
  try {
    localStorage.setItem(timerKey, JSON.stringify(timer));
  } catch {}
});
export const locked = ref(false),
  recordMode = ref(false);
export const phase = ref(0);
let audio: AudioContext | undefined;
function signal() {
  if (timer.stop && timer.type === 0)
    window.dispatchEvent(new Event("sleep-audio"));
  if (
    locked.value ||
    recordMode.value ||
    !timer.remind ||
    !audio ||
    audio.state !== "running"
  )
    return;
  const tone = audio.createOscillator(),
    g = audio.createGain();
  tone.frequency.value = 588;
  g.gain.value = 0.035;
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.8);
  tone.connect(g).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.9);
}
function tick() {
  const t = Date.now();
  now.value = Math.floor(t / 1000) * 1000;
  if (!end.value) return;
  if (phase.value === 1) {
    remaining.value = Math.floor((t - end.value) / 1000);
    return;
  }
  if (t >= end.value) {
    if (phase.value === 2) {
      const cycle = 60000 * (prefs.minutes + timer.rest);
      end.value += Math.floor((t - end.value) / cycle) * cycle;
      while (t >= end.value) {
        resting.value = !resting.value;
        end.value += 60000 * (resting.value ? timer.rest : prefs.minutes);
      }
    } else {
      end.value = 0;
      remaining.value = 0;
    }
    signal();
  }
  if (end.value)
    remaining.value = Math.max(0, Math.ceil((end.value - t) / 1000));
}
setInterval(tick, 250);
document.addEventListener("visibilitychange", tick);
export function focus(reset = false) {
  view.value.clock = true;
  if (end.value && !reset) {
    tick();
    end.value = 0;
    return;
  }
  prefs.minutes = Math.max(1, Math.min(180, Math.round(+prefs.minutes) || 25));
  timer.rest = Math.max(1, Math.min(60, Math.round(+timer.rest) || 5));
  if (
    reset ||
    remaining.value === null ||
    (!remaining.value && phase.value !== 1)
  ) {
    phase.value = timer.type;
    resting.value = false;
    remaining.value = phase.value === 1 ? 0 : prefs.minutes * 60;
  }
  if (timer.remind) {
    try {
      audio ??= new AudioContext();
      void audio.resume();
    } catch {}
  }
  end.value =
    Date.now() + (phase.value === 1 ? -1 : 1) * (remaining.value || 0) * 1000;
  tick();
}
export function wall() {
  end.value = 0;
  remaining.value = null;
  resting.value = false;
  view.value.clock = true;
}
const pad = (n: number) => String(n).padStart(2, "0");
export const digits = computed(() => {
  const t = remaining.value,
    d = new Date(now.value);
  return t === null
    ? pad(d.getHours()) + ":" + pad(d.getMinutes())
    : pad(Math.floor(t / 60)) + ":" + pad(t % 60);
});
export const timerText = computed(() =>
  remaining.value === null
    ? ""
    : !end.value
      ? remaining.value === 0 && phase.value !== 1
        ? "专注完成"
        : "已暂停"
      : phase.value === 1
        ? "正计时"
        : resting.value
          ? "休息中"
          : "专 注 中",
);
export const date = computed(() =>
  new Date(now.value).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }),
);
export const awake = ref(false),
  wakeNote = ref("");
let lease: WakeLockSentinel | undefined;
export async function keepAwake() {
  if (awake.value) {
    awake.value = false;
    await lease?.release();
    return;
  }
  try {
    lease = await navigator.wakeLock.request("screen");
    awake.value = true;
    wakeNote.value = "";
    const held = lease;
    lease.addEventListener("release", () => {
      if (lease === held) {
        awake.value = false;
        wakeNote.value = "系统已释放屏幕常亮";
      }
    });
  } catch {
    awake.value = false;
    wakeNote.value = "当前设备不支持或不允许常亮，请调整系统设置";
  }
}
