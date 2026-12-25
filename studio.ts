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
export function toggleReminder() {
  timer.remind = !timer.remind;
  if (timer.remind) window.dispatchEvent(new Event("pure-timer-ready"));
}
export const locked = ref(false),
  recordMode = ref(false);
export const phase = ref(0);
// A finite plan is not resumed automatically; explicit v4 configurations can save the planned round count.
export const planRounds = ref(0),
  completedRounds = ref(0);
let focusPeriodMinutes = prefs.minutes;
// One aggregate for the local calendar day; no task names or activity history.
const focusKey = "pure.focus.daily.1";
const localDay = (value: number) => {
  const d = new Date(value);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
};
type DailyFocus = { day: string; sessions: number; minutes: number };
const daily = ref<DailyFocus>({
  day: localDay(Date.now()),
  sessions: 0,
  minutes: 0,
});
try {
  const data = JSON.parse(localStorage.getItem(focusKey) || "null");
  if (
    data?.day === daily.value.day &&
    Number.isInteger(data.sessions) &&
    data.sessions >= 0 &&
    Number.isInteger(data.minutes) &&
    data.minutes >= 0
  )
    daily.value = data;
} catch {}
export const todayFocus = computed(() =>
  daily.value.day === localDay(now.value)
    ? daily.value
    : { day: localDay(now.value), sessions: 0, minutes: 0 },
);
function completedFocus(t: number) {
  const day = localDay(t);
  const old =
    daily.value.day === day ? daily.value : { day, sessions: 0, minutes: 0 };
  daily.value = {
    day,
    sessions: old.sessions + 1,
    minutes: old.minutes + focusPeriodMinutes,
  };
  try {
    localStorage.setItem(focusKey, JSON.stringify(daily.value));
  } catch {}
}

function signal() {
  if (timer.stop && timer.type === 0)
    window.dispatchEvent(new Event("sleep-audio"));
  if (
    locked.value ||
    recordMode.value ||
    !timer.remind ||
    (timer.stop && phase.value === 0)
  )
    return;
  window.dispatchEvent(new Event("pure-timer-reminder"));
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
    // Count a completed focus period once (not sleep/stop timers, and no phantom
    // extra cycles inferred from deeply suspended tabs).
    if (
      (phase.value === 0 && !timer.stop) ||
      (phase.value === 2 && !resting.value)
    )
      completedFocus(end.value);
    if (phase.value === 2 && planRounds.value) {
      // A finite plan has at most four rounds, including each final rest.
      // Consume elapsed boundaries without starting extra rounds after suspension.
      while (end.value && t >= end.value) {
        if (resting.value) {
          completedRounds.value++;
          if (completedRounds.value >= planRounds.value) {
            end.value = 0;
            remaining.value = 0;
            resting.value = false;
            break;
          }
          resting.value = false;
          focusPeriodMinutes = prefs.minutes;
          end.value += 60000 * prefs.minutes;
        } else {
          resting.value = true;
          end.value += 60000 * timer.rest;
        }
      }
    } else if (phase.value === 2) {
      const cycle = 60000 * (prefs.minutes + timer.rest);
      end.value += Math.floor((t - end.value) / cycle) * cycle;
      while (t >= end.value) {
        resting.value = !resting.value;
        if (!resting.value) focusPeriodMinutes = prefs.minutes;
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
    completedRounds.value = 0;
    if (phase.value !== 2) planRounds.value = 0;
    focusPeriodMinutes = prefs.minutes;
    resting.value = false;
    remaining.value = phase.value === 1 ? 0 : prefs.minutes * 60;
  }
  if (timer.remind) window.dispatchEvent(new Event("pure-timer-ready"));
  end.value =
    Date.now() + (phase.value === 1 ? -1 : 1) * (remaining.value || 0) * 1000;
  tick();
}
export function wall() {
  end.value = 0;
  remaining.value = null;
  resting.value = false;
  planRounds.value = completedRounds.value = 0;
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
// A sleep countdown fades the mix, not the user's saved volume setting.
export const sleepLevel = computed(() =>
  end.value && phase.value === 0 && timer.stop
    ? Math.max(0, Math.min(1, (end.value - now.value) / 30000))
    : 1,
);
export const timerText = computed(() =>
  remaining.value === null
    ? ""
    : !end.value
      ? remaining.value === 0 && phase.value !== 1
        ? phase.value === 0 && timer.stop
          ? "睡眠结束"
          : "专注完成"
        : "已暂停"
      : phase.value === 1
        ? "正计时"
        : phase.value === 2 && planRounds.value
          ? (resting.value ? "休息中" : "专注中") +
            " · " +
            Math.min(planRounds.value, completedRounds.value + 1) +
            "/" +
            planRounds.value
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
// Screen wake lock is an explicit in-tab preference. The browser releases
// its lease while hidden; return to a visible document may acquire it again.
export const awake = ref(false),
  awakeWanted = ref(false),
  wakePending = ref(false),
  wakeNote = ref("");
let lease: WakeLockSentinel | undefined;
let wakeEpoch = 0;
const pageHidden = () => document.visibilityState !== "visible";
async function requestAwake() {
  if (!awakeWanted.value || wakePending.value || lease || pageHidden()) return;
  const epoch = ++wakeEpoch;
  wakePending.value = true;
  try {
    const held = await navigator.wakeLock.request("screen");
    if (epoch !== wakeEpoch || !awakeWanted.value || pageHidden()) {
      await held.release();
      return;
    }
    if (held.released) throw Error();
    lease = held;
    awake.value = true;
    wakeNote.value = "";
    held.addEventListener("release", () => {
      if (lease !== held) return;
      lease = undefined;
      awake.value = false;
      if (awakeWanted.value)
        wakeNote.value =
          document.visibilityState === "hidden"
            ? "页面不可见，返回后重新申请常亮"
            : "系统已释放常亮，可关闭后重试；再次返回页面也会尝试申请";
    });
  } catch {
    if (epoch === wakeEpoch) {
      awake.value = false;
      if (pageHidden() && awakeWanted.value) {
        wakeNote.value = "页面不可见，返回后重新申请常亮";
      } else {
        awakeWanted.value = false;
        wakeNote.value = "当前设备不支持或不允许常亮，请调整系统设置";
      }
    }
  } finally {
    if (epoch === wakeEpoch) wakePending.value = false;
  }
}
export async function keepAwake() {
  if (awakeWanted.value) {
    awakeWanted.value = awake.value = wakePending.value = false;
    wakeEpoch++;
    const held = lease;
    lease = undefined;
    wakeNote.value = "";
    try {
      await held?.release();
    } catch {}
    return;
  }
  awakeWanted.value = true;
  await requestAwake();
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && awakeWanted.value)
    void requestAwake();
});
