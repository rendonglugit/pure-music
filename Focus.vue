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
  wakeNote,
  timerText,
  todayFocus,
  toggleReminder,
} from "./studio";
function quick(n: number) {
  wall();
  timer.type = 0;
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
  <div v-if="timer.type === 0">
    <button @click="quick(25)">专注 25 分</button
    ><button @click="quick(50)">专注 50 分</button>
  </div>
  <label v-if="timer.type !== 1"
    >专注分钟<input
      type="number"
      v-model.number="prefs.minutes"
      min="1"
      max="180"
      :disabled="!!end"
  /></label>
  <label v-if="timer.type === 2"
    >休息分钟<input
      type="number"
      min="1"
      max="60"
      v-model.number="timer.rest"
      :disabled="!!end"
  /></label>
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
  <p v-if="timer.type === 2">专注与休息交替循环，音乐持续。点时钟结束循环。</p>
  <button
    v-if="timer.type !== 1"
    :aria-pressed="timer.remind"
    @click="toggleReminder"
  >
    结束提示音 · {{ timer.remind ? "开" : "关" }}（睡眠停止或录制时静音）
  </button>
  <button :aria-pressed="awake" @click="keepAwake">
    保持屏幕常亮 · {{ awake ? "开" : "关" }}
  </button>
  <p v-if="wakeNote">{{ wakeNote }}</p>
</template>
