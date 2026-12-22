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
export const now = ref(Date.now()),
  remaining = ref<number | null>(null),
  end = ref(0);
function tick() {
  now.value = Math.floor(Date.now() / 1000) * 1000;
  if (end.value) {
    remaining.value = Math.max(0, Math.ceil((end.value - Date.now()) / 1000));
    if (!remaining.value) end.value = 0;
  }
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
  prefs.minutes = Math.min(180, Math.max(1, Math.round(+prefs.minutes) || 25));
  end.value =
    Date.now() + 1000 * ((reset ? 0 : remaining.value) || prefs.minutes * 60);
  tick();
}
export function wall() {
  end.value = 0;
  remaining.value = null;
  view.value.clock = true;
}
const pad = (v: number) => String(v).padStart(2, "0");
export const digits = computed(() => {
  const t = remaining.value,
    d = new Date(now.value);
  return t === null
    ? pad(d.getHours()) + ":" + pad(d.getMinutes())
    : pad(Math.floor(t / 60)) + ":" + pad(t % 60);
});
export const date = computed(() =>
  new Date(now.value).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }),
);
