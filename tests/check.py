"""Production-entry smoke checks. Legacy licensed music is substituted with
independent test tones; the four repository-generated originals play as built."""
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
                        '-i', f'sine=frequency={freq}:duration=30', '-metadata',
                        f'title=Test tone {name}', str(root / f'{name}.mp3')], check=True)
    (root / 'bad.mp3').write_bytes(b'not audio')
    (root / 'invalid.txt').write_text('not audio or image')
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kw):
            super().__init__(*args, directory=temp, **kw)
        def log_message(self, *args): pass
        def translate_path(self, path):
            if '/music/' in path and path.split('?')[0].endswith('.mp3') and '/music/pm-' not in path:
                # No actual repository music bytes enter the test.
                return str(root / 'one.mp3')
            return super().translate_path(path)
        def send_head(self):
            # Real long MP3 playback/seek requires the byte ranges provided by
            # GitHub Pages. SimpleHTTPRequestHandler alone ignores Range.
            from re import fullmatch
            fpath=self.translate_path(self.path)
            self.byte_range=None
            if '/music/pm-' in self.path and self.headers.get('Range') and os.path.isfile(fpath):
                size=os.path.getsize(fpath)
                match=fullmatch(r'bytes=(\d*)-(\d*)',self.headers['Range'])
                if not match or not any(match.groups()):
                    self.send_error(416);return None
                begin=int(match[1]) if match[1] else max(0,size-int(match[2]))
                end=min(int(match[2]),size-1) if match[1] and match[2] else size-1
                if begin>=size or end<begin:
                    self.send_error(416);return None
                self.send_response(206)
                self.send_header('Content-Type','audio/mpeg')
                self.send_header('Content-Range',f'bytes {begin}-{end}/{size}')
                self.send_header('Accept-Ranges','bytes')
                self.send_header('Content-Length',str(end-begin+1))
                self.end_headers()
                f=open(fpath,'rb');f.seek(begin);self.byte_range=end-begin+1
                return f
            return super().send_head()
        def copyfile(self, source, outputfile):
            if self.byte_range is None:return super().copyfile(source,outputfile)
            remain=self.byte_range
            while remain:
                data=source.read(min(65536,remain))
                if not data:break
                outputfile.write(data);remain-=len(data)
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1365,'height':900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    init_script = """(() => {
      const Original = window.Audio;
      window.decks = [];
      window.Audio = function (...args) {
        const a = new Original(...args); decks.push(a); return a;
      };
      window.Audio.prototype = Original.prototype;
      window.bufferStarts=0; window.liveBuffers=new Set(); window.peakBuffers=0;
      const startBuffer=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args) {
        const result=startBuffer.apply(this,args);
        window.bufferStarts++; liveBuffers.add(this);
        peakBuffers=Math.max(peakBuffers,liveBuffers.size);
        this.addEventListener('ended',()=>liveBuffers.delete(this),{once:true});
        return result;
      };
      window.deckParams=new WeakSet(); window.deckRamps=[]; window.matchParams=new Map(); window.deckOwners=new Map();
      const ramp=AudioParam.prototype.linearRampToValueAtTime;
      AudioParam.prototype.linearRampToValueAtTime=function(value,time){
        if(deckParams.has(this)) deckRamps.push(value);
        return ramp.call(this,value,time);
      };
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function(out,...args) {
        if (this instanceof MediaElementAudioSourceNode && out instanceof GainNode)
          { deckParams.add(out.gain); deckOwners.set(out,this.mediaElement); }
        if (deckOwners.has(this) && out instanceof GainNode) matchParams.set(deckOwners.get(this), out.gain);
        if (out instanceof AudioDestinationNode) {
          window.meter = this.context.createAnalyser();
          connect.call(this, window.meter);
        }
        return connect.call(this,out,...args);
      };
      window.audioStats = () => {
        if (!window.meter) return {rms:0,peak:0};
        const data = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(data);
        return {rms:Math.sqrt(data.reduce((s,x)=>s+x*x,0)/data.length),
                peak:data.reduce((s,x)=>Math.max(s,Math.abs(x)),0)};
      };
      window.rms = () => audioStats().rms;
      const realNow = Date.now;
      window.jump = new Date(2026, 11, 25, 12).getTime() - realNow();
      Date.now = () => realNow() + window.jump;
    })()"""
    page.add_init_script(init_script)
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
    click('清空背景音')
    for name in ['窗边细雨', '远处海浪', '山间风声']:
        page.locator('.sounds button').filter(has_text=name).click()
    expect(page.locator('.sounds button[aria-pressed=true]')).to_have_count(3)
    expect(page.locator('.sounds button').filter(has_text='雷雨')).to_be_disabled()
    assert not page.evaluate('!!window.meter')
    click('只听背景音')
    rms_above()
    page.wait_for_function('liveBuffers.size === 3')
    expect(page.locator('.mixer')).to_contain_text('长听渐变')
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
    page.wait_for_function('rms()>.002 && decks.filter(a=>!a.paused).length===1 && decks.find(a=>!a.paused).duration>3')
    page.evaluate("""()=>{deckRamps.length=0;const a=decks.find(a=>!a.paused);
      a.currentTime=a.duration-.65}""")
    page.wait_for_function('deckRamps.includes(0)')
    expect(page.locator('main h1')).to_have_text('Test tone two')
    page.wait_for_function('rms()>.002 && deckRamps.includes(1)')
    assert page.evaluate('decks.filter(a=>!a.paused).length===1')
    page.keyboard.press('r')
    page.wait_for_function('rms()>.002')
    click('全部暂停')
    rms_silent()
    print('PASS local MP3, invalid import preservation, failed track skip, capture cutover', flush=True)

    # Independently generated originals play the actual built MP3 files.
    music=browser.new_page(viewport={'width':390,'height':844})
    music.on('pageerror',lambda e:errors.append(str(e)))
    music.add_init_script(init_script)
    music.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    music.get_by_role('button',name='背景音',exact=True).click()
    music.get_by_role('button',name='清空背景音',exact=True).click()
    music.get_by_title('关闭背景音面板',exact=True).click()
    music.get_by_title('音乐歌单',exact=True).click()
    expect(music.locator('.song')).to_have_count(11)
    expect(music.get_by_text('学习长听 · 原创合成',exact=True)).to_be_visible()
    assert music.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    music.screenshot(path=proof/'long-listening-mobile.png')
    music.locator('.song button').filter(has_text='窗边微光').click()
    expect(music.locator('main h1')).to_have_text('窗边微光')
    music.wait_for_function('decks.some(a=>!a.paused&&a.duration>300) && rms()>.002')
    assert music.evaluate('decks.find(a=>!a.paused).src.includes("pm-window-light")')
    levels=json.loads(Path('music-levels.generated.json').read_text())
    gain=10**(levels['pm-window-light']['gainDb']/20)
    music.wait_for_function('(g)=>Math.abs(matchParams.get(decks.find(a=>!a.paused)).value-g)<.001',arg=gain)
    music.get_by_role('button',name='内置曲目音量均衡 · 开').click()
    music.wait_for_function('Math.abs(matchParams.get(decks.find(a=>!a.paused)).value-1)<.005')
    music.get_by_role('button',name='内置曲目音量均衡 · 关').click()
    music.wait_for_function('(g)=>Math.abs(matchParams.get(decks.find(a=>!a.paused)).value-g)<.005',arg=gain)
    # Switch without stopping the old deck until the successor genuinely plays.
    music.evaluate('window.transitionSamples=[];window.transitionTimer=setInterval(()=>transitionSamples.push(audioStats()),50)')
    music.locator('.song button').filter(has_text='纸上浮云').click()
    expect(music.locator('main h1')).to_have_text('纸上浮云')
    music.wait_for_function('decks.filter(a=>!a.paused).length===2')
    music.wait_for_function('decks.filter(a=>!a.paused).length===1 && rms()>.002')
    music.wait_for_function('(g)=>Math.abs(matchParams.get(decks.find(a=>!a.paused)).value-g)<.005',arg=10**(levels['pm-paper-clouds']['gainDb']/20))
    assert music.evaluate('decks.find(a=>!a.paused).src.includes("pm-paper-clouds")')
    samples=music.evaluate('clearInterval(transitionTimer);transitionSamples')
    assert len(samples)>=10 and max(s['peak'] for s in samples)<1
    run=longest=0
    for s in samples:
        run=run+1 if s['rms']<.0006 else 0
        longest=max(longest,run)
    assert longest<10, 'Sustained silence across playing-deck transition'
    print('PASS real original overlap: '+str(len(samples))+' samples, peak='+str(max(s['peak'] for s in samples))+', longest near-silence samples='+str(longest),flush=True)
    music.wait_for_function('decks.find(a=>!a.paused).seekable.length>0')
    music.evaluate('const a=decks.find(a=>!a.paused); a.currentTime=a.duration-1.1')
    expect(music.locator('main h1')).to_have_text('蓝调时分',timeout=15000)
    music.wait_for_function('decks.filter(a=>!a.paused).length===1 && rms()>.002')
    music.evaluate('const a=decks.find(a=>!a.paused); a.currentTime=70')
    music.wait_for_function('rms()>.002')
    music.locator('.song button').filter(has_text='寂静轨道').click()
    expect(music.locator('main h1')).to_have_text('寂静轨道')
    music.wait_for_function('decks.filter(a=>!a.paused).length===1 && decks.find(a=>!a.paused).src.includes("pm-still-orbit") && rms()>.002')
    # Old catalog indices, artists, and credits remain distinct; selecting a
    # licensed song starts that group's queue, not a stale original.
    music.locator('.song button').filter(has_text='Windswept').click()
    expect(music.locator('main h1')).to_have_text('Windswept')
    music.wait_for_function('decks.filter(a=>!a.paused).length===1 && rms()>.002')
    assert music.evaluate('decks.find(a=>!a.paused).src.includes("USUAN1100757")')
    music.get_by_role('button',name='内置曲目音量均衡 · 开').click()
    music.reload()
    music.get_by_title('音乐歌单',exact=True).click()
    expect(music.get_by_role('button',name='内置曲目音量均衡 · 关')).to_be_visible()
    music.wait_for_function('!!navigator.serviceWorker.controller',timeout=15000)
    music.locator('.offline-panel summary').click()
    download=music.get_by_role('button',name=__import__('re').compile('下载精选音乐'))
    expect(download).to_contain_text('0/11')
    download.click()
    expect(music.get_by_role('button',name=__import__('re').compile('音乐已下载'))).to_contain_text('11/11',timeout=40000)
    music.context.set_offline(True)
    music.locator('.song button').filter(has_text='寂静轨道').click()
    music.wait_for_function('decks.some(a=>!a.paused&&a.duration>350)&&rms()>.002')
    assert music.evaluate('decks.find(a=>!a.paused).src.includes("pm-still-orbit")')
    music.context.set_offline(False)
    music.get_by_role('button',name='移除缓存',exact=True).click()
    expect(music.get_by_role('button',name=__import__('re').compile('下载精选音乐'))).to_contain_text('0/11')
    music.close()
    print('PASS offline 11-track download, actual original playback from cache and removal',flush=True)
    print('PASS original actual media, curated groups, independent track gains, natural advance, preference persistence',flush=True)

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
    if btn('清空背景音').is_enabled(): click('清空背景音')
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
    assert raw['version']==4 and len(raw['levels'])==15 and 'Test tone' not in json.dumps(raw)
    old={k:v for k,v in raw.items() if k not in ('rounds','consistent','playBackground')}
    old.update(version=2,theme=3,levels=raw['levels'][:11],mix=[2])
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
    click('清空背景音')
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
            if btn('清空背景音').is_enabled(): click('清空背景音')
            rms_silent()
            page.locator('.sounds button').filter(has_text=__import__('re').compile('^[✓＋]'+name+'$')).click()
            click('只听背景音')
            rms_above()
    print('PASS all 15 procedural background sounds',flush=True)
    # Cancel an in-flight request: a late worker response must not revive sound.
    click('清空背景音')
    rms_silent()
    click('自然')
    page.locator('.sounds button').filter(has_text='窗边细雨').click()
    page.evaluate("""async()=>{const buttons=[...document.querySelectorAll('button')];
      buttons.find(b=>b.textContent.trim()==='只听背景音').click();
      await Promise.resolve();
      buttons.find(b=>b.textContent.trim()==='清空背景音').click();
    }""")
    page.wait_for_timeout(1500)
    assert page.evaluate('rms() < .0001 && liveBuffers.size===0')
    # Real-time renewal, with enough time for all three replacement variants.
    for name in ['窗边细雨','远处海浪','山间风声']:
        page.locator('.sounds button').filter(has_text=__import__('re').compile('^[✓＋]'+name+'$')).click()
    click('只听背景音')
    page.wait_for_function('liveBuffers.size===3 && rms()>.002')
    expect(page.locator('.mixer')).to_contain_text('长听渐变')
    seconds=int(os.getenv('SOAK_SECONDS','180' if os.getenv('LONG') else '55'))
    assert seconds>=55
    result={'seconds':0,'minimum':1,'maximum':0,'peak':0,'renewals':0}
    while result['seconds'] < seconds:
        chunk=min(60,max(1,seconds-result['seconds']))
        measured=page.evaluate("""async(seconds)=>{let minimum=1, maximum=0, peak=0;
          const started=performance.now(), first=bufferStarts;
          while(performance.now()-started<seconds*1000){
            const reading=audioStats();
            minimum=Math.min(minimum,reading.rms);
            peak=Math.max(peak,reading.peak);
            maximum=Math.max(maximum,liveBuffers.size);
            await new Promise(r=>setTimeout(r,200));
          }
          return {seconds:(performance.now()-started)/1000,minimum,maximum,peak,renewals:bufferStarts-first}
        }""",chunk)
        result['seconds']+=measured['seconds']
        result['minimum']=min(result['minimum'],measured['minimum'])
        result['maximum']=max(result['maximum'],measured['maximum'])
        result['peak']=max(result['peak'],measured['peak'])
        result['renewals']+=measured['renewals']
        assert measured['minimum']>.001 and measured['maximum']<=6 and measured['peak']<1, measured
        expect(page.locator('.mixer')).to_contain_text('长听渐变')
        print('SOAK progress',result,flush=True)
    assert result['seconds']>=seconds and result['renewals']>=3*(seconds//55), result
    click('清空背景音')
    rms_silent()
    page.wait_for_function('liveBuffers.size===0')
    print('PASS cross-variant 3-source soak (actual audio-clock samples)',result,flush=True)
    if btn('清空背景音').is_enabled(): click('清空背景音')
    rms_silent()
    page.wait_for_function('!!navigator.serviceWorker.controller', timeout=15000)
    page.context.set_offline(True)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('main')).to_be_visible()
    assert page.evaluate('!window.meter')
    click('专注')
    page.locator('.study-preset').first.click()
    expect(page.locator('.readout')).to_contain_text(__import__('re').compile(r'50:00|49:5[0-9]'))
    page.wait_for_function('liveBuffers.size===2 && rms()>.002')
    shot('study-preset-mobile')
    title('关闭专注')
    click('背景音')
    expect(page.locator('.mixer')).to_contain_text('长听渐变')
    title('关闭背景音面板')
    click('全部暂停')
    rms_silent()
    page.context.set_offline(False)
    click('专注')
    click('番茄循环')
    page.get_by_label('专注分钟').fill('1')
    page.get_by_label('休息分钟').fill('1')
    click('2 轮')
    click('开始计时')
    for label in ['休息中 · 1/2','专注中 · 2/2','休息中 · 2/2','专注完成']:
        page.evaluate('jump+=61000')
        expect(page.locator('.readout')).to_contain_text(label)
    expect(page.locator('.readout')).to_contain_text('00:00')
    click('时钟')
    click('2 轮')
    click('开始计时')
    page.evaluate('jump+=300000')
    expect(page.locator('.readout')).to_contain_text('专注完成')
    print('PASS offline worker, quiet presets, finite Pomodoro and suspended-clock completion',flush=True)
    assert not errors, errors
    fallback=browser.new_page(viewport={'width':800,'height':700})
    fallback.on('pageerror',lambda e:errors.append(str(e)))
    fallback.add_init_script(init_script)
    fallback.add_init_script("window.Worker=function(){throw new DOMException('test worker blocked','SecurityError')}")
    fallback.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    fallback.get_by_role('button',name='背景音',exact=True).click()
    fallback.get_by_role('button',name='只听背景音',exact=True).click()
    fallback.wait_for_function('rms()>.002')
    expect(fallback.locator('.mixer')).to_contain_text('兼容循环')
    fallback.get_by_role('button',name='清空背景音',exact=True).click()
    fallback.wait_for_function('rms()<.0001 && liveBuffers.size===0')
    fallback.close()
    # Simulate an error after the first successful worker render. The old
    # loop should survive rather than cutting the background sound.
    degraded=browser.new_page(viewport={'width':800,'height':700})
    degraded.on('pageerror',lambda e:errors.append(str(e)))
    degraded.add_init_script(init_script)
    degraded.add_init_script("""(() => {
      const Original=window.Worker;
      window.Worker=function(...args){
        const worker=new Original(...args), post=worker.postMessage.bind(worker);
        let sent=0;
        worker.postMessage=function(...message){
          if(++sent>1){setTimeout(()=>worker.dispatchEvent(new ErrorEvent('error',{message:'test renewal failure'})),0);return;}
          return post(...message);
        };
        return worker;
      }
    })()""")
    degraded.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    degraded.get_by_role('button',name='背景音',exact=True).click()
    degraded.get_by_role('button',name='清空背景音',exact=True).click()
    degraded.get_by_role('button',name='噪音',exact=True).click()
    degraded.locator('.sounds button').filter(has_text='白噪声').click()
    degraded.get_by_role('button',name='只听背景音',exact=True).click()
    expect(degraded.locator('.mixer')).to_contain_text('长听渐变')
    degraded.wait_for_function('liveBuffers.size===1 && rms()>.002')
    expect(degraded.locator('.mixer')).to_contain_text('兼容循环',timeout=25000)
    assert degraded.evaluate('liveBuffers.size===1 && rms()>.002')
    degraded.get_by_role('button',name='清空背景音',exact=True).click()
    degraded.wait_for_function('rms()<.0001 && liveBuffers.size===0')
    degraded.close()
    print('PASS worker startup/renewal failure graceful loop fallback',flush=True)
    assert not errors, errors
    # Regression for the user's exact state handoff: removing the final layer
    # is not an explicit global pause. Selecting a new layer must start it.
    def new_mix_page():
        m=browser.new_page(viewport={'width':390,'height':844})
        m.on('pageerror',lambda e:errors.append(str(e)))
        m.add_init_script(init_script)
        m.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
        m.get_by_role('button',name='背景音',exact=True).click()
        return m
    def mix_button(m,name):
        return m.get_by_role('button',name=name,exact=True)
    def choose_sound(m,name):
        m.locator('.sounds button').filter(has_text=__import__('re').compile('^[✓＋]'+name+'$')).click()
    m=new_mix_page()
    mix_button(m,'清空背景音').click()
    choose_sound(m,'窗边细雨')
    assert m.evaluate('!window.meter')
    mix_button(m,'播放背景音').click()
    m.wait_for_function('liveBuffers.size===1 && rms()>.002')
    choose_sound(m,'窗边细雨')
    m.wait_for_function('liveBuffers.size===0 && rms()<.0001')
    choose_sound(m,'远处海浪')
    m.wait_for_function('liveBuffers.size===1 && rms()>.002')
    expect(m.locator('.channel')).to_contain_text('远处海浪')
    assert m.evaluate('bufferStarts===2 && decks.every(a=>a.paused)')
    m.close()
    # A selected, not-yet-started layer should survive the music start. Adding,
    # pausing and resuming channels must not restart the underlying song.
    m=new_mix_page()
    mix_button(m,'清空背景音').click()
    choose_sound(m,'山间风声')
    mix_button(m,'加入音乐').click()
    m.wait_for_function('liveBuffers.size===1 && decks.filter(a=>!a.paused).length===1 && rms()>.002')
    expect(m.locator('.sounds button').filter(has_text='山间风声')).to_have_attribute('aria-pressed','true')
    m.evaluate('window.song=decks.find(a=>!a.paused);window.beforeTime=song.currentTime')
    choose_sound(m,'窗边细雨')
    m.wait_for_function('liveBuffers.size===2 && rms()>.002')
    # Actual audible contribution of backgrounds while music is running:
    # mute only music and verify the downstream analyser still sees sound.
    m.get_by_label('混音音乐音量').press('Home')
    m.wait_for_timeout(450)
    assert m.evaluate('rms()>.002 && !song.paused && song.currentTime>beforeTime')
    m.get_by_label('混音音乐音量').press('End')
    mix_button(m,'暂停背景音').click()
    m.wait_for_function('liveBuffers.size===0 && rms()>.002 && !song.paused')
    expect(m.locator('.channel')).to_have_count(2)
    expect(m.locator('.channel')).to_contain_text(['待播放','待播放'])
    mix_button(m,'播放背景音').click()
    m.wait_for_function('liveBuffers.size===2 && !song.paused')
    assert m.evaluate('song===decks.find(a=>!a.paused)')
    mix_button(m,'暂停音乐').click()
    m.wait_for_function('decks.every(a=>a.paused) && liveBuffers.size===2 && rms()>.002')
    mix_button(m,'加入音乐').click()
    m.wait_for_function('!song.paused && liveBuffers.size===2')
    assert m.evaluate('song===decks.find(a=>!a.paused)')
    # Quick sound-only presets leave art and music alone, and the user can
    # visually verify the chosen and live layer counts.
    before_class=m.locator('main').get_attribute('class')
    m.locator('.mix-presets summary').click()
    mix_button(m,'海边放松').click()
    m.wait_for_function('liveBuffers.size===2 && rms()>.002')
    expect(m.locator('.channel')).to_have_count(2)
    assert m.locator('main').get_attribute('class')==before_class
    assert m.evaluate('!song.paused && song===decks.find(a=>!a.paused)')
    expect(m.locator('.channel').filter(has_text='远处海浪')).to_be_visible()
    expect(m.locator('.channel').filter(has_text='棕噪声')).to_be_visible()
    expect(m.locator('.channel small')).to_have_text(['播放中','播放中'])
    m.get_by_label('混音全局音量').press('Home')
    m.wait_for_function('rms()<.0001')
    expect(m.locator('.mixer')).to_contain_text('总音量已静音')
    m.get_by_label('混音全局音量').press('End')
    m.wait_for_function('rms()>.002')
    m.locator('.mixer').screenshot(path=proof/'live-mixer-mobile.png')
    # Independent background pause remains selected across master pause/resume.
    mix_button(m,'暂停背景音').click()
    m.get_by_title('关闭背景音面板').click()
    mix_button(m,'全部暂停').click()
    m.wait_for_function('rms()<.0001')
    mix_button(m,'开始').click()
    m.wait_for_function('rms()>.002 && !song.paused')
    assert m.evaluate('liveBuffers.size===0')
    mix_button(m,'背景音').click()
    expect(m.locator('.channel')).to_have_count(2)
    mix_button(m,'播放背景音').click()
    m.wait_for_function('liveBuffers.size===2 && !song.paused')
    m.close()
    m=new_mix_page()
    m.evaluate("""()=>{const s=JSON.parse(localStorage.getItem('pure.session.1')||'{}');
      Object.assign(s,{theme:0,mix:[2],levels:Array(15).fill(.78),master:.42,music:.75,source:'local',musicWanted:true});
      localStorage.setItem('pure.session.1',JSON.stringify(s));
    }""")
    m.reload()
    mix_button(m,'背景音').click()
    mix_button(m,'加入音乐').click()
    expect(m.get_by_role('alert')).to_contain_text('重新导入本地歌单')
    assert m.evaluate('decks.every(a=>a.paused) && bufferStarts===0')
    m.close()
    print('PASS live layer swap, pending selection to music, independent pause/resume & volume, audio-only presets, master resume',flush=True)
    # v0.11 regression: independent channel intent, transport and saved plans.
    review=browser.new_page(viewport={'width':390,'height':844})
    review.set_default_timeout(10000)
    review.on('pageerror',lambda e:errors.append(str(e)))
    review.add_init_script(init_script)
    review.add_init_script("""(() => {
      window.mediaActions={};
      if ('mediaSession' in navigator) {
        const original=MediaSession.prototype.setActionHandler;
        MediaSession.prototype.setActionHandler=function(action,handler){
          const result=original.call(this,action,handler); mediaActions[action]=handler; return result;
        };
      }
    })()""")
    review.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    def rb(name):
        return review.get_by_role('button',name=name,exact=True)
    def rt(name):
        review.get_by_title(name,exact=True).click()
    rb('背景音').click()
    rb('清空背景音').click()
    review.locator('.sounds button').filter(has_text='窗边细雨').click()
    rb('只听背景音').click()
    review.wait_for_function('liveBuffers.size===1 && rms()>.002')
    review.wait_for_function('navigator.mediaSession.playbackState==="playing" && navigator.mediaSession.metadata.title.includes("窗边细雨")')
    assert review.evaluate('!mediaActions.nexttrack && !mediaActions.seekto')
    review.evaluate('mediaActions.play({action:"play"})')
    review.wait_for_timeout(600)
    assert review.evaluate('decks.every(a=>a.paused) && rms()>.002')
    review.evaluate('mediaActions.pause({action:"pause"})')
    review.wait_for_function('liveBuffers.size===0 && rms()<.0001 && navigator.mediaSession.playbackState==="paused"')
    review.evaluate('mediaActions.play({action:"play"})')
    review.wait_for_function('liveBuffers.size===1 && rms()>.002 && decks.every(a=>a.paused)')
    rt('关闭背景音面板')
    before=float(review.get_by_label('总音量',exact=True).input_value())
    review.keyboard.press('ArrowDown')
    expect(review.get_by_label('总音量',exact=True)).to_have_value(str(round(before-.05,2)))
    rt('音乐歌单')
    review.locator('input[type=file]').first.set_input_files([str(root/'one.mp3'),str(root/'two.mp3')])
    expect(review.locator('main h1')).to_have_text('Test tone one')
    rb('暂停音乐').click()
    review.wait_for_function('decks.every(a=>a.paused)')
    rt('下一首')
    expect(review.get_by_title('播放 Test tone two',exact=True)).to_have_class(__import__('re').compile('on'))
    review.wait_for_timeout(500)
    assert review.evaluate('decks.every(a=>a.paused) && liveBuffers.size===1')
    review.locator('.songRow').nth(1).get_by_title('移除',exact=True).click()
    expect(review.get_by_title('播放 Test tone one',exact=True)).to_have_class(__import__('re').compile('on'))
    review.wait_for_timeout(400)
    assert review.evaluate('decks.every(a=>a.paused)')
    # Explicitly click a song: it should still start and allow system music controls.
    review.locator('.song button').filter(has_text='Windswept').click()
    review.wait_for_function('decks.some(a=>!a.paused) && liveBuffers.size===1 && !!mediaActions.nexttrack')
    rb('内置曲目音量均衡 · 开').click()
    rt('关闭')
    rb('背景音').click()
    rb('暂停背景音').click()
    review.wait_for_function('liveBuffers.size===0')
    rt('关闭背景音面板')
    rb('专注').click()
    rb('番茄循环').click()
    rb('2 轮').click()
    review.get_by_label('专注分钟').fill('1')
    rb('开始计时').click()
    rb('暂停计时').click()
    expect(review.get_by_label('专注分钟')).to_be_disabled()
    rt('关闭专注')
    rb('场景').click()
    rb('我的氛围').click()
    review.get_by_label('氛围名称').fill('独立音乐氛围')
    rb('保存当前').click()
    review.wait_for_function('JSON.parse(localStorage.getItem("pure.atmospheres.1")||"[]").length===1')
    saved=review.evaluate('JSON.parse(localStorage.getItem("pure.atmospheres.1"))[0]')
    assert saved['config']['version']==4 and saved['config']['playBackground'] is False and saved['config']['consistent'] is False and saved['config']['rounds']==2 and saved['timerOn'] is False
    rb('恢复并开始').click()
    review.wait_for_function('decks.some(a=>!a.paused)&&rms()>.002')
    review.wait_for_timeout(500)
    assert review.evaluate('liveBuffers.size===0')
    rb('背景音').click()
    expect(rb('播放背景音')).to_be_visible()
    expect(review.locator('.channel')).to_contain_text('待播放')
    rt('关闭背景音面板')
    rb('专注').click()
    expect(rb('开始计时')).to_be_visible()
    expect(rb('2 轮')).to_have_attribute('aria-pressed','true')
    rb('倒计时').click()
    rb('到时仅停止计时，声音继续').click()
    rb('专注 25 分').click()
    expect(rb('到时仅停止计时，声音继续')).to_be_visible()
    rb('时钟').click()
    rt('关闭专注')
    rt('音乐歌单')
    expect(rb('内置曲目音量均衡 · 关')).to_be_visible()
    rb('暂停音乐').click()
    rt('关闭')
    rb('开始').click()
    review.wait_for_timeout(600)
    assert review.evaluate('decks.every(a=>a.paused)&&liveBuffers.size===0')
    expect(review.locator('.dock')).to_contain_text('请在音乐或背景音面板开启声音')
    review.close()
    print('PASS independent media session, paused transport/removal, global volume shortcut, v4 favorite and finite plan',flush=True)

    # Mock only the platform wake lock API. UI and app logic run in Chromium.
    wakepage=browser.new_page(viewport={'width':390,'height':844})
    wakepage.set_default_timeout(10000)
    wakepage.on('pageerror',lambda e:errors.append(str(e)))
    wakepage.add_init_script("""(() => {
      window.fakeVisibility='visible'; window.fakeLeases=[]; window.fakeDelay=0;
      Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>fakeVisibility});
      class FakeLease extends EventTarget {
        released=false;
        async release(){if(!this.released){this.released=true; this.dispatchEvent(new Event('release'));}}
      }
      Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{
        const held=new FakeLease(); fakeLeases.push(held);
        await new Promise(r=>setTimeout(r,fakeDelay));
        return held;
      }}});
      window.fakeHide=async()=>{fakeVisibility='hidden';document.dispatchEvent(new Event('visibilitychange')); await fakeLeases.at(-1).release()};
      window.fakeShow=()=>{fakeVisibility='visible';document.dispatchEvent(new Event('visibilitychange'))};
    })()""")
    wakepage.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    wakepage.get_by_role('button',name='专注',exact=True).click()
    wakepage.get_by_role('button',name='保持屏幕常亮 · 关',exact=True).click()
    expect(wakepage.get_by_role('button',name='保持屏幕常亮 · 开',exact=True)).to_be_visible()
    wakepage.evaluate('fakeHide()')
    expect(wakepage.get_by_role('button',name='保持屏幕常亮 · 待恢复',exact=True)).to_be_visible()
    wakepage.evaluate('fakeShow()')
    expect(wakepage.get_by_role('button',name='保持屏幕常亮 · 开',exact=True)).to_be_visible()
    assert wakepage.evaluate('fakeLeases.length===2&&!fakeLeases[1].released')
    wakepage.get_by_role('button',name='保持屏幕常亮 · 开',exact=True).click()
    expect(wakepage.get_by_role('button',name='保持屏幕常亮 · 关',exact=True)).to_be_visible()
    wakepage.evaluate('fakeDelay=500')
    wakepage.get_by_role('button',name='保持屏幕常亮 · 关',exact=True).click()
    wakepage.get_by_role('button',name='保持屏幕常亮 · 申请中',exact=True).click()
    wakepage.wait_for_timeout(700)
    assert wakepage.evaluate('fakeLeases.length===3&&fakeLeases.every(x=>x.released)')
    expect(wakepage.get_by_role('button',name='保持屏幕常亮 · 关',exact=True)).to_be_visible()
    wakepage.close()
    print('PASS screen-awake intent, visibility reacquire and canceled pending lease (mock Wake Lock API)',flush=True)

    # Asynchronous input operations must not resurrect state after reset
    # or let an earlier file overwrite a later invalid import.
    race=browser.new_page(viewport={'width':390,'height':844})
    race.set_default_timeout(10000)
    race.on('pageerror',lambda e:errors.append(str(e)))
    race.add_init_script("""(() => {
      const decode=Image.prototype.decode, read=File.prototype.text;
      window.delayedDecode=0;
      Image.prototype.decode=function(){ delayedDecode++; return decode.call(this).then(()=>new Promise(r=>setTimeout(r,800))); };
      File.prototype.text=function(){const slow=this.name==='slow-valid.json';return read.call(this).then(v=>slow?new Promise(r=>setTimeout(()=>r(v),800)):v)};
    })()""")
    race.goto(f'http://127.0.0.1:{server.server_port}/pure-music/')
    race.get_by_role('button',name='场景',exact=True).click()
    race.get_by_role('button',name='自定义画面与画幅').click()
    fixture=root/'tiny.png'
    # A deterministic independently generated valid test PNG instead of user artwork.
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=red:s=16x16','-frames:v','1','-threads','1',str(fixture)],check=True)
    race.locator('input[accept="image/*"]').set_input_files(str(fixture))
    race.wait_for_function('delayedDecode>0')
    race.get_by_text('重置设置',exact=True).click()
    race.get_by_role('button',name='恢复默认并清空本次歌单').click()
    race.wait_for_timeout(1200)
    expect(race.locator('main .photo')).to_have_count(0)
    race.get_by_title('录制工作台',exact=True).click()
    race.locator('.creation-delivery summary').click()
    with race.expect_download() as exported:
        race.get_by_role('button',name='导出配置',exact=True).click()
    new_config=json.loads(Path(exported.value.path()).read_text())
    assert new_config['version']==4
    # v3 files migrate without silently introducing a new finite timer.
    old_config={k:v for k,v in new_config.items() if k not in ('rounds','consistent','playBackground')}
    old_config['version']=3
    old_file=root/'v3.json';old_file.write_text(json.dumps(old_config))
    race.locator('input[accept=".json"]').set_input_files(str(old_file))
    race.get_by_role('button',name='确认应用',exact=True).click()
    race.get_by_title('录制工作台',exact=True).click()
    race.locator('.creation-delivery summary').click()
    with race.expect_download() as migrated:
        race.get_by_role('button',name='导出配置',exact=True).click()
    migrated_data=json.loads(Path(migrated.value.path()).read_text())
    assert migrated_data['version']==4 and migrated_data['rounds']==0 and migrated_data['consistent'] is True and migrated_data['playBackground'] is True
    slow=root/'slow-valid.json';slow.write_text(json.dumps(new_config))
    broken=root/'broken.json';broken.write_text('not json')
    race.locator('input[accept=".json"]').set_input_files(str(slow))
    race.locator('input[accept=".json"]').set_input_files(str(broken))
    expect(race.locator('.recorder')).to_contain_text('配置格式或版本无效')
    race.wait_for_timeout(1200)
    expect(race.get_by_role('button',name='确认应用',exact=True)).to_have_count(0)
    race.close()
    print('PASS reset cancels delayed photo, v3 migration, latest configuration import wins',flush=True)

    assert not errors, errors
    print('PASS Chromium',browser.version,flush=True)
    browser.close()
    server.shutdown()
