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
  AudioLines,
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
import { demo } from "./demo";
import {
  editQueue,
  mode,
  activeSounds,
  sound,
  level,
  setLevel,
  levels,
  setTrackLevel,
  silence,
} from "./player";
import { categories, sounds } from "./nature";
const mixer = ref(false),
  category = ref(0);
const panel = ref(false),
  photos = ref(["", "", ""]),
  bg = computed(() => photos.value[prefs.scene]);
const resetPhoto = () => {
  photoToken++;
  URL.revokeObjectURL(bg.value);
  photos.value[prefs.scene] = "";
};
const vertical = toRef(prefs, "vertical"),
  locked = ref(false),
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
      !mixer.value &&
      !queue.value &&
      (current.value || prefs.scene === 1 || activeSounds.value.length) &&
      !panel.value &&
      !error.value &&
      !document.querySelector(":focus-visible,nav:hover")
    )
      hidden.value = true;
  }, 3000);
}
function lock() {
  locked.value = !locked.value;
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
  const target = prefs.scene,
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
  if (locked.value) return;
  wake();
  const pic = files.find((f) => f.type.startsWith("image/"));
  if (pic) void image(pic);
  const audio = files.filter((f) => !f.type.startsWith("image/"));
  if (audio.length && list.value.length === 1 && current.value?.sample) clear();
  add(audio);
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
  if (k === "r" && !e.repeat) return lock();
  if (locked.value) return;
  wake();
  if (k === "h") {
    mixer.value = false;
    queue.value = false;
    panel.value = false;
    hidden.value = true;
  }
  if (k === "f") full();
  if (k === "escape") {
    mixer.value = false;
    queue.value = false;
    panel.value = false;
  }
  if (e.target instanceof HTMLInputElement) return;
  if (k === " " && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    playDemo();
  }
  if (k === "arrowright" || k === "arrowleft")
    seek(position.value + (k === "arrowright" ? 5 : -5));
  if (k === "arrowup" || k === "arrowdown")
    loud(volume.value + (k === "arrowup" ? 0.05 : -0.05));
};
function playDemo() {
  if (!current.value) add([demo()], true);
  else toggle();
}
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
  draw(stage.value.canvas, () => v.value.hue);
  wake();
});
watch(
  () => prefs.scene,
  () => {
    photoToken++;
    wake();
  },
);
</script>
<template>
  <div
    class="room"
    :class="{ locked }"
    @contextmenu="locked && $event.preventDefault()"
  >
    <Stage
      ref="stage"
      :vertical="vertical"
      :playing="playing"
      :title="current?.title || (activeSounds.length ? '' : '暮色航线')"
      :artist="current?.artist || (activeSounds.length ? '' : 'Dusk Passage')"
      :cover="current?.cover"
      :bg="bg"
      :progress="percent"
      :time="fmt(position)"
      :total="fmt(duration)"
      :wave="v.wave"
    />
    <div v-if="!locked" class="controls" :class="{ hidden }" @focusin="wake">
      <input
        hidden
        type="file"
        ref="music"
        multiple
        accept="audio/*"
        @change="input"
      />
      <input hidden type="file" ref="photo" accept="image/*" @change="input" />
      <div v-if="!mixer && !queue && !panel" class="switcher">
        <button
          v-for="(name, i) in names"
          :key="name"
          :aria-pressed="prefs.scene === i"
          @click="prefs.scene = i"
        >
          {{ ["黑胶", "静谧", "远景"][i] }} <span>{{ name }}</span>
        </button>
        <button
          title="画面与计时"
          @click="
            queue = false;
            panel = !panel;
          "
        >
          调画面 · 计时
        </button>
      </div>
      <aside class="settings" v-if="panel">
        <header>
          构图 · {{ names[prefs.scene]
          }}<button @click="backgroundOnly">纯背景</button
          ><button title="关闭设置" @click="panel = false"><X /></button>
        </header>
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
        <div>
          <button v-if="bg" @click="resetPhoto">恢复插画</button
          ><button @click="wall">实时时钟</button>
        </div>
        <div>
          <input
            aria-label="专注分钟"
            type="number"
            min="1"
            max="180"
            v-model.number="prefs.minutes"
          />分钟<button @click="focus()">
            {{ end ? "暂停计时" : remaining ? "继续计时" : "开始专注" }}</button
          ><button @click="focus(true)">重新开始</button>
        </div>
      </aside>
      <aside v-if="queue">
        <header>
          我的歌单 · {{ list.length
          }}<button
            @click="
              clear();
              queue = false;
            "
          >
            清空</button
          ><button title="关闭" @click="queue = false"><X /></button>
        </header>
        <div class="music-actions">
          <button title="添加音乐" @click="music?.click()">
            <FolderPlus />导入音乐</button
          ><button v-if="!current" @click="playDemo">试听原创示例</button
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
        <p v-else>选择或拖入本地音乐，文件仅在本机播放。</p>
        <div class="songRow" v-for="(t, i) in list" :key="i">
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
          ><button title="移除" @click="editQueue(i, false)">×</button>
        </div>
      </aside>
      <div v-if="error" role="alert">
        {{ error }}<button @click="error = ''"><X /></button>
      </div>
      <aside v-if="mixer" class="mixer" aria-label="背景音混音器">
        <header>
          <strong>背景音 · 白噪音</strong
          ><button @click="silence" :disabled="!activeSounds.length">
            全部关闭</button
          ><button title="关闭背景音面板" @click="mixer = false"><X /></button>
        </header>
        <label class="master"
          >总音量<input
            type="range"
            aria-label="背景音总音量"
            min="0"
            max="1"
            step=".01"
            :value="level"
            @input="setLevel(Number(($event.target as HTMLInputElement).value))"
          />{{ Math.round(level * 100) }}%</label
        >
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
            :aria-pressed="activeSounds.includes(id)"
            :disabled="activeSounds.length >= 3 && !activeSounds.includes(id)"
            @click="sound(id)"
          >
            <span>{{ activeSounds.includes(id) ? "✓" : "＋" }}</span>{{
              sounds[id]
            }}
          </button>
        </div>
        <p>
          原创合成 · 可叠加 {{ activeSounds.length }} / 3　{{
            activeSounds.length === 3 ? "先关闭一种再添加" : ""
          }}
        </p>
        <div class="channel" v-for="id in activeSounds" :key="id">
          <label
            >{{ sounds[id]
            }}<input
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
          /></label>
          <button :title="'关闭' + sounds[id]" @click="sound(id)"><X /></button>
        </div>
      </aside>
      <div v-if="!mixer && !panel && !queue" class="dock">
        <div class="entry">
          <button @click="queue = true" title="播放列表">
            <ListMusic />音乐 · 我的歌单
          </button>
          <button class="openMix" title="背景音" @click="mixer = true">
            <AudioLines />背景音{{
              activeSounds.length ? " · " + activeSounds.length : " · 白噪音"
            }}
          </button>
        </div>
        <nav>
          <button title="上一首" @click="advance(-1)" :disabled="!current">
            <SkipBack />
          </button>
          <button
            class="primary"
            :title="playing ? '暂停' : '播放'"
            @click="playDemo()"
          >
            <Pause v-if="playing" /><Play v-else />
          </button>
          <button title="下一首" @click="advance(1)" :disabled="!current">
            <SkipForward />
          </button>
          <button title="全屏 F" @click="full"><Maximize /></button>
          <button title="锁定输出 R" @click="lock"><Lock />锁定</button>
        </nav>
        <small>锁定后按 R 或长按 1.5 秒退出 · 录屏与音轨请在外部开启</small>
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
</style>
