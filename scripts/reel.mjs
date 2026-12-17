// ريل تجريبيّ (9:16) من خبر: بطاقة القالب المعتمد، يظهر العنوان ثمّ الفقرة (بلا تكبير للإطار كي لا يُقصّ النصّ)،
// وصوت يقرأ العنوان والفقرة. لا ينشر شيئاً: يكتب reel-<voice>.mp4 لفحصه.
// المدخلات: SLUG (اختياري، وإلّا أحدث خبر مميّز أو أحدث خبر بصورة)، VOICES (nada,adam).
import { query } from './lib.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { leadText } from './ig-card.mjs';
import { cardLabel } from './social-label.mjs';
import { tashkeel } from './tashkeel.mjs';
const run = promisify(execFile);
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EL = process.env.ELEVENLABS_API_KEY;
if (!EL) throw new Error('لا مفتاح ElevenLabs');

const slug = process.env.SLUG;
const a = await query(`*[_type=="article" && kind=="news" && defined(mainImage.asset) && !(_id in path("drafts.**")) ${slug ? '&& slug.current==$slug' : ''}] | order(featured desc, publishedAt desc)[0]{title, excerpt, kind, section, tags, "img": mainImage.asset->url, "lead": array::join(body[_type == "block"][0].children[].text, "")}`, slug ? { slug } : {});
const title = a.title, lead = leadText(a.lead || a.excerpt, 200), label = cardLabel(a);
console.log('الخبر:', title);

// الأصوات
const vs = (await (await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': EL } })).json()).voices || [];
const pick = (n) => { const h = vs.filter((x) => (x.name || '').trim().toLowerCase() === n); return h.find((x) => x.category !== 'premade') || h[0]; };

// الإطارات الثلاثة: الخلفية، ثمّ العنوان، ثمّ الفقرة
const fonts = "@import url('https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@700;800;900&family=IBM+Plex+Sans+Arabic:wght@400&display=block');";
const frame = (step) => `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}
html,body{margin:0;width:540px;height:960px;overflow:hidden;background:#000}
.p{width:540px;height:960px;position:relative;overflow:hidden;background:#000;direction:rtl;font-family:'Noto Kufi Arabic',sans-serif}
.band{position:absolute;top:440px;left:0;right:0;height:116px;background:#CC0000}
.ph{position:absolute;inset:0 0 auto 0;height:490px;background:#222 url('${esc(a.img)}?w=1200&fm=jpg&q=85') center 30%/cover;border-bottom-right-radius:34px}
.tabw{position:absolute;top:452px;right:36px}.sh{position:absolute;top:10px;right:-10px;left:10px;bottom:-10px;background:#000;border-radius:3px}
.tab{position:relative;background:#fff;color:#CC0000;font-weight:800;font-size:21px;padding:6px 22px 5px;border-radius:3px;white-space:nowrap}
.rail{position:absolute;top:524px;right:0;width:20px;bottom:0;background:#CC0000}
.panel{position:absolute;top:524px;left:0;right:20px;bottom:0;background:#000;border-top-right-radius:18px}
.logo{position:absolute;top:434px;left:22px;width:80px;height:80px;border-radius:50%;background:#000;z-index:3}
.logo img{position:absolute;width:54px;left:13px;top:calc(50% - 23px)}
.txt{position:absolute;top:548px;right:44px;left:40px;display:flex;flex-direction:column;gap:18px}
h1{margin:0;color:#fff;font-weight:900;font-size:${title.length > 60 ? 27 : 31}px;line-height:1.45;visibility:${step >= 1 ? 'visible' : 'hidden'}}
.lead{color:#fff;font-weight:700;font-size:17px;line-height:1.85;border-right:5px solid #CC0000;padding-right:14px;visibility:${step >= 2 ? 'visible' : 'hidden'}}
.more{color:#9a9aa2;font-family:'IBM Plex Sans Arabic',sans-serif;font-size:13px;visibility:${step >= 2 ? 'visible' : 'hidden'}}
</style></head><body><div class="p"><div class="band"></div><div class="ph"></div><div class="tabw"><div class="sh"></div><div class="tab">${esc(label)}</div></div>
<div class="rail"></div><div class="panel"></div><div class="logo"><img src="file://${join(ROOT, 'public/brand/logo-stack.png')}"></div>
<div class="txt"><h1>${esc(title)}</h1><div class="lead">${esc(lead)}</div><div class="more">الخبر كاملاً في رابط الصفحة</div></div></div></body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'reel-'));
for (const s of [0, 1, 2]) {
  writeFileSync(join(dir, `f${s}.html`), frame(s));
  await run(process.env.CHROME_BIN || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    '--force-device-scale-factor=2', '--window-size=540,960', '--virtual-time-budget=8000', `--screenshot=${join(dir, `f${s}.png`)}`, `file://${join(dir, `f${s}.html`)}`], { timeout: 60000 });
}

const dur = async (f) => Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f])).stdout.trim());
for (const name of (process.env.VOICES || (process.env.GEMINI_API_KEY ? 'nada,adam,kore' : 'nada,adam')).split(',')) {
  const gem = name === 'kore';
  const v = gem ? { voice_id: 'Kore' } : pick(name); if (!v) { console.log('لا صوت', name); continue; }
  const say = async (text0, file) => {
    const text = await tashkeel(text0);
    if (gem) {
      // صوت Kore من Gemini (المستوى المجّاني): يعيد PCM 24kHz يُحوَّل إلى mp3.
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent', {
        method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'اقرأ بصوت مذيعة أخبار هادئة وواضحة بالفصحى: ' + text }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } }) });
      if (!r.ok) throw new Error(`Gemini TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const b64 = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      writeFileSync(file + '.pcm', Buffer.from(b64, 'base64'));
      await run('ffmpeg', ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', file + '.pcm', file]);
      return;
    }
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice_id}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'xi-api-key': EL, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: process.env.ELEVEN_MODEL || 'eleven_multilingual_v2', language_code: 'ar', voice_settings: { stability: 0.5, similarity_boost: 0.75 } }) });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${await r.text()}`);
    writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  };
  const t1 = join(dir, `${name}-t.mp3`), t2 = join(dir, `${name}-l.mp3`);
  await say(title, t1); await say(lead, t2);
  const d1 = await dur(t1), d2 = await dur(t2);
  const s1 = 0.7, s2 = s1 + d1 + 0.5, D = s2 + d2 + 1.2;   // العنوان عند 0.7ث، الفقرة بعد نهاية قراءة العنوان
  const out = `reel-${name}.mp4`;
  await run('ffmpeg', ['-y',
    '-loop', '1', '-t', String(D), '-i', join(dir, 'f0.png'),
    '-loop', '1', '-t', String(D), '-i', join(dir, 'f1.png'),
    '-loop', '1', '-t', String(D), '-i', join(dir, 'f2.png'),
    '-i', t1, '-i', t2,
    '-filter_complex',
    `[1]format=rgba,fade=t=in:st=${s1}:d=0.4:alpha=1[b];[2]format=rgba,fade=t=in:st=${s2 - 0.3}:d=0.4:alpha=1[c];` +
    `[0][b]overlay[ab];[ab][c]overlay,scale=1080:1920,setsar=1,` +
    `fps=30,format=yuv420p[v];` +
    `[3]adelay=${Math.round(s1 * 1000)}|${Math.round(s1 * 1000)}[a1];[4]adelay=${Math.round(s2 * 1000)}|${Math.round(s2 * 1000)}[a2];[a1][a2]amix=inputs=2:duration=longest:normalize=0,apad[a]`,
    '-map', '[v]', '-map', '[a]', '-t', String(D), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], { timeout: 300000, maxBuffer: 1e8 });
  console.log(`ريل ${name}: ${D.toFixed(1)} ثانية`);
}
