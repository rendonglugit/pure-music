<script setup lang="ts">
import { ref } from "vue";
import { X } from "lucide-vue-next";
import { prefs, view, labels } from "./studio";
import { volume, level, activeSounds, playing, current } from "./player";
import { sounds } from "./nature";
import {
  output,
  openOutput,
  closeOutput,
  delay,
  rolling,
  logToggle,
  timeline,
  safe,
  message,
} from "./creator";
import { downloadConfig, parseConfig } from "./config";
import { themes, credit } from "./collection";
const emit = defineEmits<{
  close: [];
  prepare: [];
  full: [];
  apply: [s: ReturnType<typeof parseConfig>];
}>();
const importing = ref<HTMLInputElement>();
const pending = ref<ReturnType<typeof parseConfig>>();
async function read(e: Event) {
  const field = e.target as HTMLInputElement,
    file = field.files?.[0];
  field.value = "";
  if (!file) return;
  pending.value = undefined;
  try {
    if (file.size > 8192) throw Error();
    pending.value = parseConfig(await file.text());
    message.value = "";
  } catch {
    message.value = "配置格式或版本无效，已保留现有设置";
  }
}
function save() {
  try {
    downloadConfig();
    message.value = "已导出无本地素材的配置";
  } catch {
    message.value = "请先检查计时分钟数";
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(timeline.value);
    message.value = "已复制时间轴和署名";
  } catch {
    message.value = "请选中时间轴文字手动复制";
  }
}
</script>
<template>
  <aside class="recorder">
    <header>
      录制准备<button title="关闭录制面板" @click="emit('close')"><X /></button>
    </header>
    <div>
      <button @click="prefs.vertical = !prefs.vertical">
        {{ prefs.vertical ? "9:16" : "16:9" }}</button
      ><button :aria-pressed="safe" @click="safe = !safe">安全区</button
      ><button @click="emit('full')">全屏</button>
    </div>
    <div class="layers">
      <button
        v-for="(label, k) in labels"
        :key="k"
        :aria-pressed="view[k]"
        @click="view[k] = !view[k]"
      >
        {{ label }}
      </button>
    </div>
    <p>
      音乐 · {{ playing ? current?.title : "未播放" }}　{{
        Math.round(volume * 100)
      }}%<br />背景音 ·
      {{ activeSounds.map((i) => sounds[i]).join(" / ") || "关闭" }}　{{
        Math.round(level * 100)
      }}%
    </p>
    <p>
      外部软件捕获画面，关闭采集光标。声音来自控制页，请采集控制页或系统音轨。锁定和倒计时不会启动录屏。
    </p>
    <div class="tabs">
      <button
        v-for="n in [0, 3, 5]"
        :key="n"
        :aria-pressed="delay === n"
        @click="delay = n"
      >
        {{ n ? n + " 秒" : "立即" }}
      </button>
    </div>
    <button class="primary" @click="emit('prepare')">
      锁定本页 · R 或长按 1.5 秒退出
    </button>
    <button @click="output ? closeOutput() : openOutput()">
      {{ output ? "关闭独立输出" : "打开独立纯净窗口" }}
    </button>
    <p v-if="output">
      独立窗口只显示画面。请保持本页可见，避免浏览器降低频谱刷新率。
    </p>
    <button :aria-pressed="rolling" @click="logToggle">
      {{
        rolling ? "停止时间轴" : timeline ? "重新开始时间轴" : "开始片段时间轴"
      }}
    </button>
    <p>
      按实际经过时间标记曲目起点，音乐暂停期间仍计时。重新开始清空旧记录。复制前检查本地曲名隐私。
    </p>
    <template v-if="timeline">
      <pre>{{ timeline }}</pre>
      <button @click="copy">复制时间轴和署名</button></template
    >
    <details v-if="current?.builtin !== undefined">
      <summary>当前曲目署名</summary>
      <pre>{{ credit(current.builtin) }}</pre>
    </details>
    <div>
      <button @click="save">导出配置</button
      ><button @click="importing?.click()">导入 JSON</button>
    </div>
    <input ref="importing" hidden type="file" accept=".json" @change="read" />
    <p>
      配置只含内置选择和参数，不含文件、路径、本地曲名或时间轴。应用时清空当前歌单和本地图片，停止计时并静音。
    </p>
    <template v-if="pending"
      ><strong
        >{{ themes[pending.theme].name }} ·
        {{ pending.portrait ? "竖屏" : "横屏" }}</strong
      >
      <div>
        <button @click="emit('apply', pending)">确认应用</button
        ><button @click="pending = undefined">取消</button>
      </div></template
    >
    <p role="status" v-if="message">{{ message }}</p>
  </aside>
</template>
