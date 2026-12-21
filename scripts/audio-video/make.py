# 21/12/2026 (الناشر: فيديو من نقاشات "استمع عبر AXIOM+" بلا أداة مدفوعة): خلفية بهويّة AXIOM+ تُرسم في
# متصفّح (الحروف العربية متّصلة)، واسم المتكلّم يضيء حين يتكلّم (من فصل الصوتين)، وموجة صوتية وشريط تقدّم.
import json, subprocess, sys, html, os
ep_title, cover, wav, runs_path, out = sys.argv[1:6]
logo = os.path.abspath('public/brand/logo.png')
tpl = open('scripts/audio-video/frame.html', encoding='utf8').read()
def frame(name, hamed_on):
    h = tpl.replace('LOGO', 'file://' + logo).replace('COVER', cover).replace('TITLE', html.escape(ep_title)) \
           .replace('chip HAMED', 'chip on' if hamed_on else 'chip').replace('chip ZARIA', 'chip' if hamed_on else 'chip on')
    p = f'/tmp/{name}.html'; open(p, 'w', encoding='utf8').write(h)
    subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--hide-scrollbars', '--virtual-time-budget=8000',
                    '--window-size=1920,1080', f'--screenshot=/tmp/{name}.png', 'file://' + p], check=True, capture_output=True)
frame('hamed', True); frame('zaria', False)
d = json.load(open(runs_path)); D = d['duration']
z = [r for r in d['runs'] if r[2] == 1]
en = '+'.join(f'between(t,{a:.2f},{b:.2f})' for a, b, _ in z) or '0'
flt = (
  f"[1:v]format=rgba[z];[0:v][z]overlay=0:0:enable='{en}'[bg];"
  f"[2:a]showwaves=s=1760x150:mode=cline:rate=25:colors=0xff3b3b,format=rgba,colorchannelmixer=aa=0.85[w];"
  f"[bg][w]overlay=80:850[v1];"
  f"color=c=0x2a2a31:s=1760x8:r=25[track];color=c=0xcc0000:s=1760x8:r=25[bar];"
  f"[track][bar]overlay=x='-1760+1760*t/{D:.2f}':y=0[prog];"
  f"[v1][prog]overlay=80:1030:shortest=1,scale=1280:720,format=yuv420p[v]"
)
cmd = ['ffmpeg', '-loglevel', 'error', '-y', '-loop', '1', '-framerate', '25', '-i', '/tmp/hamed.png', '-loop', '1', '-framerate', '25', '-i', '/tmp/zaria.png',
       '-i', wav, '-filter_complex', flt, '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-tune', 'stillimage',
       '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out]
subprocess.run(cmd, check=True)
print(f'الفيديو: {out}، {D/60:.1f} دقيقة، {len(z)} مداخلة لزارية')
