"""Landing-path regression against a built static entry (no external music).

Use ONBOARDING_DIST=/path/to/isolated/dist if not the normal dist folder.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import os, subprocess, re
from playwright.sync_api import sync_playwright, expect

dist = Path(os.getenv("ONBOARDING_DIST", "dist")).resolve()
proof = Path(os.getenv("ONBOARDING_PROOF", "proof")).resolve()
proof.mkdir(parents=True, exist_ok=True)
assert (dist / "index.html").exists(), "Build production entry first"

with TemporaryDirectory() as td, sync_playwright() as pw:
    temp = Path(td)
    (temp / "pure-music").symlink_to(dist, target_is_directory=True)
    tone = temp / "fixture.mp3"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi",
                    "-i", "sine=frequency=330:duration=8", str(tone)], check=True)
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=td, **kw)
        def translate_path(self, path):
            if "/music/" in path and path.split("?")[0].endswith(".mp3"):
                return str(tone)
            return super().translate_path(path)
        def log_message(self, *args): pass
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/pure-music/"
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
                                  args=["--no-sandbox", "--disable-dev-shm-usage"])
    errors = []
    init = """(() => {
      const OldAudio=window.Audio;
      window.decks=[];
      window.Audio=function(...args){const a=new OldAudio(...args);decks.push(a);return a};
      window.Audio.prototype=OldAudio.prototype;
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(out,...args){
        if(out instanceof AudioDestinationNode){
          window.checkMeter=this.context.createAnalyser();
          connect.call(this,window.checkMeter);
        }
        return connect.call(this,out,...args);
      };
      window.rms=()=>{if(!window.checkMeter) return 0;
        const a=new Float32Array(checkMeter.fftSize);
        checkMeter.getFloatTimeDomainData(a);
        return Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
      };
    })()"""
    def page(width, height):
        p = browser.new_page(viewport={"width":width,"height":height})
        p.on("pageerror",lambda e: errors.append(str(e)))
        p.add_init_script(init)
        p.set_default_timeout(12000)
        p.goto(url)
        expect(p.locator(".start-choices")).to_be_visible()
        assert p.evaluate("rms()===0 && decks.every(a=>a.paused)")
        return p
    def choose(p, label):
        p.locator(".start-choices").get_by_role("button", name=re.compile(label)).click()
        expect(p.locator(".start-choices")).to_have_count(0)
    def session(p):
        return p.evaluate("JSON.parse(localStorage.getItem('pure.session.1'))")
    # Landing controls remain inline and fully tappable on narrow devices.
    for w,h in [(320,640),(390,844),(844,390),(1365,900)]:
        p=page(w,h)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        bounds=p.locator(".start-choices").bounding_box()

        assert bounds["x"] >= -0.5 and bounds["x"]+bounds["width"] <= w+.5 and bounds["y"] >= 0 and bounds["y"]+bounds["height"] <= h+.5
        for button in p.locator(".start-choices button").all():
            assert button.bounding_box()["height"] >= 44
        p.screenshot(path=proof/f"onboarding-{w}x{h}.png")
        p.close()
    p = page(390,844)
    choose(p, "45 分钟专注")
    p.wait_for_function("rms()>.002 && decks.every(a=>a.paused)")
    s=session(p)
    assert s["theme"]==1 and s["mix"]==[11,9] and not s["musicWanted"]
    p.get_by_role("button",name="专注",exact=True).click()
    expect(p.locator(".readout")).to_contain_text(re.compile(r"(45:00|44:5\d)"))
    expect(p.get_by_role("button",name="暂停计时",exact=True)).to_be_visible()
    p.close()
    p=page(390,844)
    choose(p,"安静背景")
    p.wait_for_function("rms()>.002 && decks.every(a=>a.paused)")
    s=session(p)
    assert s["theme"]==2 and s["mix"]==[2,13] and not s["musicWanted"]
    p.get_by_role("button",name="专注",exact=True).click()
    expect(p.locator(".readout")).to_contain_text("当地时间")
    p.get_by_title("关闭专注").click()
    # Fallback with no named atmosphere restores the last preference, but a
    # reload itself remains silent; even a Still layout keeps the choices visible.
    p.reload()
    expect(p.locator(".start-choices")).to_contain_text("上次 · 森林晨读")
    p.wait_for_timeout(3500)
    expect(p.locator(".start-choices")).to_be_visible()
    assert p.evaluate("rms()===0 && decks.every(a=>a.paused)")
    choose(p,"继续我的氛围")
    p.wait_for_function("rms()>.002 && decks.every(a=>a.paused)")
    assert session(p)["mix"]==[2,13]
    # The named-atmosphere entry restores exactly the latest saved preset.
    p.get_by_role("button",name="场景",exact=True).click()
    p.get_by_role("button",name="我的氛围",exact=True).click()
    p.get_by_label("氛围名称").fill("专属森林")
    p.get_by_role("button",name="保存当前",exact=True).click()
    expect(p.get_by_text("专属森林",exact=True)).to_be_visible()
    p.get_by_title("关闭场景").click()
    p.reload()
    expect(p.locator(".start-choices")).to_contain_text("最近保存 · 专属森林")
    choose(p,"继续我的氛围")
    p.wait_for_function("rms()>.002 && decks.every(a=>a.paused)")
    assert session(p)["theme"]==2 and session(p)["mix"]==[2,13]
    p.close()
    # Fresh continue is an explicit user gesture and has a useful default.
    p=page(1365,900)
    expect(p.locator(".start-choices")).to_contain_text("默认 · 雨夜书房")
    choose(p,"继续我的氛围")
    p.wait_for_function("rms()>.002")
    p.close()
    # Neither recording workbench nor locked output is a landing card.
    p=page(1365,900)
    p.get_by_title("录制工作台").click()
    expect(p.locator(".start-choices")).to_have_count(0)
    p.get_by_title("关闭录制").click()
    expect(p.locator(".start-choices")).to_be_visible()
    p.get_by_title("锁定输出 R").click()
    expect(p.locator(".controls")).to_have_count(0)
    expect(p.locator(".start-choices")).to_have_count(0)
    p.keyboard.press("r")
    expect(p.locator(".start-choices")).to_be_visible()
    p.close()
    assert not errors, errors
    print("PASS landing 4 viewports, no autoplay, explicit focus/quiet, last/saved/default resume, recording isolation")
    browser.close()
    server.shutdown()
