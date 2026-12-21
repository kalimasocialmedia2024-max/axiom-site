// 21/12/2026 (الناشر: شخصيات تبدو حقيقية تناقش ملفّات "استمع عبر AXIOM+"): حلقة صوتية + صورة المقدّمَين
// تصير فيديو نقاش بشخصيتين تتحرّك شفاههما مع صوتيهما (WaveSpeed InfiniteTalk multi). لا يُنشر شيء آلياً:
// الفيديو يُحفظ في غرفة التحرير (avatar-<id>) ليراجعه الناشر قبل رفعه إلى القناة.
import { readFileSync } from 'node:fs';
import { query, mutate, uploadFile } from '../lib.mjs';

const KEY = process.env.WAVESPEED_API_KEY;
const EP = process.env.EPISODE_ID, RES = process.env.RESOLUTION || '480p';
if (!KEY) { console.log('مفتاح WAVESPEED_API_KEY غير موجود في أسرار GitHub.'); process.exit(1); }
const ep = await query(`*[_id==$id][0]{_id, title, "audio": audio.asset->url}`, { id: EP });
const img = process.env.IMAGE_URL || (await query(`*[_id=="avatar-presenters"][0].image.asset->url`));
if (!ep?.audio || !img) { console.log(`ينقص: ${!ep?.audio ? 'صوت الحلقة' : ''} ${!img ? 'صورة المقدّمَين (avatar-presenters)' : ''}`); process.exit(1); }

const up = async (f, name) => {
  const id = await uploadFile(readFileSync(f), name, 'audio/mpeg');
  return query(`*[_id==$id][0].url`, { id });
};
const left = await up('/tmp/low.mp3', `avatar-${EP}-left.mp3`), right = await up('/tmp/high.mp3', `avatar-${EP}-right.mp3`);
const H = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const sub = await fetch('https://api.wavespeed.ai/api/v3/wavespeed-ai/infinitetalk/multi', { method: 'POST', headers: H, body: JSON.stringify({
  image: img, left_audio: left, right_audio: right, order: 'meanwhile', resolution: RES,
  prompt: 'Two news presenters, a man on the left and a woman on the right, discuss politics calmly in a modern TV studio; natural expressions, subtle head movement, stable identity.',
}) }).then((r) => r.json());
const pid = sub?.data?.id;
if (!pid) { console.log('فشل الإرسال:', JSON.stringify(sub).slice(0, 400)); process.exit(1); }
console.log('أُرسل:', pid);
let out = null;
for (let i = 0; i < 300; i++) {
  await new Promise((r) => setTimeout(r, 15000));
  const r = await fetch(`https://api.wavespeed.ai/api/v3/predictions/${pid}/result`, { headers: H }).then((x) => x.json()).catch(() => null);
  const st = r?.data?.status;
  if (st === 'completed') { out = r.data.outputs?.[0]; break; }
  if (['failed', 'cancelled', 'timeout', 'deleted'].includes(st)) { console.log('فشل التوليد:', JSON.stringify(r.data).slice(0, 400)); process.exit(1); }
}
if (!out) { console.log('انتهت المهلة دون نتيجة.'); process.exit(1); }
const vid = Buffer.from(await (await fetch(out)).arrayBuffer());
const vidId = await uploadFile(vid, `avatar-${EP}.mp4`, 'video/mp4');
const url = await query(`*[_id==$id][0].url`, { id: vidId });
await mutate([{ createOrReplace: { _id: `avatar-${EP.replace(/[^\w-]/g, '')}`, _type: 'automationLog', at: new Date().toISOString(), episode: EP, title: ep.title, resolution: RES, video: url, status: 'بانتظار مراجعة الناشر' } }]);
console.log('الفيديو جاهز:', url);
