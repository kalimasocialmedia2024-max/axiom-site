// ريل "أبرز الأخبار": 4 إلى 5 أخبار بصورها وعناوينها، صوت حيويّ يقرأ العناوين، وخاتمة "من أكسيوم بلاس".
// لا ينشر شيئاً: يكتب roundup-<voice>.mp4 للفحص. VOICES: nada,adam,kore.
import { query } from './lib.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { cardLabel } from './social-label.mjs';
import { tashkeel } from './tashkeel.mjs';
const run = promisify(execFile);
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EL = process.env.ELEVENLABS_API_KEY, GK = process.env.GEMINI_API_KEY;
const N = Number(process.env.ITEMS || 4);
import { AXES } from '../src/lib/config.js';

// الاختيار بالسياسة التحريرية: لا موجز صحافة ولا رياضة ولا منوّعات؛ العاجل ثمّ المميّز ثمّ أخبار المحاور ثمّ لبنان والعربي.
// خبر واحد لكلّ لسان (محور أو قسم)، من آخر 18 ساعة، وعنوان قصير. 4 أخبار ليبقى الريل نحو 30 ثانية.
const pool = await query(`*[_type=="article" && kind=="news" && defined(mainImage.asset) && !(_id in path("drafts.**")) && publishedAt > $since && !(section in ["world-press","sports","variety","health"])] | order(publishedAt desc)[0...80]{title, section, tags, kind, breaking, featured, "img": mainImage.asset->url}`, { since: new Date(Date.now() - 18 * 3600e3).toISOString() });
const axisOf = (a) => AXES.findIndex((x) => x.tags && (a.tags || []).some((t) => x.tags.includes(t)));
const score = (a) => (a.breaking ? 100 : 0) + (a.featured ? 50 : 0) + (a.section === 'local' ? 30 : 0) + (axisOf(a) >= 0 ? 25 - axisOf(a) * 2 : 0) + (a.section === 'regional' ? 5 : 0);
const seen = new Set(), items = [];
for (const a of pool.sort((x, y) => score(y) - score(x))) {
  const lab = cardLabel(a);
  if (a.title.length > 80 || /موجز|الصحافة/.test(a.title) || seen.has(lab)) continue;
  seen.add(lab); items.push({ ...a, lab });
  if (items.length >= N) break;
}
console.log('الأخبار:', items.map((x) => `${x.lab}: ${x.title}`).join(' | '));

const fonts = "@import url('https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@700;800;900&display=block');";
const LOGO = `file://${join(ROOT, 'public/brand/logo-stack.png')}`;
const base = `html,body{margin:0;width:540px;height:960px;overflow:hidden;background:#000}.p{width:540px;height:960px;position:relative;overflow:hidden;background:#000;direction:rtl;font-family:'Noto Kufi Arabic',sans-serif}`;
const story = (a, i) => `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}${base}
.band{position:absolute;top:520px;left:0;right:0;height:116px;background:#CC0000}
.ph{position:absolute;inset:0 0 auto 0;height:570px;background:#222 url('${esc(a.img)}?w=1200&fm=jpg&q=85') center 30%/cover;border-bottom-right-radius:34px}
.tabw{position:absolute;top:532px;right:36px}.sh{position:absolute;top:10px;right:-10px;left:10px;bottom:-10px;background:#000;border-radius:3px}
.tab{position:relative;background:#fff;color:#CC0000;font-weight:800;font-size:21px;padding:6px 22px 5px;border-radius:3px;white-space:nowrap}
.rail{position:absolute;top:604px;right:0;width:20px;bottom:0;background:#CC0000}
.panel{position:absolute;top:604px;left:0;right:20px;bottom:0;background:#000;border-top-right-radius:18px}
.logo{position:absolute;top:514px;left:22px;width:80px;height:80px;border-radius:50%;background:#000;z-index:3}.logo img{position:absolute;width:54px;left:13px;top:calc(50% - 23px)}
h1{position:absolute;top:632px;right:44px;left:40px;margin:0;color:#fff;font-weight:900;font-size:${a.title.length > 60 ? 28 : 32}px;line-height:1.45}
.n{position:absolute;top:24px;left:24px;background:#CC0000;color:#fff;font-weight:900;font-size:20px;padding:4px 14px;border-radius:3px}
</style></head><body><div class="p"><div class="band"></div><div class="ph"></div><div class="n">${i + 1}/${items.length}</div><div class="tabw"><div class="sh"></div><div class="tab">${esc(a.lab)}</div></div>
<div class="rail"></div><div class="panel"></div><div class="logo"><img src="${LOGO}"></div><h1>${esc(a.title)}</h1></div></body></html>`;
const card = (big, small) => `<!doctype html><html><head><meta charset="utf-8"><style>${fonts}${base}
.c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center}
.c img{width:230px}.b{color:#fff;font-weight:900;font-size:36px;line-height:1.4;padding:0 40px}.s{color:#CC0000;font-weight:800;font-size:22px}
.bar{position:absolute;left:0;right:0;bottom:0;height:14px;background:#CC0000}</style></head><body><div class="p"><div class="c"><img src="${LOGO}"><div class="b">${esc(big)}</div><div class="s">${esc(small)}</div></div><div class="bar"></div></div></body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'roundup-'));
const shot = async (html, name) => {
  writeFileSync(join(dir, `${name}.html`), html);
  await run(process.env.CHROME_BIN || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    '--force-device-scale-factor=2', '--window-size=540,960', '--virtual-time-budget=8000', `--screenshot=${join(dir, `${name}.png`)}`, `file://${join(dir, `${name}.html`)}`], { timeout: 60000 });
  return join(dir, `${name}.png`);
};
const day = new Intl.DateTimeFormat('ar-LB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Beirut' }).format(new Date());
const frames = [await shot(card('أبرز الأخبار', day), 'intro')];
for (const [i, a] of items.entries()) frames.push(await shot(story(a, i), `s${i}`));
frames.push(await shot(card('تابعونا', 'axiomplusmedia.com'), 'outro'));

const lines = ['أبرزُ الأخبار، مع أكسيوم بلاس.', ...items.map((a) => a.title + '.'), 'كانت هذه أبرزَ الأخبار من أكسيوم بلاس. لا تنسَوا المتابعة.'];
const dur = async (f) => Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f])).stdout.trim());
const vs = EL ? (await (await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': EL } })).json()).voices || [] : [];
const pick = (n) => { const h = vs.filter((x) => (x.name || '').trim().toLowerCase() === n); return h.find((x) => x.category !== 'premade') || h[0]; };

async function speak(name, text, file) {
  if (name === 'kore') {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent', {
      method: 'POST', headers: { 'x-goog-api-key': GK, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'اقرئي بنبرة مذيعة أخبار شابّة، حيويّة وسريعة الإيقاع كما في مقاطع الأخبار القصيرة على وسائل التواصل، بالفصحى وبلا تكلّف: ' + text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } }) });
    if (!r.ok) throw new Error(`Gemini TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const b64 = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    writeFileSync(file + '.pcm', Buffer.from(b64, 'base64'));
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', file + '.pcm', '-af', 'atempo=1.08', file]);
    return;
  }
  const v = pick(name); if (!v) throw new Error('لا صوت ' + name);
  // إعدادات أكثر حيوية: ثبات أقلّ، وأسلوب أعلى، وسرعة أعلى قليلاً.
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice_id}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': EL, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', language_code: 'ar', voice_settings: { stability: 0.32, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true, speed: 1.1 } }) });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

const said = [];
for (const l of lines) said.push(await tashkeel(l));
console.log('النصّ المشكَّل:', said.join(' / '));
for (const name of (process.env.VOICES || 'nada,adam,kore').split(',')) {
  try {
    const segs = [];
    for (const [i, t] of said.entries()) {
      const mp3 = join(dir, `${name}-${i}.mp3`); await speak(name, t, mp3);
      const d = (await dur(mp3)) + 0.35, seg = join(dir, `${name}-${i}.mp4`);
      await run('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-i', frames[i], '-i', mp3, '-t', String(d),
        '-vf', 'scale=1080:1920,setsar=1,fps=30,format=yuv420p', '-af', 'apad', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-b:a', '128k', seg]);
      segs.push(seg);
    }
    const list = join(dir, `${name}.txt`); writeFileSync(list, segs.map((s) => `file '${s}'`).join('\n'));
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', `roundup-${name}.mp4`]);
    console.log(`ريل ${name}: ${(await dur(`roundup-${name}.mp4`)).toFixed(1)} ثانية`);
  } catch (e) { console.log(`فشل ${name}: ${e.message}`); }
}
