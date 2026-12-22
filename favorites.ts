import { ref, watch } from "vue";
import { settings, parseConfig } from "./config";
import { remaining } from "./studio";
import { sourceType, musicWanted } from "./session";
export type Atmosphere = {
  id: string;
  name: string;
  config: ReturnType<typeof settings>;
  timerOn: boolean;
  localMusic: boolean;
};
export const atmospheres = ref<Atmosphere[]>([]),
  favoriteNotice = ref("");
const key = "pure.atmospheres.1";
try {
  const data = JSON.parse(localStorage.getItem(key) || "[]");
  if (Array.isArray(data))
    for (const a of data.slice(0, 12))
      try {
        if (
          typeof a.id === "string" &&
          typeof a.name === "string" &&
          a.name.trim() &&
          a.name.length <= 28
        )
          atmospheres.value.push({
            id: a.id.slice(0, 64),
            name: a.name,
            config: parseConfig(JSON.stringify(a.config)),
            timerOn: a.timerOn === true,
            localMusic: a.localMusic === true,
          });
      } catch {}
} catch {}
watch(
  atmospheres,
  () => {
    try {
      localStorage.setItem(key, JSON.stringify(atmospheres.value));
    } catch {
      favoriteNotice.value = "本机存储不可用，本次会话仍可使用。";
    }
  },
  { deep: true },
);
export function saveAtmosphere(name: string) {
  name = name.trim().slice(0, 28);
  if (!name) {
    favoriteNotice.value = "请填写氛围名称";
    return;
  }
  if (atmospheres.value.length >= 12) {
    favoriteNotice.value = "最多保存 12 套，请先移除不再使用的组合";
    return;
  }
  try {
    const config = parseConfig(JSON.stringify(settings()));
    atmospheres.value.unshift({
      id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
      name,
      config,
      timerOn: remaining.value !== null,
      localMusic: sourceType.value === "local" && musicWanted.value,
    });
    favoriteNotice.value = "已保存当前氛围";
  } catch {
    favoriteNotice.value = "请先检查计时和画面参数";
  }
}
export function removeAtmosphere(id: string) {
  atmospheres.value = atmospheres.value.filter((a) => a.id !== id);
}
