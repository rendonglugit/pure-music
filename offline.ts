import { computed, ref } from "vue";
import { tracks } from "./collection";
export const offlineReady = ref(false),
  cachedCount = ref(0),
  caching = ref(false),
  offlineNotice = ref(""),
  online = ref(navigator.onLine),
  installAvailable = ref(false);
export const offlineAvailable =
  typeof caches !== "undefined" && "serviceWorker" in navigator;
export const installed = ref(
  matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
);
const cacheName = "pure-music-library-v1";
const musicUrl = (i: number) =>
  new URL(
    import.meta.env.BASE_URL.replace(/\/$/, "") +
      "/music/" +
      tracks[i].id +
      ".mp3",
    document.baseURI,
  ).href;
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
let prompt: InstallPrompt | undefined;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  prompt = e as InstallPrompt;
  installAvailable.value = true;
});
window.addEventListener("appinstalled", () => {
  installed.value = true;
  installAvailable.value = false;
  prompt = undefined;
});
window.addEventListener("online", () => (online.value = true));
window.addEventListener("offline", () => (online.value = false));
export async function installApp() {
  if (prompt) {
    const p = prompt;
    prompt = undefined;
    installAvailable.value = false;
    try {
      await p.prompt();
      const c = await p.userChoice;
      if (c.outcome === "accepted")
        offlineNotice.value = "已接受安装，请查看主屏幕";
    } catch {
      offlineNotice.value = "可从浏览器菜单添加到主屏幕";
    }
  } else
    offlineNotice.value =
      "浏览器支持时，在菜单或分享菜单选择“安装应用 / 添加到主屏幕”。";
}
export async function refreshCache() {
  if (!offlineAvailable) return;
  try {
    const cache = await caches.open(cacheName);
    const results = await Promise.all(
      tracks.map((_, i) => cache.match(musicUrl(i))),
    );
    cachedCount.value = results.filter(Boolean).length;
  } catch {
    offlineNotice.value = "无法访问离线存储";
  }
}
export async function cacheMusic() {
  if (!offlineAvailable || caching.value) return;
  if (!navigator.onLine) {
    offlineNotice.value = "请联网后下载精选音乐";
    return;
  }
  caching.value = true;
  offlineNotice.value = "下载内置曲库中…";
  try {
    const cache = await caches.open(cacheName);
    for (let i = 0; i < tracks.length; i++) {
      const url = musicUrl(i);
      if (!(await cache.match(url))) {
        const resp = await fetch(url);
        if (
          !resp.ok ||
          resp.status !== 200 ||
          !(resp.headers.get("content-type") || "").match(/audio|octet-stream/i)
        )
          throw Error();
        await cache.put(url, resp);
      }
      await refreshCache();
    }
    offlineNotice.value = `${tracks.length} 首内置音乐已缓存，可断网播放。`;
  } catch {
    offlineNotice.value = "部分音乐未下载，联网后可重试；已缓存的曲目保留。";
  } finally {
    caching.value = false;
    await refreshCache();
  }
}
export async function removeOffline() {
  if (!offlineAvailable || caching.value) return;
  try {
    await caches.delete(cacheName);
    await refreshCache();
    offlineNotice.value = "已移除下载的音乐，网页缓存仍保留";
  } catch {
    offlineNotice.value = "无法清理缓存";
  }
}
if (offlineAvailable && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker
      .register(new URL(import.meta.env.BASE_URL + "sw.js", document.baseURI))
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        offlineReady.value = true;
        void refreshCache();
      })
      .catch(() => {
        offlineNotice.value = "浏览器未允许离线网页缓存";
      });
  });
} else if (offlineAvailable) void refreshCache();
