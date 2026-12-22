<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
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
  repeat,
} from "./player";
import Stage from "./Stage.vue";
const vertical = ref(innerWidth < innerHeight),
  locked = ref(false),
  hidden = ref(false),
  queue = ref(false),
  wave = ref(true),
  bg = ref("");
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
      !queue.value &&
      current.value &&
      !error.value &&
      !document.querySelector(":focus-visible,nav:hover")
    )
      hidden.value = true;
  }, 3000);
}
function lock() {
  locked.value = !locked.value;
  queue.value = false;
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
  const token = ++photoToken,
    url = URL.createObjectURL(file),
    img = new Image();
  img.src = url;
  try {
    await img.decode();
    if (token !== photoToken) {
      URL.revokeObjectURL(url);
      return;
    }
    URL.revokeObjectURL(bg.value);
    bg.value = url;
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
  add(files.filter((f) => !f.type.startsWith("image/")));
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
    e.target instanceof HTMLInputElement
  )
    return;
  const k = e.key.toLowerCase();
  if (k === "r" && !e.repeat) return lock();
  if (locked.value) return;
  wake();
  if (k === "h") {
    queue.value = false;
    hidden.value = true;
  }
  if (k === "f") full();
  if (k === "escape") queue.value = false;
  if (k === " " && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    toggle();
  }
  if (k === "arrowright" || k === "arrowleft")
    seek(position.value + (k === "arrowright" ? 5 : -5));
  if (k === "arrowup" || k === "arrowdown")
    loud(volume.value + (k === "arrowup" ? 0.05 : -0.05));
};
onMounted(() => draw(stage.value.canvas));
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
      :title="current?.title || 'Pure Music'"
      :artist="current?.artist || '暖暮  ·  Vinyl'"
      :cover="current?.cover"
      :bg="bg"
      :progress="percent"
      :time="fmt(position)"
      :total="fmt(duration)"
      :wave="wave"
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
      <aside v-if="queue">
        <header>
          播放列表 · {{ list.length
          }}<button
            @click="
              clear();
              queue = false;
            "
          >
            清空</button
          ><button title="关闭" @click="queue = false"><X /></button>
        </header>
        <p v-if="!list.length">拖入音乐或点击文件夹添加</p>
        <div v-for="(t, i) in list" :key="i">
          <button
            :class="{ on: index === i }"
            :title="'播放 ' + t.title"
            @click="select(i)"
          >
            {{ t.bad ? "!" : i + 1 }}</button><input
            aria-label="修改曲名"
            v-model="t.title"
            @input="t.edited = true"
          />
        </div>
      </aside>
      <div v-if="error" role="alert">
        {{ error }}<button @click="error = ''"><X /></button>
      </div>
      <button v-if="!current" class="invite" @click="music?.click()">
        ＋　选择或拖入本地音乐
      </button>
      <nav>
        <input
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
        <button title="添加音乐" @click="music?.click()"><FolderPlus /></button>
        <button title="播放列表" :class="{ on: queue }" @click="queue = !queue">
          <ListMusic />
        </button>
        <button
          title="列表循环"
          :class="{ on: repeat }"
          @click="repeat = !repeat"
        >
          <Repeat2 />
        </button>
        <button title="上一首" @click="advance(-1)"><SkipBack /></button>
        <button
          class="primary"
          :title="playing ? '暂停' : '播放'"
          @click="current ? toggle() : music?.click()"
        >
          <Pause v-if="playing" /><Play v-else />
        </button>
        <button title="下一首" @click="advance(1)"><SkipForward /></button>
        <label
          ><Volume2 /><input
            aria-label="音量"
            type="range"
            min="0"
            max="1"
            step=".01"
            :value="volume"
            @input="loud(Number(($event.target as HTMLInputElement).value))"
        /></label>
        <button title="背景图片" @click="photo?.click()"><Picture /></button>
        <button title="频谱" :class="{ on: wave }" @click="wave = !wave">
          <AudioLines />
        </button>
        <button title="比例" @click="vertical = !vertical">
          {{ vertical ? "9:16" : "16:9" }}
        </button>
        <button title="全屏 F" @click="full"><Maximize /></button>
        <button title="锁定输出 R" @click="lock"><Lock />锁定</button>
      </nav>
      <small>锁定后按 R 或长按 1.5 秒退出 · 录屏与音轨请在外部开启</small>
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
  position: fixed;
  bottom: 1.3dvh;
  display: grid;
  justify-items: center;
  gap: 10px;
  width: 100%;
  transition: opacity 0.18s;
  pointer-events: none;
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
nav,
aside,
[role="alert"],
.invite {
  background: #292522f5;
  border-radius: 32px;
  padding: 8px 16px;
  box-shadow: 0 8px 28px #32190726;
}
nav,
label,
header,
aside div,
[role="alert"] {
  display: flex;
  align-items: center;
}
nav {
  position: relative;
  flex-wrap: wrap;
  justify-content: center;
  max-width: calc(100vw - 44px);
  padding-top: 14px;
}
input {
  accent-color: #e9a47d;
  cursor: pointer;
}
input[type="range"] {
  width: 72px;
  height: 28px;
}
input.seek {
  position: absolute;
  top: -11px;
  width: 88%;
  height: 32px;
  margin: 0;
  background: transparent;
  appearance: none;
}
.seek::-webkit-slider-runnable-track {
  background: #ffffff44;
  height: 2px;
}
.seek::-webkit-slider-thumb {
  appearance: none;
  background: #f2c4a0;
  width: 10px;
  height: 10px;
  border-radius: 100%;
  margin-top: -4px;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  color: inherit;
  background: none;
  border: 0;
  min-width: 44px;
  height: 44px;
  border-radius: 24px;
  cursor: pointer;
}
button:hover {
  background: #ffffff21;
}
button.on {
  color: #ffb184;
}
.primary,
.invite,
.invite:hover {
  background: #ffe0c5;
  color: #382f29;
}
svg {
  width: 19px;
  stroke-width: 1.7;
}
label {
  margin: 0 14px;
}
aside {
  width: min(320px, 80vw);
  max-height: 42dvh;
  overflow: auto;
  border-radius: 18px;
}
header {
  justify-content: space-between;
}
aside input {
  width: 75%;
  padding: 8px;
  color: white;
  background: #ffffff10;
  border: 0;
  cursor: text;
}
small {
  color: white;
  background: #332820bb;
  padding: 4px 10px;
  border-radius: 16px;
  font-size: 11px;
  text-align: center;
}
[role="alert"] {
  max-width: 84vw;
  overflow-wrap: anywhere;
}
@media (max-width: 700px) {
  nav {
    border-radius: 20px;
  }
  label {
    margin: 0 3px;
  }
  input[type="range"]:not(.seek) {
    width: 54px;
  }
}
</style>
