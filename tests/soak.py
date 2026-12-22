"""Real-time soak. No clock manipulation, navigation or forced garbage collection."""
import datetime, json, os, statistics, time, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

proof=Path('soak')
proof.mkdir(exist_ok=True)
smoke=os.getenv('SMOKE')=='1'
url='https://rendonglugit.github.io/pure-music/'
def log(data):
    line=json.dumps(data,ensure_ascii=False)
    print(line,flush=True)
    with open(proof/'metrics.jsonl','a') as f: print(line,file=f)
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=smoke, executable_path=os.environ['CHROMIUM'],
        ignore_default_args=['--mute-audio'],args=['--enable-precise-memory-info','--window-size=1950,1200'],
        proxy={'server':os.environ['HTTPS_PROXY']} if smoke else None)
    p=b.new_page(viewport={'width':1920,'height':1080})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('crash',lambda _:errors.append('crash'))
    p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
    p.add_init_script("""(()=>{
      const s=window.stats={frames:0,draws:0,hidden:0,leaks:0,plays:0,ends:0,peakGap:0,quiet:0,ticks:0,urls:0}
      const make=URL.createObjectURL,drop=URL.revokeObjectURL,live=new Set()
      URL.createObjectURL=x=>{const id=make(x);live.add(id);s.urls=live.size;return id}
      URL.revokeObjectURL=x=>{live.delete(x);s.urls=live.size;drop(x)}
      const play=HTMLMediaElement.prototype.play
      const seen=new WeakSet()
      HTMLMediaElement.prototype.play=function(){
        if(!seen.has(this)){
          seen.add(this)
          this.addEventListener('playing',()=>s.plays++)
          this.addEventListener('ended',()=>s.ends++)
        }
        return play.call(this)
      }
      const sample=AnalyserNode.prototype.getByteFrequencyData
      AnalyserNode.prototype.getByteFrequencyData=function(a){
        sample.call(this,a);s.draws++
        if(s.draws%30===0){
          s.ticks++
          if(!a.some(v=>v>0))s.quiet++
        }
      }
      document.addEventListener('visibilitychange',()=>{if(document.hidden)s.hidden++})
      document.addEventListener('click',e=>{
        if(e.target.closest('button')?.textContent.includes('开始专注'))s.start=performance.now()
      },true)
      let last=0
      function frame(t){
        if(last)s.peakGap=Math.max(s.peakGap,t-last)
        last=t;s.frames++
        if(s.locked&&document.querySelector('.controls,nav,aside,[role=alert]'))s.leaks++
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
      new MutationObserver(()=>{
        if(s.start&&!s.elapsed&&document.querySelector('time')?.textContent==='00:00')
          s.elapsed=(performance.now()-s.start)/1000
      }).observe(document,{childList:true,subtree:true,characterData:true})
    })()""")
    p.goto(url,timeout=60000)
    assert 'index-C8Tt9BpF.js' in p.content()
    p.bring_to_front()
    p.get_by_title('播放顺序').click()
    p.get_by_text('雨声',exact=True).click()
    p.get_by_title('播放',exact=True).click()
    expect(p.get_by_title('暂停',exact=True)).to_be_visible()
    p.get_by_title('画面与计时').click()
    p.get_by_label('专注分钟').fill('60')
    p.get_by_text('开始专注',exact=True).click()
    expect(p.locator('time')).to_have_text('60:00')
    p.get_by_title('关闭设置').click()
    p.get_by_title('锁定输出 R').click()
    expect(p.locator('.controls')).to_have_count(0)
    p.evaluate('stats.locked=true')
    start=time.monotonic()
    log(dict(startUTC=datetime.datetime.now(datetime.timezone.utc).isoformat(),version=b.version,url=url))
    p.screenshot(path=proof/'start.png')
    previous=p.evaluate('stats')
    prev=time.monotonic()
    history=[]
    target=22 if smoke else 14405
    while time.monotonic()-start<target:
        p.wait_for_timeout(max(1,min(5 if smoke else 60,target-(time.monotonic()-start))*1000))
        p.mouse.move(200+len(history)%800,300)
        s=p.evaluate("""()=>({...stats,visible:document.visibilityState,focus:document.hasFocus(),
          heap:performance.memory.usedJSHeapSize,clock:document.querySelector('time')?.textContent})""")
        now=time.monotonic()
        rss=sum(int(line.split()[1]) for line in subprocess.check_output(['ps','-eo','comm=,rss='],text=True).splitlines() if line.split()[0] in ('chrome','chromium'))
        s.update(seconds=round(now-start,3),rssKiB=rss,rafHz=round((s['frames']-previous['frames'])/(now-prev),2),spectrumHz=round((s['draws']-previous['draws'])/(now-prev),2),errors=errors)
        log(s)
        if len(history)%30==0:p.screenshot(path=proof/f"sample-{len(history)}.png")
        history.append(s)
        previous=s
        prev=now
        if s['leaks'] or s['hidden'] or errors:raise RuntimeError(s)
    p.screenshot(path=proof/'end.png')
    b.close()
    if smoke:
        assert s['ends']>=1 and s['draws']>100
    else:
        summary={k:[round(statistics.median(r[k] for r in history[i:i+30]),2) for i in range(0,240,30)] for k in ('heap','rssKiB','rafHz','spectrumHz')}
        summary.update(timerError=abs(s.get('elapsed',0)-3600),plays=s['plays'],seconds=s['seconds'],silentSamples=s['quiet'])
        log(summary)
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:
            print('## Production · 1080p · 30 min medians\n\n```json\n'+json.dumps(summary,indent=2)+'\n```',file=f)
            print('RAF and analyser calls measure scheduling, not encoded video. Process RSS sums include shared pages. Review trends in metrics.jsonl.',file=f)
        assert s['seconds']>=14400 and summary['timerError']<=1 and s['ends']>=850
        assert not s['quiet'] and all(r['focus'] and r['visible']=='visible' and r['urls']<=2 and r['rafHz']>=30 and r['spectrumHz']>=20 for r in history)
