import vue from "@vitejs/plugin-vue";
import type { Plugin } from "vite";
function offlineShell(): Plugin {
  return {
    name: "pure-offline-shell",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const files = [
        "./",
        "index.html",
        "manifest.webmanifest",
        "icon-192.png",
        "icon-512.png",
        ...Array.from({ length: 7 }, (_, i) => `thumbs/${i}.jpg`),
        ...Object.keys(bundle).filter((x) => x !== "index.html"),
      ];
      const version = Array.from(files.join("|"))
        .reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)
        .toString(36);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: `const SHELL='pure-music-shell-${version}', MUSIC='pure-music-library-v1', ROOT=self.registration.scope;
const shellFiles=${JSON.stringify(files)}.map(p=>new URL(p,ROOT).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(shellFiles))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pure-music-shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function cachedMusic(req){const url=new URL(req.url);const c=await caches.open(MUSIC);const r=await c.match(url.origin+url.pathname);if(!r)return fetch(req);const range=req.headers.get('range');if(!range)return r;const bytes=await r.arrayBuffer(),match=/^bytes=(\\d*)-(\\d*)$/.exec(range);if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}});let start=match[1]?Number(match[1]):Math.max(0,bytes.byteLength-Number(match[2]));let end=match[1]&&match[2]?Math.min(Number(match[2]),bytes.byteLength-1):bytes.byteLength-1;if(!Number.isFinite(start)||!Number.isFinite(end)||start>end||start<0||start>=bytes.byteLength)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.byteLength}});return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':r.headers.get('Content-Type')||'audio/mpeg','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+bytes.byteLength,'Accept-Ranges':'bytes'}})}
self.addEventListener('fetch',e=>{const req=e.request,url=new URL(req.url);if(req.method!=='GET'||!url.href.startsWith(ROOT))return;if(url.pathname.startsWith(new URL('music/',ROOT).pathname)){e.respondWith(cachedMusic(req));return;}if(req.mode==='navigate'){e.respondWith(fetch(req).catch(()=>caches.open(SHELL).then(c=>c.match(new URL('index.html',ROOT).href))));return;}e.respondWith(caches.open(SHELL).then(c=>c.match(req,{ignoreSearch:true})).then(r=>r||fetch(req)));});`,
      });
    },
  };
}
export default { plugins: [vue(), offlineShell()], base: "./" };
