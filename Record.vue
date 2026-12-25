<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { X } from "lucide-vue-next";
import { prefs, view, labels } from "./studio";
import {
  volume,
  level,
  activeSounds,
  playing,
  current,
  outputVolume,
  mixReading,
  setOutput,
} from "./player";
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
  edit: [];
  apply: [s: ReturnType<typeof parseConfig>];
}>();
const importing = ref<HTMLInputElement>();
const db = ref(-Infinity),
  rmsDb = ref(-Infinity),
  actual = ref(""),
  outputLabel = computed(() =>
    prefs.vertical ? "1080 × 1920" : "1920 × 1080",
  );
let refresh = 0;
function readout() {
  const reading = mixReading();
  db.value = reading.peak;
  rmsDb.value = reading.rms;
  const el =
    output.value?.querySelector("main") || document.querySelector("main");
  if (el) {
    const b = el.getBoundingClientRect();
    actual.value = `${Math.round(b.width)} × ${Math.round(b.height)}`;
  }
}
onMounted(() => {
  readout();
  refresh = window.setInterval(readout, 250);
});
onUnmounted(() => {
  window.clearInterval(refresh);
  readSequence++;
});
const deliverText = computed(
  () =>
    timeline.value ||
    (current.value?.builtin !== undefined ? credit(current.value.builtin) : ""),
);
const pending = ref<ReturnType<typeof parseConfig>>();
let readSequence = 0;
async function read(e: Event) {
  const field = e.target as HTMLInputElement,
    file = field.files?.[0];
  field.value = "";
  if (!file) return;
  const token = ++readSequence;
  pending.value = undefined;
  try {
    if (file.size > 8192) throw Error();
    const parsed = parseConfig(await file.text());
    if (token !== readSequence) return;
    pending.value = parsed;
    message.value = "";
  } catch {
    if (token === readSequence)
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
    await navigator.clipboard.writeText(deliverText.value);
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
    <strong class="record-step">01 · 画幅与构图</strong>
    <p>
      目标画幅 {{ outputLabel }} · 当前画布 {{ actual || "读取中" }} CSS
      px（录制软件中设定实际分辨率）
    </p>
    <div>
      <button @click="prefs.vertical = !prefs.vertical">
        {{ prefs.vertical ? "9:16" : "16:9" }}</button><button
        :aria-pressed="safe"
        @click="safe = !safe"
      >
        安全区</button
      ><button @click="emit('full')">全屏</button>
    </div>
    <button @click="emit('edit')">编辑完整画面设置</button>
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
    <strong class="record-step">02 · 检查音轨</strong>
    <div class="record-meter">
      <meter
        min="-60"
        max="0"
        :value="Math.max(-60, Math.min(0, db))"
        aria-label="实际混音峰值电平"
      ></meter
      ><strong>{{
        Number.isFinite(db) && db >= -60
          ? db.toFixed(1) + " dBFS"
          : "未检测到声音"
      }}</strong>
    </div>
    <p>
      短时 RMS
      {{
        Number.isFinite(rmsDb) && rmsDb >= -60
          ? rmsDb.toFixed(1) + " dBFS"
          : "未检测到声音"
      }}
      · 仅用于相对能量参考，并非 LUFS 或真峰值。
    </p>
    <label
      >总音量<input
        type="range"
        aria-label="录制总音量"
        min="0"
        max="1"
        step=".01"
        :value="outputVolume"
        @input="setOutput(Number(($event.target as HTMLInputElement).value))"
      />
      {{ Math.round(outputVolume * 100) }}%</label
    >
    <p>
      <span v-if="db < -60"> · 若要录音，请先开始播放并确认外录软件音轨。</span>
    </p>
    <p>
      音乐 · {{ playing ? current?.title : "未播放" }}　{{
        Math.round(volume * 100)
      }}%<br />背景音 ·
      {{ activeSounds.map((i) => sounds[i]).join(" / ") || "关闭" }}　{{
        Math.round(level * 100)
      }}%
    </p>
    <p>
      专注模式支持 25 / 50 / 60 / 120
      分钟和有限番茄循环；在开始外录前设定即可。纯净输出仍只提供实时画面及控制页音轨。
    </p>
    <p>
      外部软件捕获画面，关闭采集光标。声音来自控制页，请采集控制页或系统音轨。锁定和倒计时不会启动录屏。
    </p>
    <strong class="record-step">03 · 纯净输出</strong>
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
    <details
      class="creation-delivery"
      :open="rolling || !!timeline || undefined"
    >
      <summary>创作交付 · 时间轴、署名与配置</summary>
      <button :aria-pressed="rolling" @click="logToggle">
        {{
          rolling
            ? "停止时间轴"
            : timeline
              ? "重新开始时间轴"
              : "开始片段时间轴"
        }}
      </button>
      <p>
        按实际经过时间标记曲目起点，音乐暂停期间仍计时。重新开始清空旧记录。复制前检查本地曲名隐私。
      </p>
      <template v-if="deliverText">
        <pre>{{ deliverText }}</pre>
        <button @click="copy">复制创作交付 · 时间轴与署名</button>
      </template>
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
    </details>
    <p role="status" v-if="message">{{ message }}</p>
  </aside>
</template>

<style>
.record-step {
  margin-top: 6px;
  padding-top: 9px;
  border-top: 1px solid #ffffff1a;
  color: #f8d2ab;
  font-size: 13px;
}
.record-meter {
  gap: 10px !important;
}
.record-meter meter {
  width: 100%;
  min-width: 50px;
  height: 20px;
  accent-color: #c2deb4;
}
.record-meter strong {
  font-size: 12px;
  white-space: nowrap;
  color: #c9ded0;
}
.creation-delivery {
  padding: 8px;
  border-radius: 12px;
  background: #ffffff07;
}
.creation-delivery button {
  margin: 5px 0;
}
.creation-delivery p {
  margin: 5px 0 !important;
}
.creation-delivery summary {
  font-size: 14px;
}
.creation-delivery div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
