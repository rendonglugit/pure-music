"""Signature composition regression: actual production Stage and real static art,
synthetic independent audio only. Capture both designed orientations, locked
canvas, and clean stage without changing any source scene or generated media.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import os, subprocess
from playwright.sync_api import sync_playwright, expect

dist = Path(os.getenv("SIGNATURE_DIST", "dist")).resolve()
proof = Path(os.getenv("SIGNATURE_PROOF", "proof")).resolve()
proof.mkdir(parents=True, exist_ok=True)
assert (dist / "index.html").exists()

with TemporaryDirectory() as td, sync_playwright() as pw:
    temp = Path(td)
    (temp/"pure-music").symlink_to(dist,target_is_directory=True)
    tone=temp/"fixture.mp3"
    subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i","sine=frequency=330:duration=90",str(tone)],check=True)
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*a,**kw):super().__init__(*a,directory=td,**kw)
        def translate_path(self,path):
            if "/music/" in path and path.split("?")[0].endswith(".mp3"):return str(tone)
            return super().translate_path(path)
        def log_message(self,*args):pass
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/pure-music/"
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--no-sandbox","--disable-dev-shm-usage"])
    errors=[]
    sources={}
    for orient,w,h in [("wide",1600,900),("portrait",900,1600)]:
        for key,name in [("room","雨夜书房"),("forest","森林晨读"),("vinyl","黑胶分享")]:
            p=browser.new_page(viewport={"width":w,"height":h})
            p.on("pageerror",lambda e:errors.append(str(e)))
            p.set_default_timeout(18000)
            p.goto(url)
            # Fresh start now showcases the signature room artwork.
            expect(p.locator('main.signature-room')).to_be_visible()
            p.wait_for_function("""() => {
              const im=document.querySelector('main .land-art.ready');
              return im && im.complete && im.naturalWidth>0;
            }""")
            p.get_by_role("button",name="场景",exact=True).click()
            card=p.locator('.scene-card').filter(has_text=name)
            card.get_by_role("button",name="整套开始",exact=True).click()
            expect(p.locator('main.signature-'+key)).to_be_visible()
            p.wait_for_timeout(1500) # old backdrop stays during the intended fade
            if key!="vinyl":
                p.wait_for_function("""() => {
                  const im=document.querySelector('main .land-art.ready');
                  return im && im.complete && im.naturalWidth>0;
                }""")
                meta=p.locator('main .land-art').evaluate("el=>({src:el.currentSrc,w:el.naturalWidth,h:el.naturalHeight})")
                assert (meta['w']>meta['h'])==(orient=="wide")
                sources[key,orient]=meta['src']
                expect(p.locator('main canvas.land')).to_have_count(0)
            else:
                expect(p.locator('main .land-art')).to_have_count(0)
                expect(p.locator('main .disc')).to_be_visible()
            p.wait_for_timeout(1500) # backdrop transition is 1.4 seconds
            p.keyboard.press("r")
            expect(p.locator(".controls")).to_have_count(0)
            expect(p.locator("main")).to_be_visible()
            # Check actual geometry in the locked 16:9 or 9:16 composition.
            bounds=p.locator("main").bounding_box()
            assert abs(bounds["width"]/bounds["height"]-(16/9 if orient=="wide" else 9/16))<.004
            for sel in ["main h1","main .clock","main .disc"]:
                loc=p.locator(sel)
                if loc.count() and loc.is_visible():
                    b=loc.bounding_box()
                    assert b["x"]>=bounds["x"]-1 and b["y"]>=bounds["y"]-1
                    assert b["x"]+b["width"]<=bounds["x"]+bounds["width"]+1
                    assert b["y"]+b["height"]<=bounds["y"]+bounds["height"]+1
            p.screenshot(path=proof/f"signature-{key}-{orient}.png")
            p.keyboard.press("r")
            expect(p.locator(".controls")).to_have_count(1)
            if key == "forest":
                p.get_by_title("音乐歌单",exact=True).click()
                p.locator('input[accept="audio/*"]').set_input_files(str(tone))
                p.get_by_label("修改曲名").fill("森林晨间的静谧光影与一段非常非常长的中文乐章标题用于检查稳定排版和安全区域")
                p.get_by_title("关闭",exact=True).click()
                p.keyboard.press("r")
                clock=p.locator("main .clock").bounding_box()
                title=p.locator("main h1").bounding_box()
                assert title and clock and title["y"]>=clock["y"]+clock["height"]-1
                assert title["x"]>=bounds["x"] and title["x"]+title["width"]<=bounds["x"]+bounds["width"]
                p.keyboard.press("r")
            if key=="room" and orient=="wide":
                p.get_by_title("录制工作台",exact=True).click()
                with p.expect_popup() as spawned:
                    p.get_by_role("button",name="打开独立纯净窗口",exact=True).click()
                popup=spawned.value
                popup.wait_for_function("""() => {
                  const im=document.querySelector('main .land-art.ready');return im&&im.naturalWidth>0;
                }""")
                assert popup.locator(".controls,button").count()==0
                popup.close()
            p.close()
    assert sources["room","wide"]!=sources["room","portrait"]
    assert sources["forest","wide"]!=sources["forest","portrait"]
    # The generated assets are part of the versioned offline shell, so a cold
    # offline reload does not silently replace them with fallback artwork.
    off=browser.new_page(viewport={"width":1600,"height":900})
    off.on("pageerror",lambda e:errors.append(str(e)))
    off.goto(url)
    off.wait_for_function('!!navigator.serviceWorker.controller',timeout=18000)
    off.context.set_offline(True)
    off.reload()
    off.wait_for_function("document.querySelector('main.signature-room .land-art.ready')?.naturalWidth>0")
    off.get_by_role("button",name="场景",exact=True).click()
    off.locator(".scene-card").filter(has_text="森林晨读").get_by_role("button",name="只换画面",exact=True).click()
    off.wait_for_function("document.querySelector('main.signature-forest .land-art.ready')?.currentSrc.includes('forest-wide')")
    off.context.set_offline(False)
    off.close()
    # Intentional network/decode failure: procedural scene remains available.
    fail=browser.new_page(viewport={"width":900,"height":1600})
    fail.on("pageerror",lambda e:errors.append(str(e)))
    fail.route("**/assets/room-*.webp",lambda route:route.abort())
    fail.goto(url)
    expect(fail.locator("main canvas.land")).to_be_visible()
    expect(fail.locator("main .land-art.ready")).to_have_count(0)
    fail.close()
    assert not errors,errors
    print("PASS six signature layouts, distinct orientation assets, long-title bounds, popup, offline art, procedural fallback")
    browser.close()
    server.shutdown()
