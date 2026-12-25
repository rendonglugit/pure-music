<script setup lang="ts">
import {
  offlineAvailable,
  offlineReady,
  online,
  cachedCount,
  caching,
  offlineNotice,
  installed,
  installAvailable,
  installApp,
  cacheMusic,
  removeOffline,
  refreshCache,
} from "./offline";
import { tracks, librarySize } from "./collection";
import { onMounted } from "vue";
onMounted(refreshCache);
</script>
<template>
  <details class="offline-panel">
    <summary>安装与离线使用 · {{ online ? "联网" : "离线" }}</summary>
    <p>
      网页和场景可离线使用。内置音乐需主动下载约
      {{
        Math.ceil(librarySize / 1048576)
      }}
      MiB，用户本地文件不进缓存；浏览器可能回收缓存。锁屏控制支持情况以设备为准。
    </p>
    <button v-if="!installed" @click="installApp">
      {{ installAvailable ? "安装 Pure Music" : "添加到主屏幕说明" }}
    </button>
    <p v-else>已安装到设备。</p>
    <div v-if="offlineAvailable" class="offline-actions">
      <button
        @click="cacheMusic"
        :disabled="
          caching || !online || cachedCount === tracks.length || !offlineReady
        "
      >
        {{
          caching
            ? "缓存中…"
            : cachedCount === tracks.length
              ? "音乐已下载"
              : "下载精选音乐"
        }}
        {{ cachedCount }}/{{ tracks.length }}</button
      ><button :disabled="caching || !cachedCount" @click="removeOffline">
        移除缓存
      </button>
    </div>
    <p v-if="!offlineAvailable || !offlineReady">
      当前浏览器的离线存储暂不可用。
    </p>
    <p role="status" v-if="offlineNotice">{{ offlineNotice }}</p>
  </details>
</template>
<style>
.offline-panel {
  display: flex;
  flex-direction: column;
  padding: 8px;
  border: 1px solid #ffffff15;
  border-radius: 12px;
}
.offline-panel p {
  margin: 5px 0 !important;
}
.offline-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.offline-panel button {
  margin-top: 5px;
}
</style>
