"""Independent 1080p window-region recording. Never taps browser audio APIs."""
import json, os, subprocess as sp, time, shutil
from pathlib import Path
from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright, expect

Path('capture').mkdir(exist_ok=True)
def ff(*args):
    return ['ffmpeg','-nostdin','-loglevel','error','-y',*args]
def grab(path):
    sp.run(ff('-f','x11grab','-draw_mouse','0','-i',os.environ['DISPLAY'],'-frames:v','1',path),check=True)
def pixels(img):
    return np.asarray(img.convert('RGB'),dtype=np.float32)
def locate():
    # Match the exact rendered stage to the X display independently of window borders.
    screen=pixels(Image.open('screen.png'))
    page=pixels(Image.open('capture/reference.png'))
    y,x=np.mgrid[75:1030:120,70:1880:130]
    def score(a,b):
        return np.abs(screen[y+b,x+a]-page[y,x]).mean()
    best=min((score(a,b),a,b) for a in range(0,281,4) for b in range(0,321,4))
    _,u,v=best
    return min((float(score(a,b)),a,b) for a in range(max(0,u-5),min(281,u+6)) for b in range(max(0,v-5),min(321,v+6)))
for freq in (330,660):
    sp.run(ff('-f','lavfi','-i',f'sine=frequency={freq}:duration=12:sample_rate=48000',f'{freq}.wav'),check=True)
movie='capture/session.mp4'
with sync_playwright() as api:
    profile=Path('capture-profile').resolve()
    (profile/'Default').mkdir(parents=True,exist_ok=True)
    (profile/'Default'/'Preferences').write_text(json.dumps({'translate':{'enabled':False},'intl':{'accept_languages':'zh-CN,zh,en'}}))
    b=api.chromium.launch_persistent_context(str(profile),viewport={'width':1920,'height':1080},locale='zh-CN',executable_path=shutil.which('google-chrome'),headless=False,
        ignore_default_args=['--mute-audio'],args=['--disable-features=Translate,TranslateUI','--lang=zh-CN','--window-position=0,0','--window-size=1980,1260'])
    p=b.pages[0]
    p.goto('https://rendonglugit.github.io/pure-music/')
    assert 'index-C8Tt9BpF.js' in p.content()
    p.bring_to_front()
    # Dismiss any browser-level translation bubble before starting capture.
    p.wait_for_timeout(1800)
    sp.run(['xdotool','key','Escape'],check=True)
    p.get_by_text('雨声',exact=True).click()
    p.locator('input[type=file]').first.set_input_files(['330.wav','660.wav'])
    expect(p.get_by_title('暂停',exact=True)).to_be_visible()
    p.get_by_title('锁定输出 R').click()
    p.wait_for_timeout(1100)
    sp.run(["xdotool","key","Escape"],check=True)
    p.wait_for_timeout(500)
    p.screenshot(path='capture/reference.png')
    grab('screen.png')
    error,left,top=locate()
    print('capture offset',left,top,'mean difference',error)
    assert error<8
    before=p.locator('h1').bounding_box()
    start=time.monotonic()
    proc=sp.Popen(ff('-thread_queue_size','128','-f','pulse','-i','studio.monitor',
        '-thread_queue_size','32','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size','1920x1080',
        '-i',os.environ['DISPLAY']+f'+{left},{top}','-t','18','-c:v','libx264','-preset','ultrafast',
        '-crf','19','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','160k',movie))
    titles=set()
    while proc.poll() is None and time.monotonic()-start<45:
        p.mouse.move(int(time.monotonic()*420)%1920,980)
        assert p.locator('.controls,nav,[role=alert]').count()==0
        titles.add(p.locator('h1').inner_text())
        p.wait_for_timeout(180)
    assert proc.wait(timeout=10)==0
    after=p.locator('h1').bounding_box()
    p.keyboard.press('r')
    expect(p.locator('nav')).to_be_visible()
    b.close()
print('tracks',titles,before,after)
sp.run(['ffprobe','-hide_banner',movie],check=True)
raw=sp.check_output(ff('-i',movie,'-vn','-ac','1','-ar','48000','-f','f32le','pipe:1'))
samples=np.frombuffer(raw,np.float32)
windows=samples[:len(samples)//4800*4800].reshape(-1,4800)
rms=np.sqrt((windows**2).mean(axis=1))
tones=np.abs(np.fft.rfft(windows,axis=1))[:,[33,66]]/2400
video=sp.check_output(ff('-i',movie,'-an','-vf','scale=320:180','-pix_fmt','rgb24','-f','rawvideo','pipe:1'))
frames=np.frombuffer(video,np.uint8).reshape(-1,180,320,3)
reference=pixels(Image.open('capture/reference.png').resize((320,180)))
# Compare each decoded frame to the clean stage, excluding only caption/spectrum and birds.
mask=np.ones((180,320),bool)
mask[97:159,12:150]=False
mask[44:77,70:130]=False
errors=[float(np.abs(frame-reference)[mask].mean()) for frame in frames]
for i in [0,len(frames)//2,len(frames)-1]:
    Image.fromarray(frames[i]).save(f'capture/frame-{i}.png')
corner=float(np.abs(frames[:,:25,235:].astype(np.float32)-reference[:25,235:]).mean(axis=(1,2,3)).max())
report=dict(cornerMAE=corner,frames=len(frames),audioSeconds=len(samples)/48000,peakBackgroundMAE=max(errors),
    minRMS=float(min(rms[2:-2])),first330=float(np.median(tones[10:40,0])),
    last660=float(np.median(tones[-40:-10,1])),titles=sorted(titles),before=before,after=after,offset=[left,top])
print(report)
Path('capture/report.json').write_text(json.dumps(report,indent=2))
with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:print('## FFmpeg · X11 + PulseAudio\n\n```json\n'+json.dumps(report,indent=2)+'\n```',file=out)
assert titles=={'330','660'} and before==after
assert 535<=len(frames)<=545 and 17.9<report['audioSeconds']<18.2
assert corner<8 and max(errors)<8 and report['minRMS']>.001 and min(report['first330'],report['last660'])>.03
