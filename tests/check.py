"""Production-entry smoke checks. Only independently generated test tones are served.
Actual licensed music is never read by this test, even on CI."""
from playwright.sync_api import sync_playwright, expect
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, os, json

dist = Path('dist').resolve()
proof = Path('proof').resolve()
proof.mkdir(exist_ok=True)
assert (dist / 'index.html').is_file(), 'Run npm run build first'

with TemporaryDirectory() as temp, sync_playwright() as pw:
    root = Path(temp)
    (root / 'pure-music').symlink_to(dist, target_is_directory=True)
    for name, freq in [('one', 330), ('two', 660)]:
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
                        '-i', f'sine=frequency={freq}:duration=12', '-metadata',
                        f'title=Test tone {name}', str(root / f'{name}.mp3')], check=True)
    (root / 'bad.mp3').write_bytes(b'not audio')
    (root / 'invalid.txt').write_text('not audio or image')
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kw):
            super().__init__(*args, directory=temp, **kw)
        def log_message(self, *args): pass
        def translate_path(self, path):
            if '/music/' in path and path.split('?')[0].endswith('.mp3'):
                # No actual repository music bytes enter the test.
                return str(root / 'one.mp3')
            return super().translate_path(path)
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1365,'height':900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""(() => {
      const Original = window.Audio;
      window.decks = [];
      window.Audio = function (...args) {
        const a = new Original(...args); decks.push(a); return a;
      };
      window.Audio.prototype = Original.prototype;
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function(out,...args) {
        if (out instanceof AudioDestinationNode) {
          window.meter = this.context.createAnalyser();
          connect.call(this, window.meter);
        }
        return connect.call(this,out,...args);
      };
      window.rms = () => {
        if (!window.meter) return 0;
        const data = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(data);
        return Math.sqrt(data.reduce((s,x)=>s+x*x,0)/data.length);
      };
      const realNow = Date.now;
      window.jump = new Date(2026, 11, 25, 12).getTime() - realNow();
      Date.now = () => realNow() + window.jump;
    })()""")
    page.set_default_timeout(10000)
    page.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    def btn(name): return page.get_by_role('button', name=name, exact=True)
    def click(name):
        page.mouse.move(1,1)
        btn(name).click()
    def title(name):
        page.mouse.move(1,1)
        page.get_by_title(name, exact=True).click()
    def shot(name):
        page.wait_for_timeout(300)
        page.screenshot(path=proof/f'{name}.png')
    def rms_above():
        page.wait_for_function('rms() > .002')
    def rms_silent():
        page.wait_for_function('rms() < .0001')
    expect(page.locator('main')).to_have_class(__import__('re').compile('immersive'))
    assert page.evaluate('!window.meter && Math.abs(document.querySelector("main").getBoundingClientRect().height-innerHeight)<2')
    click('场景')
    expect(page.locator('.scene-card')).to_have_count(7)
    expect(page.locator('.time-recommend')).to_contain_text('暖光咖啡馆')
    page.get_by_role('button', name='预览 森林晨读').click()
    expect(page.locator('.ambient-particles i')).to_have_count(12)
    page.emulate_media(reduced_motion='reduce')
    assert page.locator('.ambient-particles').evaluate('e=>getComputedStyle(e).display') == 'none'
    page.emulate_media(reduced_motion='no-preference')
    shot('daily-desktop')
    click('背景音')
    click('全部关闭')
    for name in ['窗边细雨', '远处海浪', '山间风声']:
        page.locator('.sounds button').filter(has_text=name).click()
    expect(page.locator('.sounds button[aria-pressed=true]')).to_have_count(3)
    expect(page.locator('.sounds button').filter(has_text='雷雨')).to_be_disabled()
    assert not page.evaluate('!!window.meter')
    click('只听背景音')
    rms_above()
    assert page.evaluate('decks.every(a=>a.paused)')
    page.get_by_label('背景音总音量').press('Home')
    rms_silent()
    click('适中')
    rms_above()
    title('关闭背景音面板')
    shot('daily-mix')
    page.get_by_label('总音量',exact=True).press('Home')
    rms_silent()
    page.get_by_label('总音量',exact=True).press('End')
    rms_above()
    click('全部暂停')
    rms_silent()
    click('开始')
    rms_above()
    click('全部暂停')
    rms_silent()
    print('PASS scene, reduced motion, paused mix, 3-source cap, independent master, resume', flush=True)

    title('音乐歌单')
    page.locator('input[type=file]').first.set_input_files([str(root/'one.mp3'),str(root/'bad.mp3'),str(root/'two.mp3')])
    expect(page.locator('main h1')).to_have_text('Test tone one')
    rms_above()
    page.locator('input[type=file]').first.set_input_files(str(root/'invalid.txt'))
    expect(page.get_by_role('alert')).to_contain_text('其他文件已忽略')
    expect(page.locator('.songRow')).to_have_count(3)
    page.get_by_role('alert').locator('button').click()
    title('下一首')
    expect(page.locator('main h1')).to_have_text('Test tone two')
    rms_above()
    assert page.evaluate('decks.filter(a=>!a.paused).length <= 2')
    # Enter capture while a transition may still be in flight.
    title('上一首')
    page.wait_for_function('decks.filter(a=>!a.paused).length===2')
    page.keyboard.press('r')
    expect(page.locator('.controls')).to_have_count(0)
    page.wait_for_function('decks.filter(a=>!a.paused).length<=1')
    assert not page.locator('main').evaluate('e=>e.classList.contains("immersive")')
    page.keyboard.press('r')
    page.wait_for_function('rms()>.002')
    click('全部暂停')
    rms_silent()
    print('PASS local MP3, invalid import preservation, failed track skip, capture cutover', flush=True)

    # Reminder must be routed to shared master, even when no music is playing.
    page.get_by_label('总音量',exact=True).press('Home')
    click('专注')
    page.get_by_label('专注分钟').fill('1')
    page.get_by_role('button', name=__import__('re').compile('结束提示音')).click()
    click('开始计时')
    page.evaluate('jump+=61000')
    expect(page.locator('.readout')).to_contain_text('00:00')
    assert page.evaluate("""async()=>{let peak=0;for(let i=0;i<10;i++){
      peak=Math.max(peak,rms()); await new Promise(r=>setTimeout(r,50))}
      return peak < .0001}""")
    click('时钟')
    title('关闭专注')
    page.get_by_label('总音量',exact=True).press('End')
    click('专注')
    click('开始计时')
    page.evaluate('jump+=61000')
    page.wait_for_function('rms()>.0005',timeout=2000)
    expect(page.locator('.readout')).to_contain_text('00:00')
    expect(page.locator('aside')).to_contain_text('今日专注 · 2 次 / 2 分钟')
    page.wait_for_timeout(1000)
    rms_silent()
    title('关闭专注')
    print('PASS muted and unmuted reminder, completion tally', flush=True)

    click('背景音')
    if btn('全部关闭').is_enabled(): click('全部关闭')
    click('噪音')
    page.locator('.sounds button').filter(has_text='白噪声').click()
    click('只听背景音')
    rms_above()
    title('关闭背景音面板')
    click('专注')
    page.get_by_role('button',name=__import__('re').compile('到时')).click()
    click('重计')
    page.wait_for_timeout(400)
    before=page.evaluate('rms()')
    page.evaluate('jump+=51000')
    page.wait_for_timeout(1500)
    after=page.evaluate('rms()')
    assert 0 < after < before * .65, (before,after)
    page.evaluate('jump+=12000')
    expect(page.locator('.readout')).to_contain_text('00:00')
    rms_silent()
    title('关闭专注')
    assert float(page.get_by_label('总音量',exact=True).input_value()) == 1
    click('开始')
    rms_above()
    click('全部暂停')
    print('PASS sleep fade, pause and same saved master gain on restart', flush=True)

    title('录制工作台')
    assert abs(page.locator('main').evaluate('e=>e.clientWidth/e.clientHeight') - 16/9)<.02
    shot('creator')
    with page.expect_popup() as popup_info:
        click('打开独立纯净窗口')
    popup=popup_info.value
    popup.wait_for_selector('main')
    assert popup.locator('button').count()==0
    popup.close()
    page.wait_for_timeout(900)
    expect(btn('打开独立纯净窗口')).to_be_visible()
    # Exported config contains no local filenames; validate legacy migration.
    page.locator('.creation-delivery summary').click()
    with page.expect_download() as export_info:
        click('导出配置')
    raw=json.loads(Path(export_info.value.path()).read_text())
    assert raw['version']==3 and len(raw['levels'])==15 and 'Test tone' not in json.dumps(raw)
    old={**raw,'version':2,'theme':3,'levels':raw['levels'][:11],'mix':[2]}
    legacy=root/'old.json';legacy.write_text(json.dumps(old))
    page.locator('input[accept=".json"]').set_input_files(str(legacy))
    click('确认应用')
    expect(page.locator('.now')).to_contain_text('海边黄昏')
    assert page.evaluate('decks.every(a=>a.paused)')
    title('录制工作台')
    page.locator('.creation-delivery summary').click()
    invalid=root/'invalid.json';invalid.write_text(json.dumps({**raw,'levels':[1]*11}))
    page.locator('input[accept=".json"]').set_input_files(str(invalid))
    expect(page.locator('.recorder')).to_contain_text('配置格式或版本无效')
    expect(btn('确认应用')).to_have_count(0)
    title('关闭录制面板')
    for w,h in [(320,640),(390,844),(600,720),(844,390)]:
        page.set_viewport_size({'width':w,'height':h})
        page.wait_for_timeout(100)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.mouse.move(1,1)
        assert page.locator('.dock').bounding_box()['width'] <= w+1
        click('场景')
        assert page.locator('aside').bounding_box()['width'] <= w
        title('关闭场景')
    shot('mobile-landscape')
    page.set_viewport_size({'width':390,'height':844})
    shot('mobile')
    # Old 11-channel session must migrate without losing favorites or master.
    page.evaluate("""()=>{const s=JSON.parse(localStorage.getItem('pure.session.1'));
      s.levels=s.levels.slice(0,11);s.mix=[2];s.theme=3;s.master=.31;
      localStorage.setItem('pure.session.1',JSON.stringify(s));}""")
    page.reload()
    expect(page.locator('.now')).to_contain_text('海边黄昏')
    assert page.evaluate('!window.meter')
    click('背景音')
    assert float(page.get_by_label('背景音总音量').input_value()) == .31
    assert page.locator('.sounds button').filter(has_text='溪流').get_attribute('aria-pressed') == 'true'
    click('全部关闭')
    page.locator('.sounds button').filter(has_text='窗边细雨').click()
    click('只听背景音')
    rms_above()
    print('PASS popup, fixed capture ratio, 4 viewport sizes, v0.7 session and v2 config migration', flush=True)
    # Audit every sound at the production entry, not just the first three.
    for group, names in [
        ('自然',['雨声','海浪','溪流','风吹树林','夜间虫鸣','雷雨','窗边细雨','远处海浪','山间风声']),
        ('室内',['篝火','风扇','车厢低频']),
        ('噪音',['白噪声','粉红噪声','棕噪声'])
    ]:
        click(group)
        for name in names:
            if btn('全部关闭').is_enabled(): click('全部关闭')
            rms_silent()
            page.locator('.sounds button').filter(has_text=__import__('re').compile('^[✓＋]'+name+'$')).click()
            click('只听背景音')
            rms_above()
    print('PASS all 15 procedural background sounds',flush=True)
    if os.getenv('LONG'):
        # Cross two longest-buffer loop durations with an ambience mix, while
        # checking the actual downstream audio analyser (not speaker volume).
        click('全部关闭')
        click('自然')
        for name in ['窗边细雨','远处海浪','山间风声']:
            page.locator('.sounds button').filter(has_text=__import__('re').compile('^[✓＋]'+name+'$')).click()
        click('只听背景音')
        rms_above()
        result=page.evaluate("""async()=>{let minimum=1;const started=performance.now();
          while(performance.now()-started<100000){
            minimum=Math.min(minimum,rms()); await new Promise(r=>setTimeout(r,200));
          }return {seconds:(performance.now()-started)/1000,minimum}}""")
        assert result['seconds']>=100 and result['minimum']>.001, result
        click('全部关闭')
        rms_silent()
        print('PASS 100-second 3-source loop smoke',result,flush=True)
    if btn('全部关闭').is_enabled(): click('全部关闭')
    rms_silent()
    page.wait_for_function('!!navigator.serviceWorker.controller', timeout=15000)
    page.context.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('main')).to_be_visible()
    assert page.evaluate('!window.meter')
    page.context.set_offline(False)
    print('PASS offline shell and silent reopening',flush=True)
    assert not errors, errors
    print('PASS Chromium',browser.version,flush=True)
    browser.close()
    server.shutdown()
