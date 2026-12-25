<script setup lang="ts">
import { computed, ref } from "vue";
import { themes } from "./collection";
import roomThumb from "./art/room-thumb.webp";
import forestThumb from "./art/forest-thumb.webp";
import vinylThumb from "./art/vinyl-thumb.webp";
import {
  theme,
  themeId,
  recentScenes,
  starredScenes,
  starScene,
} from "./session";
import {
  atmospheres,
  favoriteNotice,
  saveAtmosphere,
  removeAtmosphere,
  type Atmosphere,
} from "./favorites";
import { sounds } from "./nature";
import { now } from "./studio";
const recommended = computed(() => {
  const h = new Date(now.value).getHours();
  return h >= 6 && h < 11
    ? 2
    : h >= 11 && h < 17
      ? 4
      : h >= 17 && h < 20
        ? 0
        : 5;
});
const emit = defineEmits<{
  choose: [i: number, play: boolean];
  apply: [a: Atmosphere];
}>();
const tab = ref(0),
  name = ref("");
const ids = computed(() =>
  tab.value === 1
    ? starredScenes.value
    : tab.value === 2
      ? recentScenes.value
      : themes.map((_, i) => i),
);
const signatureThumbs: Record<number, string> = {
  1: roomThumb,
  2: forestThumb,
  6: vinylThumb,
};
const thumb = (i: number) =>
  signatureThumbs[i] || import.meta.env.BASE_URL + "thumbs/" + i + ".jpg";
function save() {
  saveAtmosphere(name.value || theme.value.name + " · 我的氛围");
  if (favoriteNotice.value.startsWith("已")) name.value = "";
}
</script>
<template>
  <div class="time-recommend" v-if="recommended !== themeId">
    <div>
      <small>此刻推荐 · 本地时间</small
      ><strong>{{ themes[recommended].name }}</strong>
    </div>
    <button @click="emit('choose', recommended, false)">只换画面</button>
  </div>
  <div class="scene-tabs" role="group" aria-label="场景筛选">
    <button
      v-for="(t, i) in ['全部', '收藏', '最近', '我的氛围']"
      :key="t"
      :aria-pressed="tab === i"
      @click="tab = i"
    >
      {{ t }}
    </button>
  </div>
  <template v-if="tab !== 3">
    <p v-if="!ids.length">
      {{
        tab === 1 ? "点场景右上方的星标收藏。" : "使用过的场景会出现在这里。"
      }}
    </p>
    <div class="scene-cards">
      <article
        v-for="i in ids"
        :key="i"
        :class="{ chosen: i === themeId }"
        class="scene-card"
      >
        <button
          class="scene-art"
          :aria-label="'预览 ' + themes[i].name"
          @click="emit('choose', i, false)"
        >
          <img
            :src="thumb(i)"
            :alt="themes[i].name + ' 实际场景预览'"
            loading="lazy"
          />
        </button>
        <button
          class="scene-star"
          :aria-label="
            (starredScenes.includes(i) ? '取消收藏 ' : '收藏 ') + themes[i].name
          "
          :aria-pressed="starredScenes.includes(i)"
          @click="starScene(i)"
        >
          {{ starredScenes.includes(i) ? "★" : "☆" }}
        </button>
        <strong>{{ themes[i].name }}</strong>
        <p>{{ themes[i].desc }}</p>
        <div class="scene-actions">
          <button @click="emit('choose', i, false)">只换画面</button
          ><button class="primary" @click="emit('choose', i, true)">
            整套开始
          </button>
        </div>
      </article>
    </div>
    <p>
      只换画面保留音轨、计时和本地背景。整套开始会应用预设的音乐、混音及计时。
    </p>
  </template>
  <template v-else>
    <p>
      保存当前场景、音乐与背景音开关、音量、均衡及专注计划；不保存本地文件。仅恢复保存时正在运行的计时。
    </p>
    <div class="save-atmosphere">
      <input
        v-model="name"
        maxlength="28"
        placeholder="给这套氛围取名"
        aria-label="氛围名称"
      /><button class="primary" @click="save">保存当前</button>
    </div>
    <p role="status" v-if="favoriteNotice">{{ favoriteNotice }}</p>
    <div class="saved-card" v-for="a in atmospheres" :key="a.id">
      <img :src="thumb(a.config.theme)" alt="" />
      <div class="saved-text">
        <strong>{{ a.name }}</strong><small
          >{{ themes[a.config.theme].name }} ·
          {{ a.config.mix.map((i) => sounds[i]).join(" · ") || "无背景音"
          }}{{ a.timerOn ? " · 专注" : "" }}</small
        >
      </div>
      <button @click="emit('apply', a)">恢复并开始</button
      ><button :aria-label="'移除 ' + a.name" @click="removeAtmosphere(a.id)">
        ×
      </button>
    </div>
    <p v-if="!atmospheres.length">还没有收藏的个人氛围。</p>
  </template>
</template>
<style>
.controls aside .scene-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
.scene-tabs button {
  font-size: 12px;
  padding: 0 3px;
}
.controls aside .scene-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-items: stretch;
}
.scene-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 5px;
  background: #ffffff09;
  padding: 7px;
  border-radius: 16px;
  min-width: 0;
  overflow: hidden;
  border: 1px solid #ffffff0e;
}
.scene-card.chosen {
  border-color: #ffd3a7;
}
.scene-card strong {
  font-size: 14px;
  margin: 3px 2px 0;
}
.scene-card p {
  font-size: 11px;
  margin: 0 2px;
  min-height: 36px;
}
.scene-card .scene-art {
  display: block;
  width: 100%;
  padding: 0;
  border-radius: 10px;
  aspect-ratio: 16/9;
  overflow: hidden;
}
.scene-art img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}
.scene-card .scene-star {
  position: absolute;
  right: 8px;
  top: 8px;
  font-size: 18px;
  background: #1b1a23cc;
  min-width: 44px;
  min-height: 44px;
  z-index: 1;
}
.scene-card .scene-star[aria-pressed="true"] {
  color: #ffd08a;
  background: #15161de0;
}
.controls aside .scene-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  width: 100%;
  margin-top: auto;
}
.scene-actions button {
  padding: 0 3px;
  font-size: 11px;
  min-width: 0;
  white-space: nowrap;
}
.save-atmosphere {
  display: flex;
  gap: 8px;
}
.saved-card {
  display: grid !important;
  grid-template-columns: 52px minmax(0, 1fr) auto auto;
  gap: 6px !important;
  align-items: center;
  padding: 7px;
  background: #ffffff0b;
  border-radius: 12px;
}
.saved-card img {
  width: 52px;
  aspect-ratio: 4/3;
  object-fit: cover;
  border-radius: 7px;
}
.saved-card .saved-text {
  display: block;
  min-width: 0;
  overflow-wrap: anywhere;
}
.saved-card .saved-text small {
  display: block;
  background: none;
  padding: 0;
  text-align: left;
  font-size: 11px;
  color: #dcc8b2;
}
.saved-card button {
  font-size: 12px;
  padding: 0 5px;
}
.controls aside .saved-card button:last-child {
  width: 44px;
  padding: 0;
}
@media (max-width: 360px) {
  .controls aside .scene-cards {
    grid-template-columns: 1fr;
  }
  .scene-card p {
    min-height: 0;
  }
  .scene-card {
    display: grid;
    grid-template-columns: minmax(90px, 40%) minmax(0, 1fr);
    grid-template-rows: auto auto auto;
    align-items: center;
    gap: 5px 8px;
  }
  .scene-card .scene-art {
    grid-row: 1/4;
  }
  .scene-card .scene-star {
    top: 7px;
    left: 7px;
    right: auto;
  }
  .scene-card strong,
  .scene-card p,
  .scene-card .scene-actions {
    grid-column: 2;
  }
  .scene-card .scene-actions {
    grid-template-columns: 1fr;
    gap: 4px;
  }
  .scene-card .scene-actions button {
    font-size: 12px;
  }
  .saved-card {
    grid-template-columns: 44px minmax(0, 1fr) 44px;
  }
  .saved-card img {
    width: 44px;
  }
  .saved-card button:nth-last-child(2) {
    grid-column: 2/3;
    grid-row: 2;
  }
  .saved-card button:last-child {
    grid-column: 3;
    grid-row: 1/3;
  }
}
.controls aside .time-recommend {
  background: #27343b;
  border: 1px solid #ffffff17;
  border-radius: 16px;
  padding: 10px;
  gap: 8px;
}
.controls aside .time-recommend > div {
  display: grid;
  gap: 5px;
}
.time-recommend small {
  color: #c6d4d4;
  background: none;
  padding: 0;
}
</style>
