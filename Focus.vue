<script setup lang="ts">
import {
  digits,
  focus,
  timer,
  end,
  remaining,
  wall,
  prefs,
  keepAwake,
  awake,
  awakeWanted,
  wakePending,
  wakeNote,
  timerText,
  todayFocus,
  toggleReminder,
  planRounds,
} from "./studio";
import { studyPresets, startStudyPreset } from "./session";
function quick(n: number) {
  wall();
  timer.type = 0;
  timer.stop = false;
  prefs.minutes = n;
  focus(true);
}
</script>
<template>
  <div class="readout">
    {{ digits }} <span>{{ timerText || "当地时间" }}</span>
  </div>
  <p>
    今日专注 · {{ todayFocus.sessions }} 次 /
    {{ todayFocus.minutes }} 分钟（仅本机）
  </p>
  <div class="study-presets">
    <strong>伴学氛围</strong>
    <p>一键换画面、只听背景音并开始计时，不删除现有歌单。</p>
    <button
      v-for="(preset, i) in studyPresets"
      :key="preset.name"
      class="study-preset"
      @click="startStudyPreset(i)"
    >
      <span
        >{{ preset.name }}<small>{{ preset.desc }}</small></span
      >
      <span>{{ preset.minutes }} 分钟</span>
    </button>
  </div>
  <div class="tabs">
    <button
      v-for="(t, i) in ['倒计时', '正计时', '番茄循环']"
      :key="t"
      :aria-pressed="timer.type === i"
      @click="
        wall();
        timer.type = i;
      "
    >
      {{ t }}
    </button>
  </div>
  <div class="focus-quick" v-if="timer.type === 0">
    <button v-for="n in [25, 50, 60, 120]" :key="n" @click="quick(n)">
      专注 {{ n }} 分
    </button>
  </div>
  <label v-if="timer.type !== 1"
    >专注分钟<input
      type="number"
      v-model.number="prefs.minutes"
      min="1"
      max="180"
      :disabled="!!end || (remaining !== null && remaining > 0)"
  /></label>
  <label v-if="timer.type === 2"
    >休息分钟<input
      type="number"
      min="1"
      max="60"
      v-model.number="timer.rest"
      :disabled="!!end || (remaining !== null && remaining > 0)"
  /></label>
  <div v-if="timer.type === 2" class="tabs" aria-label="番茄轮数">
    <button
      v-for="n in [0, 2, 4]"
      :key="n"
      :aria-pressed="planRounds === n"
      :disabled="remaining !== null && remaining > 0"
      @click="planRounds = n"
    >
      {{ n ? n + " 轮" : "持续" }}
    </button>
  </div>
  <p v-if="!end && remaining !== null && remaining > 0 && timer.type !== 1">
    暂停保留本轮时长。更改时长请先切回时钟。
  </p>
  <div>
    <button class="primary" @click="focus()">
      {{
        end ? "暂停计时" : remaining ? "继续计时" : "开始计时"
      }}</button><button @click="focus(true)">重计</button
    ><button @click="wall">时钟</button>
  </div>
  <button
    v-if="timer.type === 0"
    :aria-pressed="timer.stop"
    @click="timer.stop = !timer.stop"
  >
    到时{{
      timer.stop ? "最后 30 秒渐弱并暂停全部声音" : "仅停止计时，声音继续"
    }}
  </button>
  <p v-if="timer.type === 2">
    专注与休息交替，声音持续。有限轮次包含最后一次休息；点时钟结束或重新选轮数。
  </p>
  <button
    v-if="timer.type !== 1"
    :aria-pressed="timer.remind"
    @click="toggleReminder"
  >
    结束提示音 · {{ timer.remind ? "开" : "关" }}（睡眠停止或录制时静音）
  </button>
  <button :aria-pressed="awakeWanted" @click="keepAwake">
    保持屏幕常亮 ·
    {{ awake ? "开" : wakePending ? "申请中" : awakeWanted ? "待恢复" : "关" }}
  </button>
  <p v-if="wakeNote">{{ wakeNote }}</p>
</template>

<style>
.controls aside .study-presets {
  display: grid;
  grid-template-columns: 1fr;
  gap: 7px;
  background: #ffffff08;
  border: 1px solid #ffffff12;
  padding: 10px;
  border-radius: 17px;
}
.study-preset {
  justify-content: space-between;
  text-align: left;
  gap: 8px;
  font-size: 13px;
  min-height: 52px;
}
.study-preset small {
  display: block;
  margin-top: 4px;
  padding: 0;
  text-align: left;
  color: #d3d4ce;
  background: none;
  font-size: 11px;
}
.controls aside .focus-quick {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
</style>
