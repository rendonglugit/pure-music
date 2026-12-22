from playwright.sync_api import sync_playwright, expect
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, os

proof=Path('proof').absolute()
proof.mkdir(exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    Path(tmp,'pure-music').symlink_to(Path('dist').absolute())
    os.chdir(tmp)
    def ff(*args):
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',*args],check=True)
    ff('gradients=s=600x600:c0=0x173550:c1=0xf09761:seed=4','-frames:v','1','cover.png')
    ff('sine=frequency=330:duration=12','-i','cover.png','-map','0','-map','1','-c:v','copy','-metadata','title=After Rain','-metadata','artist=Lin · Piano','one.mp3')
    ff('sine=frequency=660:duration=8','Dusk.wav')
    Path('bad.mp3').write_bytes(b'broken')
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--enable-precise-memory-info'])
    p=b.new_page(viewport=dict(width=1280,height=720))
    failures=[]
    p.on('pageerror',lambda e:failures.append(str(e)))
    p.on('response',lambda r: failures.append(r.url) if r.status>=400 else None)
    p.set_default_timeout(10000)
    p.goto(os.getenv('SITE',f'http://127.0.0.1:{server.server_port}/pure-music/'))
    p.reload()
    def shot(name):
        p.wait_for_timeout(900)
        p.screenshot(path=proof/(name+'.png'))
    def click(name):p.get_by_title(name,exact=True).click()
    def files(*names):p.locator('input[type=file]').first.set_input_files(list(names))
    h=p.locator('h1')
    def btn(name):p.get_by_role("button",name=name,exact=True).click()
    def scene(i):p.locator('.switcher button').nth(i).click()
    def layer(name):p.locator('.layers').get_by_text(name,exact=True).click()
    p.add_init_script("""(()=>{
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(out,...rest){
        if(out instanceof AudioDestinationNode){
          window.tap=this.context.createMediaStreamDestination()
          connect.call(this,window.tap)
          window.meter=this.context.createAnalyser()
          connect.call(this,window.meter)
        }
        return connect.call(this,out,...rest)
      }
      window.rms=()=>{let a=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(a);return Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length)}
      window.urls=new Set()
      const make=URL.createObjectURL,drop=URL.revokeObjectURL
      URL.createObjectURL=x=>{const url=make(x);urls.add(url);return url}
      URL.revokeObjectURL=x=>{urls.delete(x);drop(x)}
    })()""")
    p.reload()
    if os.getenv('LONG'):
        p.set_viewport_size(dict(width=1920,height=1080))
        scene(0)
        files('one.mp3','Dusk.wav')
        expect(h).to_have_text('After Rain')
        click('背景音');p.locator('.sounds button').first.click();click('关闭背景音面板')
        click('播放列表');p.get_by_label('音量',exact=True).press('Home')
        p.wait_for_timeout(350)
        assert p.evaluate('rms()')>.001
        p.get_by_label('音量',exact=True).press('End');click('关闭')
        click('锁定输出 R')
        p.evaluate("""()=>{
          window.record=new MediaRecorder(tap.stream)
          window.chunks=[]
          record.ondataavailable=e=>chunks.push(e.data)
          record.start()
          window.frames=0
          function count(){frames++;if(record.state==='recording')requestAnimationFrame(count)}
          count()
        }""")
        expect(h).to_have_text('Dusk',timeout=20000)
        p.wait_for_timeout(23200)
        assert not p.locator('.controls').count()
        summary=p.evaluate("""async()=>{
          await new Promise(resolve=>{record.onstop=resolve;record.stop()})
          const buffer=await meter.context.decodeAudioData(await new Blob(chunks).arrayBuffer())
          const a=buffer.getChannelData(0),rate=buffer.sampleRate
          let low=1,first=0,second=0
          for(let i=rate/2;i<a.length-rate/2;i+=rate/10){
            let power=0
            for(let j=i;j<i+rate/10;j++)power+=a[j]*a[j]
            low=Math.min(low,Math.sqrt(power/(rate/10)))
            for(const f of [330,660]){
              let x=0,y=0
              for(let j=i;j<i+rate/10;j++){x+=a[j]*Math.sin(j*2*Math.PI*f/rate);y+=a[j]*Math.cos(j*2*Math.PI*f/rate)}
              const peak=Math.hypot(x,y)*20/rate
              if(f===330)first=Math.max(first,peak);else second=Math.max(second,peak)
            }
          }
          return {duration:buffer.duration,first,second,low,fps:frames/buffer.duration}
        }""")
        print('1080p audio capture',summary,flush=True)
        assert summary['duration']>32 and summary['low']>.0001 and min(summary['first'],summary['second'])>.03
        p.keyboard.press('r')
        click('背景音');p.locator('.sounds button').first.click();click('关闭背景音面板')
        for block in range(5):
            p.evaluate("""async()=>{for(let i=0;i<100;i++){
              document.querySelector('[title="下一首"]').click()
              await new Promise(r=>setTimeout(r,30))
            }}""")
            print('switches',(block+1)*100,p.evaluate('({urls:urls.size,heap:performance.memory.usedJSHeapSize})'),flush=True)
            assert p.evaluate('urls.size')<=3
        p.mouse.move(10,15)
        click('播放列表');btn('清空')
        assert p.evaluate('urls.size')==0
        p.set_viewport_size(dict(width=1280,height=720))
        p.reload()
    expect(h).to_have_text('暮色航线')
    assert not p.evaluate("!!window.tap")
    shot("entry")
    click('背景音')
    for i in range(3):
        if i: p.locator('.sounds button').nth(i-1).click()
        p.locator('.sounds button').nth(i).click()
        p.wait_for_function("rms()>.002")
        print('nature RMS',i,p.evaluate('rms()'),flush=True)
        p.wait_for_function("document.querySelector('section canvas').getContext('2d').getImageData(0,60,1200,1).data.some(x=>x)")
    p.get_by_label("背景音总音量").press("Home")
    p.wait_for_function("rms()<.0001")
    p.get_by_label("背景音总音量").press("End")
    p.wait_for_function("rms()>.002")
    p.locator('.sounds button').nth(2).click()
    p.wait_for_function('rms()<.0001')
    click('关闭背景音面板');click('播放列表');btn('试听原创示例');click('关闭')
    p.wait_for_function('rms()>.002')
    for i,name in enumerate(['vinyl','still','scenery']):
        scene(i)
        p.mouse.move(1,2)
        shot(name)
        p.keyboard.press('r')
        p.mouse.move(300,400)
        shot(name+'-clean')
        assert not p.locator('.controls').count()
        p.keyboard.press('r')
        click('画面与计时');click('比例');click('关闭设置')
        p.set_viewport_size(dict(width=540,height=960))
        p.keyboard.press('r')
        shot(name+'-tall')
        p.keyboard.press('r')
        click('画面与计时');click('比例');click('关闭设置')
        p.set_viewport_size(dict(width=1280,height=720))
    scene(1)
    click('画面与计时')
    p.get_by_label('专注分钟').fill('60')
    btn('开始专注')
    expect(p.locator('time')).to_have_text('60:00')
    p.evaluate("()=>{const original=Date.now; Date.now=()=>original()+3598000}")
    expect(p.locator('time')).to_have_text('00:00')
    btn('实时时钟')
    layer('进度')
    p.get_by_label("明暗").press("ArrowLeft")
    p.get_by_label("模糊").press("ArrowRight")
    p.get_by_label("主题色").fill("#884455")
    btn('纯背景')
    layer('时钟')
    click('关闭设置')
    p.reload()
    expect(p.locator('main.still time')).to_be_visible()
    assert "blur(1px)" in p.locator(".backdrop").get_attribute("style")
    assert not h.count()
    assert not p.evaluate('!!window.tap')
    p.set_viewport_size(dict(width=390,height=844))
    click('画面与计时');click('比例');click('关闭设置')
    shot('mobile')
    click('画面与计时');click('比例');click('关闭设置')
    p.set_viewport_size(dict(width=1280,height=720))
    scene(0)
    p.evaluate("localStorage.clear()")
    p.reload()
    scene(0)

    files('one.mp3','bad.mp3','Dusk.wav')
    expect(h).to_have_text('After Rain')
    expect(p.locator('.artist')).to_have_text('Lin · Piano')
    p.wait_for_function("document.querySelector('.label').style.backgroundImage.includes('blob:')")
    p.wait_for_function("document.querySelector('section canvas').getContext('2d').getImageData(0,45,1200,1).data.some(x=>x)")
    click('暂停')
    click('播放')
    p.mouse.move(5,5)
    shot('normal')
    click('播放列表');p.get_by_label('音量',exact=True).press("ArrowLeft")
    assert float(p.get_by_label('音量',exact=True).input_value())<.75
    p.get_by_label("进度").press("Home")
    click('关闭');p.locator("main").click()
    p.keyboard.press("ArrowRight")
    p.wait_for_function("document.querySelector('footer span').innerText>='0:05'")
    p.keyboard.press("ArrowLeft")
    rect=p.locator('.disc').bounding_box()
    click('锁定输出 R')
    p.mouse.move(600,500)
    p.keyboard.press('f')
    shot('locked')
    assert not p.locator('nav').count() and rect==p.locator('.disc').bounding_box()
    expect(h).to_have_text('Dusk',timeout=16000)
    assert not p.locator('[role=alert]').count()
    assert not p.locator('.label').evaluate('e=>e.style.backgroundImage')
    p.keyboard.press('r')
    expect(p.get_by_role('alert')).to_contain_text('bad')
    shot('error')
    p.get_by_role('alert').locator('button').click()
    click('上一首')
    expect(h).to_have_text('After Rain')
    click('画面与计时');click('比例');click('关闭设置')
    p.set_viewport_size(dict(width=540,height=960))
    p.keyboard.press('r')
    shot('portrait')
    p.mouse.down();p.wait_for_timeout(1600);p.mouse.up()
    expect(p.locator('nav')).to_be_visible()
    p.locator('input[type=file]').last.set_input_files('cover.png')
    p.wait_for_function("document.querySelector('.photo')?.style.backgroundImage.includes('blob:')")
    click('全屏 F')
    p.wait_for_function('!!document.fullscreenElement')
    click('全屏 F')
    p.emulate_media(reduced_motion='reduce')
    assert p.locator('.spin').evaluate('e=>getComputedStyle(e).animationName')=='none'
    for _ in range(3):
        click("下一首");expect(h).to_have_text("Dusk")
        click("上一首");expect(h).to_have_text("After Rain")
    click('画面与计时');layer('频谱');click('关闭设置')
    assert p.locator("canvas").evaluate("e=>e.style.visibility")=="hidden"
    click("播放列表")
    p.get_by_label("修改曲名").first.fill("练习曲")
    p.get_by_label("修改作者").first.fill("本地作者")
    expect(h).to_have_text("练习曲")
    expect(p.locator(".artist")).to_have_text("本地作者")
    p.get_by_title("上移").last.click()
    p.get_by_title("移除").last.click()
    for name in ["循环","单曲","随机","顺序"]:
        click("播放顺序");expect(p.get_by_title("播放顺序")).to_have_text(name)
    p.get_by_text('清空').click()
    files('bad.mp3')
    expect(p.get_by_role('alert')).to_contain_text('bad')
    assert not failures, failures
    print('PASS Chromium',b.version)
    b.close()
    server.shutdown()
