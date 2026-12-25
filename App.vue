<script setup lang="ts">
import { ref, onMounted, computed, toRef, watch } from "vue";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  FolderPlus,
  Image as Picture,
  Maximize,
  Lock,
  ListMusic,
  Volume2,
  Repeat2,
  X,
} from "lucide-vue-next";
import {
  add,
  select,
  advance,
  clear,
  seek,
  toggle,
  loud,
  draw,
  playing,
  volume,
  duration,
  position,
  list,
  current,
  index,
  error,
  outputVolume,
  setOutput,
  gentleSwitch,
  consistentVolume,
} from "./player";
import Stage from "./Stage.vue";
import {
  names,
  prefs,
  view as v,
  labels,
  focus,
  wall,
  end,
  remaining,
} from "./studio";
import {
  themes,
  tracks,
  credit,
  source,
  license,
  trackArtist,
  trackGroups,
} from "./collection";
import {
  theme,
  themeId,
  hasSound,
  startAll,
  pauseAll,
  pickTrack,
  musicOnly,
  background,
  ambientOnly,
  toggleBackground,
  retryBackground,
  backgroundWanted,
  mixPresets,
  applyMixPreset,
  visual,
  launch,
  restoreDefaults,
  wanted,
  chosen,
  homeMessage,
  sourceType,
  localTracks,
  forgetLocal,
  resumePending,
  musicWanted,
  hasSavedSession,
  startStudyPreset,
  startQuietBackground,
} from "./session";
import {
  locked,
  digits,
  timerText,
  timer,
  awakeWanted,
  keepAwake,
} from "./studio";
import Focus from "./Focus.vue";
import Record from "./Record.vue";
import SceneLibrary from "./SceneLibrary.vue";
import { atmospheres, type Atmosphere } from "./favorites";
import OfflinePanel from "./OfflinePanel.vue";
import {
  output,
  prepareLock,
  count,
  cancelLock,
  safe,
  rolling,
  message,
} from "./creator";
import { applyConfig } from "./config";
const replica = ref();
function apply(s: Parameters<typeof applyConfig>[0]) {
  photoToken++;
  photos.value.forEach((u) => URL.revokeObjectURL(u));
  photos.value = themes.map(() => "");
  applyConfig(s);
  close();
}
function restoreAtmosphere(a: Atmosphere) {
  applyConfig(a.config, true);
  const localMissing =
    a.localMusic && !(sourceType.value === "local" && current.value);
  if (a.localMusic && !localMissing) musicWanted.value = true;
  if (a.timerOn) focus(true);
  if (musicWanted.value || (backgroundWanted.value && a.config.mix.length))
    startAll();
  if (localMissing) homeMessage.value = "氛围已恢复，本地歌单需返回或重新导入";
  close();
}
function ready() {
  close();
  prepareLock(lock);
}
const menu = ref("");
const entries = ["场景", "背景音", "专注"];
const screenTall = ref(innerHeight > innerWidth);
window.addEventListener("resize", () => {
  screenTall.value = innerHeight > innerWidth;
});
const captureFrame = computed(
  () =>
    menu.value === "录制" ||
    menu.value === "画面设置" ||
    locked.value ||
    !!count.value ||
    safe.value ||
    !!output.value ||
    rolling.value,
);
const listeningVertical = computed(() =>
  captureFrame.value ? prefs.vertical : screenTall.value,
);
// Only the untouched landing state shows the introductory choices. The
// controls never enter either Stage and disappear once a session starts.
const entryMode = ref(true);
const showQuickStart = computed(
  () =>
    entryMode.value &&
    !menu.value &&
    !captureFrame.value &&
    !hasSound.value &&
    remaining.value === null,
);
const latestAtmosphere = computed(() => atmospheres.value[0]);
const continueLabel = computed(() =>
  latestAtmosphere.value
    ? "最近保存 · " + latestAtmosphere.value.name
    : (hasSavedSession.value ? "上次 · " : "默认 · ") + theme.value.name,
);
watch([hasSound, end], ([sound, deadline]) => {
  if (sound || deadline) entryMode.value = false;
});
function quickStart(kind: "focus" | "quiet" | "continue") {
  // These actions are available only when not already in a listening or
  // capture session; never rely on the toggling startAll() to resume it.
  if (!showQuickStart.value) return;
  if (kind === "focus") startStudyPreset(0, 45);
  else if (kind === "quiet") startQuietBackground();
  else if (latestAtmosphere.value) restoreAtmosphere(latestAtmosphere.value);
  else startAll();
  close();
}

function close() {
  menu.value = "";
  queue.value = panel.value = mixer.value = false;
  wake();
}
function open(item: string) {
  close();
  message.value = "";
  menu.value = item;
  panel.value = item === "画面设置";
  queue.value = item === "音乐";
  mixer.value = item === "背景音";
}
function choose(i: number, play: boolean) {
  photoToken++;
  if (play) launch(i);
  else visual(i);
  close();
}
function reset() {
  photoToken++;
  photos.value.forEach((url) => URL.revokeObjectURL(url));
  photos.value = themes.map(() => "");
  restoreDefaults();
  entryMode.value = true;
  Object.assign(timer, { type: 0, rest: 5, stop: false, remind: false });
  if (awakeWanted.value) void keepAwake();
  close();
}
const copyNote = ref("");
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copyNote.value = "已复制";
  } catch {
    copyNote.value = "请选中文本手动复制";
  }
}
window.addEventListener("sleep-audio", () => pauseAll(true));
import {
  editQueue,
  mode,
  activeSounds,
  starting,
  soundscapeMode,
  streamStates,
  level,
  setLevel,
  levels,
  setTrackLevel,
} from "./player";
import { categories, sounds } from "./nature";
const selectedSounds = wanted;
const readySoundCount = computed(
  () =>
    activeSounds.value.filter((id) => {
      const state = streamStates.get(id);
      return state === "evolving" || state === "loop";
    }).length,
);
function layerStatus(id: number) {
  const state = streamStates.get(id);
  if (state === "preparing") return "准备中";
  if (
    state &&
    (outputVolume.value === 0 || level.value === 0 || levels.value[id] === 0)
  )
    return "静音";
  if (state === "loop") return "兼容循环";
  if (state === "evolving") return "播放中";
  if (resumePending.value || !backgroundWanted.value) return "待播放";
  return "待重试";
}
const mixer = ref(false),
  category = ref(0);
const panel = ref(false),
  photos = ref(themes.map(() => "")),
  bg = computed(() => photos.value[themeId.value]);
const resetPhoto = () => {
  photoToken++;
  URL.revokeObjectURL(bg.value);
  photos.value[themeId.value] = "";
};
const vertical = toRef(prefs, "vertical"),
  hidden = ref(false),
  queue = ref(false);
const stage = ref(),
  music = ref<HTMLInputElement>(),
  photo = ref<HTMLInputElement>();
const percent = computed(() =>
  duration.value ? (position.value / duration.value) * 100 : 0,
);
const fmt = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
let idle = 0,
  hold = 0,
  photoToken = 0;
function wake() {
  if (locked.value) return;
  hidden.value = false;
  clearTimeout(idle);
  idle = window.setTimeout(() => {
    if (
      !menu.value &&
      !showQuickStart.value &&
      !safe.value &&
      !mixer.value &&
      !queue.value &&
      (current.value || prefs.scene === 1 || activeSounds.value.length) &&
      !panel.value &&
      !error.value &&
      !document.querySelector(
        ":focus-visible,nav:hover,.quickbar:hover,.now:hover",
      )
    )
      hidden.value = true;
  }, 3000);
}
function lock() {
  cancelLock();
  safe.value = false;
  locked.value = !locked.value;
  menu.value = "";
  mixer.value = false;
  queue.value = false;
  panel.value = false;
  (document.activeElement as HTMLElement)?.blur();
  clearTimeout(idle);
  clearTimeout(hold);
  if (!locked.value) wake();
}
function full() {
  if (!document.fullscreenEnabled) {
    error.value = "全屏不可用";
    return;
  }
  (document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
  ).catch(() => (error.value = "全屏不可用"));
}
async function image(file: File) {
  const target = themeId.value,
    token = ++photoToken,
    url = URL.createObjectURL(file),
    img = new Image();
  img.src = url;
  try {
    await img.decode();
    if (token !== photoToken) {
      URL.revokeObjectURL(url);
      return;
    }
    URL.revokeObjectURL(photos.value[target]);
    photos.value[target] = url;
  } catch {
    URL.revokeObjectURL(url);
    error.value = "图片无法读取";
  }
}
function receive(files: File[]) {
  if (locked.value || count.value) return;
  wake();
  const pic = files.find((f) => f.type.startsWith("image/"));
  if (pic) void image(pic);
  const audio = files.filter(
    (f) =>
      !f.type.startsWith("image/") &&
      (f.type.startsWith("audio/") ||
        ((!f.type || f.type === "application/octet-stream") &&
          /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba|aiff|aif|wma)$/i.test(
            f.name,
          ))),
  );
  if (audio.length) {
    forgetLocal();
    add(audio);
  }
  if (files.some((f) => !f.type.startsWith("image/") && !audio.includes(f)))
    error.value = "仅支持音频和图片文件，其他文件已忽略";
}
function input(e: Event) {
  const el = e.target as HTMLInputElement;
  receive(Array.from(el.files || []));
  el.value = "";
}
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  receive(Array.from(e.dataTransfer?.files || []));
};
window.onpointermove = wake;
window.onpointerdown = () => {
  if (locked.value) hold = window.setTimeout(lock, 1500);
  else wake();
};
window.onpointerup = window.onpointercancel = () => clearTimeout(hold);
window.onkeydown = (e) => {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    (e.target instanceof HTMLInputElement && e.target.type !== "range")
  )
    return;
  const k = e.key.toLowerCase();
  if (count.value) {
    if (k === "escape") cancelLock();
    return;
  }
  if (k === "r" && !e.repeat) return lock();
  if (locked.value) return;
  wake();
  if (k === "h") {
    menu.value = "";
    mixer.value = false;
    queue.value = false;
    panel.value = false;
    hidden.value = true;
  }
  if (k === "f") full();
  if (k === "escape") {
    menu.value = "";
    mixer.value = false;
    queue.value = false;
    panel.value = false;
  }
  if (e.target instanceof HTMLInputElement) return;
  if (k === " " && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    startAll();
  }
  if (k === "arrowright" || k === "arrowleft") {
    if (current.value && musicWanted.value) {
      e.preventDefault();
      seek(position.value + (k === "arrowright" ? 5 : -5));
    }
  }
  if (k === "arrowup" || k === "arrowdown") {
    e.preventDefault();
    setOutput(outputVolume.value + (k === "arrowup" ? 0.05 : -0.05));
  }
};
function backgroundOnly() {
  for (const k of [
    "disc",
    "song",
    "wave",
    "clock",
    "progress",
    "detail",
  ] as const)
    v.value[k] = false;
  v.value.art = true;
}
onMounted(() => {
  draw(
    stage.value.canvas,
    () => v.value.hue,
    () => replica.value?.canvas,
  );
  wake();
});
watch([() => prefs.scene, themeId], () => {
  photoToken++;
  wake();
});
</script>
<template>
  <div
    class="room"
    :class="{ locked }"
    @contextmenu="locked && $event.preventDefault()"
  >
    <Stage
      ref="stage"
      :vertical="listeningVertical"
      :immersive="!captureFrame"
      :landing="showQuickStart"
      :playing="playing"
      :title="
        musicWanted
          ? current?.title ||
            (sourceType === 'library' ? tracks[chosen].title : '')
          : ''
      "
      :artist="
        current?.artist || (sourceType === 'library' ? trackArtist(chosen) : '')
      "
      :cover="current?.cover"
      :bg="bg"
      :progress="percent"
      :time="fmt(position)"
      :total="fmt(duration)"
      :wave="v.wave"
    />
    <Teleport v-if="output" :to="output">
      <Stage
        ref="replica"
        :vertical="vertical"
        :playing="playing"
        :title="
          musicWanted
            ? current?.title ||
              (sourceType === 'library' ? tracks[chosen].title : '')
            : ''
        "
        :artist="
          current?.artist ||
          (sourceType === 'library' ? trackArtist(chosen) : '')
        "
        :cover="current?.cover"
        :bg="bg"
        :progress="percent"
        :time="fmt(position)"
        :total="fmt(duration)"
        :wave="v.wave"
      />
    </Teleport>
    <div
      class="guides"
      v-if="safe && !locked && !count"
      :class="{ portrait: vertical }"
    ></div>
    <button v-if="count" class="precount" @click="cancelLock">
      {{ count }} · 取消
    </button>
    <div
      v-if="!locked && !count"
      class="controls"
      :class="{ hidden }"
      @focusin="wake"
    >
      <input
        hidden
        type="file"
        ref="music"
        multiple
        accept="audio/*"
        @change="input"
      />
      <input hidden type="file" ref="photo" accept="image/*" @change="input" />
      <aside v-if="menu === '专注'">
        <header>
          专注与休息<button title="关闭专注" @click="close"><X /></button>
        </header>
        <Focus />
      </aside>
      <Record
        v-if="menu === '录制'"
        @close="close"
        @prepare="ready"
        @apply="apply"
        @full="full"
        @edit="open('画面设置')"
      />
      <aside v-if="menu === '场景'" class="scene-menu">
        <header>
          选择氛围<button title="关闭场景" @click="close"><X /></button>
        </header>
        <SceneLibrary @choose="choose" @apply="restoreAtmosphere" />
        <button @click="open('画面设置')">自定义画面与画幅</button>
      </aside>
      <aside class="settings" v-if="panel">
        <header>
          画面设置 · {{ theme.name
          }}<button @click="backgroundOnly">纯背景</button
          ><button title="关闭设置" @click="close"><X /></button>
        </header>
        <p>这里预览固定录制画幅。返回日常时画面自动铺满。</p>
        <div class="tabs">
          <button
            v-for="(name, i) in names"
            :key="name"
            :aria-pressed="prefs.scene === i"
            @click="prefs.scene = i"
          >
            {{ name }}
          </button>
        </div>
        <div class="layout">
          <button title="比例" @click="vertical = !vertical">
            画幅 {{ vertical ? "9:16" : "16:9" }}</button
          ><button @click="photo?.click()" title="背景图片">
            <Picture />背景图片
          </button>
        </div>
        <div class="layers">
          <button
            v-for="(label, k) in labels"
            :key="k"
            :aria-pressed="v[k]"
            @click="v[k] = !v[k]"
          >
            {{ label }}
          </button>
        </div>
        <div>
          明暗<input
            aria-label="明暗"
            type="range"
            min="30"
            max="130"
            v-model.number="v.light"
          />模糊<input
            aria-label="模糊"
            type="range"
            min="0"
            max="25"
            v-model.number="v.blur"
          /><input aria-label="主题色" type="color" v-model="v.hue" />
        </div>
        <button v-if="bg" @click="resetPhoto">恢复插画</button>
        <details>
          <summary>重置设置</summary>
          <button @click="reset">恢复默认并清空本次歌单</button>
        </details>
      </aside>
      <aside v-if="queue">
        <header>
          音乐 · {{ list.length
          }}<button
            @click="
              clear();
              forgetLocal();
              musicWanted = false;
              close();
            "
          >
            清空</button
          ><button title="关闭" @click="close"><X /></button>
        </header>
        <div class="music-actions">
          <button title="添加音乐" @click="music?.click()">
            <FolderPlus />导入音乐</button
          ><button @click="musicOnly">
            {{ playing || starting ? "暂停音乐" : "播放音乐" }}</button
          ><button title="播放顺序" @click="mode = (mode + 1) % 4">
            {{ ["顺序", "循环", "单曲", "随机"][mode] }}
          </button>
        </div>
        <div class="music-volume">
          <label
            ><Volume2 />音乐<input
              aria-label="音量"
              type="range"
              min="0"
              max="1"
              step=".01"
              :value="volume"
              @input="loud(Number(($event.target as HTMLInputElement).value))"
          /></label>
        </div>
        <label v-if="current"
          >进度<input
            class="seek"
            aria-label="进度"
            type="range"
            min="0"
            max="100"
            step=".1"
            :value="percent"
            @input="
              seek(
                (Number(($event.target as HTMLInputElement).value) * duration) /
                  100,
              )
            "
          />
        </label>
        <p v-else>点选下方完整曲目，或拖入本地文件。</p>
        <div>
          <button title="上一首" @click="advance(-1)" :disabled="!current">
            <SkipBack /></button
          ><span>{{ fmt(position) }} / {{ fmt(duration) }}</span
          ><button title="下一首" @click="advance(1)" :disabled="!current">
            <SkipForward />
          </button>
        </div>
        <div
          class="songRow"
          v-for="(t, i) in list"
          v-show="t.builtin === undefined"
          :key="i"
        >
          <button
            :class="{ on: index === i }"
            :title="'播放 ' + t.title"
            @click="select(i)"
          >
            {{ t.bad ? "!" : i + 1 }}</button><input
            aria-label="修改曲名"
            v-model="t.title"
            @input="t.edited = true"
          /><input
            aria-label="修改作者"
            v-model="t.artist"
            @input="t.artistEdited = true"
          />
          <button title="上移" :disabled="!i" @click="editQueue(i, true)">
            ↑</button
          ><button
            title="移除"
            @click="
              editQueue(i, false);
              if (!list.length) musicWanted = false;
            "
          >
            ×
          </button>
        </div>
        <button
          v-if="localTracks.length"
          @click="
            add([...localTracks]);
            forgetLocal();
          "
        >
          返回本地歌单
        </button>
        <button
          :aria-pressed="consistentVolume"
          @click="consistentVolume = !consistentVolume"
        >
          内置曲目音量均衡 · {{ consistentVolume ? "开" : "关" }}
        </button>
        <small>按整曲测量匹配响度，保留音乐强弱；本地文件不自动分析。</small>
        <p>选择曲目后连续播放该组，不改变背景音。长听组没有人声与强节拍。</p>
        <template v-for="group in trackGroups" :key="group.label">
          <strong>{{ group.label }}</strong>
          <div class="song" v-for="i in group.indices" :key="tracks[i].id">
            <button
              :aria-pressed="current?.builtin === i"
              @click="pickTrack(i)"
            >
              {{ tracks[i].title }}<span>{{ tracks[i].length }}</span>
            </button>
            <p>
              {{ tracks[i].style }} ·
              <a target="_blank" rel="noopener" :href="source(i)">来源</a>
            </p>
            <button @click="copy(credit(i))">署名</button>
          </div>
        </template>
        <p>
          原创为程序合成；精选录音发布需注明
          <a :href="license" target="_blank" rel="noopener">CC BY 4.0</a>
          与来源。{{ copyNote }}
        </p>
        <details>
          <summary>全部曲目来源与署名</summary>
          <pre>{{ tracks.map((_, i) => credit(i)).join("\n\n") }}</pre>
        </details>
        <button
          :aria-pressed="gentleSwitch"
          @click="gentleSwitch = !gentleSwitch"
        >
          柔和切歌 ·
          {{ gentleSwitch ? "开" : "关" }}（录制时独立淡入淡出，不交叠）
        </button>
        <OfflinePanel />
      </aside>
      <div v-if="error" role="alert">
        {{ error }}<button @click="error = ''"><X /></button>
      </div>
      <aside v-if="mixer" class="mixer" aria-label="背景音混音器">
        <header>
          <strong>声音空间</strong
          ><button
            @click="background(-1)"
            :disabled="!activeSounds.length && !wanted.length"
          >
            清空背景音</button
          ><button title="关闭背景音面板" @click="close"><X /></button>
        </header>
        <div class="mix-background-head">
          <div class="mix-background-status">
            <strong>背景音 · {{ selectedSounds.length }} 路已选</strong>
            <small aria-live="polite"
              >{{ readySoundCount }} 路就绪{{
                activeSounds.length > readySoundCount
                  ? " · " +
                    (activeSounds.length - readySoundCount) +
                    " 路准备中"
                  : ""
              }}{{
                !activeSounds.length && selectedSounds.length ? " · 待播放" : ""
              }}</small
            >
          </div>
          <button
            class="primary"
            @click="toggleBackground"
            :aria-pressed="!!activeSounds.length"
          >
            {{ activeSounds.length ? "暂停背景音" : "播放背景音" }}
          </button>
        </div>
        <div class="mix-music-pane">
          <div class="mix-track-name">
            <div>
              <strong
                ><span
                  >音乐 ·
                  {{
                    current?.title ||
                    (sourceType === "local"
                      ? "本地歌单待导入"
                      : tracks[chosen].title)
                  }}</span
                ></strong
              >
              <small>{{
                starting
                  ? "正在加载"
                  : playing
                    ? !volume || !outputVolume
                      ? "音乐已静音"
                      : "播放中"
                    : "未播放"
              }}</small>
            </div>
            <button title="管理音乐歌单" @click="open('音乐')">歌单</button>
          </div>
          <div class="sound-choice">
            <button :aria-pressed="playing || starting" @click="musicOnly">
              {{ playing || starting ? "暂停音乐" : "加入音乐" }}
            </button>
            <button
              @click="ambientOnly"
              :aria-pressed="!musicWanted && !!activeSounds.length"
            >
              只听背景音
            </button>
          </div>
          <label
            >音乐音量<input
              type="range"
              aria-label="混音音乐音量"
              min="0"
              max="1"
              step=".01"
              :value="volume"
              @input="loud(Number(($event.target as HTMLInputElement).value))"
            />
            {{ Math.round(volume * 100) }}%</label
          >
        </div>
        <label class="master"
          >总音量<input
            type="range"
            aria-label="混音全局音量"
            min="0"
            max="1"
            step=".01"
            :value="outputVolume"
            @input="
              setOutput(Number(($event.target as HTMLInputElement).value))
            "
          />
          {{ Math.round(outputVolume * 100) }}%</label
        >
        <p v-if="!outputVolume || !level" role="status">
          {{
            !outputVolume ? "总音量已静音" : "背景音总量已静音"
          }}，提高相应音量即可听到声音。
        </p>
        <label class="master"
          >背景音总量<input
            type="range"
            aria-label="背景音总音量"
            min="0"
            max="1"
            step=".01"
            :value="level"
            @input="setLevel(Number(($event.target as HTMLInputElement).value))"
          />{{ Math.round(level * 100) }}%</label
        >
        <div class="sound-choice" aria-label="背景音强度">
          <button
            v-for="(preset, i) in [0.22, 0.42, 0.72]"
            :key="preset"
            :aria-pressed="Math.abs(level - preset) < 0.01"
            @click="setLevel(preset)"
          >
            {{ ["轻柔", "适中", "浓郁"][i] }}
          </button>
        </div>
        <details class="mix-presets">
          <summary>快速混音 · 保留音乐、场景和计时</summary>
          <div class="mix-preset-grid">
            <button
              v-for="(preset, i) in mixPresets"
              :key="preset.name"
              @click="applyMixPreset(i)"
            >
              {{ preset.name }}
            </button>
          </div>
        </details>
        <div class="tabs">
          <button
            v-for="(group, i) in categories"
            :key="group.name"
            :aria-pressed="i === category"
            @click="category = i"
          >
            {{ group.name }}
          </button>
        </div>
        <div class="sounds">
          <button
            v-for="id in categories[category].ids"
            :key="id"
            :aria-pressed="selectedSounds.includes(id)"
            :disabled="
              selectedSounds.length >= 3 && !selectedSounds.includes(id)
            "
            @click="background(id)"
          >
            <span>{{ selectedSounds.includes(id) ? "✓" : "＋" }}</span>{{
              sounds[id]
            }}
          </button>
        </div>
        <p>
          原创合成 ·
          {{
            !selectedSounds.length
              ? "未选择"
              : !backgroundWanted
                ? "已暂停"
                : resumePending && !hasSound
                  ? "待播放"
                  : !activeSounds.length
                    ? "待启动"
                    : soundscapeMode === "preparing"
                      ? "准备背景音"
                      : soundscapeMode === "loop"
                        ? "兼容循环"
                        : "长听渐变"
          }}
          {{ selectedSounds.length }} / 3
          {{ selectedSounds.length === 3 ? " · 先关闭一种再添加" : "" }}
          {{
            resumePending && !hasSound
              ? " · 先选声音，再点播放背景音"
              : " · 新增音源即时加入，独立调节"
          }}
        </p>
        <div class="channel" v-for="id in selectedSounds" :key="id">
          <label
            ><span class="channel-name"
              >{{ sounds[id] }}<small>{{ layerStatus(id) }}</small></span
            >
            <input
              type="range"
              :aria-label="sounds[id] + '音量'"
              min="0"
              max="1"
              step=".01"
              :value="levels[id]"
              @input="
                setTrackLevel(
                  id,
                  Number(($event.target as HTMLInputElement).value),
                )
              "
            />
          </label>
          <button
            v-if="layerStatus(id) === '待重试'"
            @click="retryBackground"
            :title="'重试' + sounds[id]"
          >
            重试
          </button>
          <button :title="'关闭' + sounds[id]" @click="background(id)">
            <X />
          </button>
        </div>
      </aside>
      <div v-if="!menu" class="dock">
        <div v-if="showQuickStart" class="start-choices" aria-label="一键开始">
          <button class="start-focus" @click="quickStart('focus')">
            <span>45 分钟专注</span>
            <span class="start-caption">雨夜书房 · 细雨</span>
          </button>
          <button class="start-quiet" @click="quickStart('quiet')">
            <span>安静背景</span>
            <span class="start-caption">森林晨读 · 溪流</span>
          </button>
          <button @click="quickStart('continue')">
            <span>继续我的氛围</span>
            <span class="start-caption" :title="continueLabel">{{
              continueLabel
            }}</span>
          </button>
        </div>
        <div class="now">
          <strong
            >{{ theme.name
            }}<span
              >{{
                hasSound
                  ? starting
                    ? "正在准备音乐"
                    : playing
                      ? "音乐播放中"
                      : readySoundCount
                        ? "背景音播放中"
                        : "背景音准备中"
                  : resumePending
                    ? "点按开始"
                    : "待加入声音"
              }}{{
                activeSounds.length
                  ? " · " + activeSounds.length + " 路背景音"
                  : ""
              }}</span
            ></strong
          >
          <button :class="{ primary: !showQuickStart }" @click="startAll">
            <Pause v-if="hasSound" /><Play v-else />{{
              hasSound ? "全部暂停" : "开始"
            }}
          </button>
        </div>
        <div class="quickbar" aria-label="快捷播放控制">
          <label title="所有声音总音量"
            ><Volume2 /><input
              type="range"
              min="0"
              max="1"
              step=".01"
              :value="outputVolume"
              aria-label="总音量"
              @input="
                setOutput(Number(($event.target as HTMLInputElement).value))
              "
          /></label>
        </div>
        <nav>
          <button v-for="item in entries" :key="item" @click="open(item)">
            {{ item }}
          </button>
        </nav>
        <div class="fast">
          <button @click="open('音乐')" title="音乐歌单">
            <ListMusic /><span>音乐</span>
          </button>
          <button @click="open('录制')" title="录制工作台">录制</button>
          <button v-if="safe" @click="safe = false">关闭安全区</button>
          <button v-if="rolling" @click="open('录制')">● 时间轴</button>
          <button @click="full" title="全屏 F"><Maximize /></button
          ><button @click="lock" title="锁定输出 R"><Lock />锁定</button>
        </div>
        <small>{{
          homeMessage || "轻触画面唤醒 · ↑↓ 总音量 · R 或长按解锁"
        }}</small>
      </div>
    </div>
  </div>
</template>
<style>
.room {
  display: grid;
  place-items: center;
  height: 100dvh;
  font: 14px system-ui;
  color: white;
  user-select: none;
}
.locked {
  cursor: none;
  touch-action: none;
}
.controls {
  --safe: max(12px, env(safe-area-inset-bottom));
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  box-sizing: border-box;
  padding: max(10px, env(safe-area-inset-top))
    max(8px, env(safe-area-inset-right)) var(--safe)
    max(8px, env(safe-area-inset-left));
  gap: 10px;
  pointer-events: none;
  transition: opacity 0.18s;
}
.controls * {
  box-sizing: border-box;
}
.controls > * {
  pointer-events: auto;
}
.hidden,
.hidden > * {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.32s;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 0;
  min-width: 44px;
  min-height: 44px;
  padding: 0 10px;
  border-radius: 15px;
  color: inherit;
  background: #ffffff0e;
  font: 500 14px system-ui;
  cursor: pointer;
}
button:not(:disabled):hover {
  background: #ffffff26;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
button[aria-pressed="true"],
button.primary,
button.openMix {
  background: #ffe1c1;
  color: #30251d;
}
button[aria-pressed="true"]:hover,
button.primary:hover,
button.openMix:hover {
  background: #ffcf9e;
}
button:focus-visible,
input:focus-visible {
  outline: 3px solid #f59349;
  outline-offset: 1px;
}
.controls svg {
  width: 18px;
  height: 18px;
  stroke-width: 1.7;
  flex-shrink: 0;
}
.switcher,
.entry,
nav,
aside,
[role="alert"] {
  background: #171a23ed;
  box-shadow: 0 5px 25px #16101822;
  border: 1px solid #ffffff16;
  border-radius: 24px;
  padding: 8px;
  max-width: 100%;
}
.switcher,
.entry,
nav,
header,
aside div,
label,
[role="alert"] {
  display: flex;
  align-items: center;
  gap: 10px;
}
.switcher {
  margin-bottom: auto;
  margin-top: 1dvh;
}
.switcher span {
  font: italic 15px Georgia;
  color: inherit;
  opacity: 0.77;
}
.dock {
  display: grid;
  justify-items: center;
  gap: 10px;
  max-width: 100%;
}
.entry button {
  padding: 0 16px;
}
nav {
  justify-content: center;
}
nav button {
  border-radius: 50%;
  padding: 0;
}
nav button:last-child {
  border-radius: 16px;
  padding: 0 12px;
}
small {
  background: #161923ba;
  color: #fff;
  padding: 5px 10px;
  border-radius: 14px;
  font-size: 11px;
  text-align: center;
}
aside {
  width: min(402px, 100%);
  max-height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  background: #171a23fa;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
aside > * {
  flex-shrink: 0;
}
header {
  justify-content: space-between;
  font-size: 15px;
}
header button:first-of-type {
  margin-left: auto;
}
aside p {
  margin: 0;
  color: #d1c6bb;
  font-size: 12px;
  line-height: 1.6;
}
aside button {
  border-radius: 13px;
}
aside div {
  justify-content: space-between;
}
input {
  width: 100%;
  min-width: 0;
  height: 44px;
  accent-color: #ffc88e;
  margin: 0;
  border: 0;
  color: inherit;
  border-radius: 10px;
  background: #ffffff12;
  padding: 6px;
  font-size: 16px;
}
input[type="range"] {
  cursor: pointer;
  min-width: 44px;
  padding: 0;
}
input[type="color"] {
  min-width: 44px;
  width: 44px;
}
input[type="number"] {
  width: 64px;
}
label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.master {
  font-size: 13px;
  min-height: 44px;
}
.tabs,
.sounds,
.layers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.sounds {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.sounds button {
  justify-content: flex-start;
  padding: 0 14px;
  gap: 10px;
  min-height: 52px;
}
.sounds span {
  font-size: 17px;
}
.channel label {
  display: grid;
  grid-template-columns: 70px 1fr;
}
.settings div:not(.layers),
.music-actions {
  flex-wrap: wrap;
}
.settings input[type="range"] {
  width: 22%;
}
.layout button {
  flex: 1;
}
[role="alert"] {
  overflow-wrap: anywhere;
}
@media (max-width: 560px) {
  .switcher span {
    display: none;
  }
  .switcher,
  .entry,
  nav {
    gap: 8px;
    padding: 6px;
  }
  .switcher button,
  .entry button {
    font-size: 13px;
    padding: 0 8px;
  }
  nav button:last-child {
    padding: 0 8px;
  }
  aside {
    padding: 12px;
  }
  aside button {
    padding: 0 7px;
    font-size: 13px;
  }
  aside div,
  header,
  .tabs,
  .sounds,
  .layers {
    gap: 8px;
  }
  small {
    font-size: 10px;
  }
  .dock {
    gap: 8px;
  }
  .layers button {
    font-size: 12px;
    padding: 0 3px;
  }
}
@media (max-width: 365px) {
  .entry svg {
    display: none;
  }
  .switcher button {
    padding: 0 5px;
  }
  .sounds button {
    padding: 0 9px;
  }
  header {
    font-size: 13px;
  }
}
@media (max-height: 500px) {
  .switcher {
    margin-top: 0;
  }
  .dock {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
  }
  small {
    display: none;
  }
}

aside .on {
  background: #ffe1c1;
  color: #30251d;
}
aside label {
  flex-shrink: 0;
}
aside > label {
  flex: none;
}
aside header {
  position: sticky;
  top: 0;
  background: #171a23;
  z-index: 1;
}
.songRow {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px 44px;
}
.songRow input:nth-child(3) {
  grid-column: 2;
  grid-row: 2;
}
.songRow button {
  grid-row: 1/3;
}
.songRow button:nth-child(4) {
  grid-column: 3;
}
.songRow button:nth-child(5) {
  grid-column: 4;
}
@media (min-width: 800px) {
  .dock {
    grid-template-columns: auto auto;
    align-items: center;
  }
  .dock small {
    grid-column: 1/-1;
  }
  .entry,
  nav {
    border-radius: 24px;
  }
}
@media (max-height: 500px) {
  .dock small {
    display: none;
  }
}

.controls aside {
  width: min(420px, 100%);
}
aside a {
  color: #ffdab1;
}
aside pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
  font: 12px/1.6 system-ui;
}
summary {
  cursor: pointer;
  padding: 12px 0;
  min-height: 44px;
}
.dock {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  align-items: center;
}
.dock small {
  flex-basis: 100%;
  max-width: fit-content;
}
.dock nav,
.now,
.fast {
  border-radius: 24px;
  border: 1px solid #ffffff21;
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  background: #121820df;
  padding: 8px;
}
.now strong,
.preset strong {
  font-weight: 500;
  letter-spacing: 0.06em;
}
.now strong span,
.preset small {
  display: block;
  font-size: 11px;
  color: #f4dfc9;
  letter-spacing: 0;
  margin-top: 3px;
  background: none;
  padding: 0;
  text-align: left;
}
.now strong {
  padding: 0 10px;
}
.dock nav button,
.dock nav button:last-child {
  padding: 0 12px;
  border-radius: 14px;
}
.fast {
  position: fixed;
  right: max(12px, env(safe-area-inset-right));
  top: max(12px, env(safe-area-inset-top));
}
.controls aside .theme-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.preset {
  padding: 10px;
  border-radius: 16px;
  background: linear-gradient(120deg, #96554c, #372d46);
  gap: 8px;
}
.preset strong {
  margin-right: auto;
}
.preset button {
  padding: 0 8px;
  background: #10152266;
}
.preset.forest {
  background: linear-gradient(135deg, #385d61, #182b37);
}
.preset.study {
  background: linear-gradient(135deg, #3f526c, #362333);
}
.preset.night {
  background: linear-gradient(125deg, #43356c, #11192c);
}
.preset.sea {
  background: linear-gradient(150deg, #91594c, #25415f);
}
.preset.cafe {
  background: linear-gradient(135deg, #995c32, #442626);
}
.preset.vinyl {
  background: linear-gradient(135deg, #62564c, #211b1c);
}
.preset.selected {
  outline: 1px solid #ffd4aa;
}
.controls .song {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 8px;
}
.song button:first-child {
  justify-content: space-between;
  text-align: left;
}
.song button:last-child {
  grid-column: 2;
  grid-row: 1/3;
}
.song span {
  font-size: 11px;
}
.readout {
  font: 40px Georgia;
}
.readout span {
  font: 13px system-ui;
}
@media (max-width: 920px) {
  .dock {
    flex-direction: column;
    flex-wrap: nowrap;
    gap: 8px;
  }
  .dock small {
    flex-basis: auto;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .dock nav {
    padding: 6px;
  }
  .dock nav button,
  .dock nav button:last-child {
    padding: 0 8px;
  }
}
@media (max-width: 450px) {
  .preset {
    padding: 8px;
  }
  .preset button {
    font-size: 12px;
  }
  .preset small {
    max-width: 108px;
  }
  .dock nav button,
  .dock nav button:last-child {
    padding: 0 6px;
    font-size: 13px;
  }
}
@media (max-height: 450px) {
  .dock {
    flex-direction: row;
  }
  .dock small {
    display: none;
  }
}

.guides {
  pointer-events: none;
  position: fixed;
  width: min(100vw, 177.77778dvh);
  aspect-ratio: 16/9;
  box-shadow: inset 0 0 0 1px #fff9;
}
.guides:before {
  content: "";
  position: absolute;
  inset: 5%;
  border: 1px dashed white;
  box-shadow: 0 0 0 1px #0004;
}
.guides.portrait {
  width: min(100vw, 56.25dvh);
  aspect-ratio: 9/16;
}
.guides.portrait:before {
  inset: 10% 16% 22% 8%;
}
.precount {
  position: fixed;
  z-index: 5;
  font-size: 36px;
  padding: 28px;
  color: white;
  background: #151720ed;
}
@media (min-width: 1050px) {
  .controls aside {
    align-self: flex-end;
    margin-right: 12px;
  }
}
.controls .recorder {
  max-height: min(90dvh, 100%);
}
.controls .fast {
  max-width: calc(100vw - 24px);
  flex-wrap: wrap;
}
.quickbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  max-width: 100%;
  padding: 6px;
  background: #121820df;
  border: 1px solid #ffffff21;
  border-radius: 22px;
}
.quickbar button {
  padding: 0 7px;
  border-radius: 14px;
  gap: 4px;
}
.quickbar button.on {
  background: #ffe1c1;
  color: #30251d;
}
.quickbar label {
  flex: 0 1 114px;
  min-width: 65px;
  gap: 4px;
  padding: 0 4px;
}
.quickbar label input {
  height: 44px;
}
@media (max-width: 560px) {
  .quickbar {
    width: min(100%, 330px);
    gap: 8px;
  }
  .quickbar label {
    flex: 1;
    min-width: 58px;
  }
}
/* Calm listening dock, separate from creator controls. */
.controls aside {
  color-scheme: dark;
  scrollbar-width: thin;
  scrollbar-color: #71655d #191b24;
}
.controls aside::-webkit-scrollbar {
  width: 7px;
}
.controls aside::-webkit-scrollbar-thumb {
  background: #71655d;
  border-radius: 12px;
}
.dock {
  width: auto;
  flex-direction: row;
  max-width: min(100%, 800px);
}
.dock .quickbar {
  width: auto;
}
.sound-choice {
  display: grid !important;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 8px;
}
.controls .fast button {
  font-size: 12px;
  padding: 0 10px;
}
@media (min-width: 701px) {
  .dock {
    display: grid;
    grid-template-columns: auto auto auto;
  }
  .dock small {
    grid-column: 1 / -1;
    justify-self: center;
  }
}
@media (max-width: 700px) {
  .dock {
    flex-wrap: wrap;
    gap: 8px;
  }
  .dock nav {
    order: 4;
  }
  .dock small {
    display: none;
  }
  .dock .quickbar {
    flex: 0 1 105px;
    padding: 5px;
  }
  .controls .fast {
    gap: 5px;
    padding: 6px;
  }
  .controls .fast button {
    padding: 0 7px;
  }
  .controls .fast button span {
    display: none;
  }
}
.controls aside .mix-music-pane {
  display: grid;
  grid-template-columns: 1fr;
  gap: 7px;
  padding: 10px;
  background: #ffffff07;
  border: 1px solid #ffffff12;
  border-radius: 16px;
}
.controls aside .mix-track-name {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.controls aside .mix-track-name > div {
  display: grid;
  grid-template-columns: 1fr;
  min-width: 0;
  gap: 4px;
}
.mix-track-name span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
  color: #e8e1d5;
  font-size: 12px;
}
.mix-track-name small,
.channel-name small {
  display: block;
  padding: 0;
  text-align: left;
  background: none;
  color: #c2c9c4;
  font-size: 11px;
}
.mix-background-head {
  gap: 8px;
}
.mix-background-head strong {
  font-size: 13px;
  font-weight: 500;
}
.controls aside .mix-background-status {
  display: grid;
  grid-template-columns: 1fr;
  gap: 4px;
  min-width: 0;
}
.mix-background-status small {
  font-size: 11px;
  color: #c2c9c4;
  background: none;
  padding: 0;
  text-align: left;
}
.controls aside .mix-preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.mix-presets {
  background: #ffffff07;
  border-radius: 12px;
  padding: 0 8px 6px;
}
.channel-name {
  display: block;
  min-width: 0;
}
.channel-name small {
  margin-top: 4px;
}

/* First-use choices sit above the ordinary dock, never inside the capture
 * stage. They are removed on start instead of taking up listening space. */
.start-choices {
  grid-column: 1 / -1;
  flex: 1 0 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  width: min(100%, 490px);
  gap: 7px;
  padding: 6px;
  border: 1px solid #ffffff1e;
  border-radius: 20px;
  background: #141920e8;
  box-shadow: 0 6px 30px #10142024;
}
.start-choices button {
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  min-height: 58px;
  border-radius: 14px;
  padding: 9px 6px;
  font-size: 14px;
  line-height: 1.25;
  color: #f6eee4;
  background: #ffffff0a;
}
.start-choices .start-focus {
  color: #30251d;
  background: #ffe1c1;
}
.start-choices .start-focus:hover {
  background: #ffcf9e;
}
.start-choices .start-quiet {
  background: #37544d88;
}
.start-choices .start-quiet:hover {
  background: #48685fb0;
}
.start-caption {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.72;
  font-size: 11px;
  font-weight: 400;
}
@media (max-width: 700px) {
  .start-choices {
    order: -1;
    flex-basis: 100%;
  }
}
@media (max-width: 375px) {
  .start-choices {
    padding: 5px;
    gap: 5px;
  }
  .start-choices button {
    padding: 7px 4px;
    font-size: 12px;
  }
  .start-caption {
    font-size: 10px;
  }
}
@media (max-height: 500px) {
  .start-choices button {
    min-height: 48px;
    padding: 6px 4px;
  }
}
</style>
