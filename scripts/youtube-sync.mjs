// 21/12/2026 (الناشر: قناة يوتيوب تنشر، والأفضل أن تكون على الموقع): كلّ فيديو جديد في قناة AXIOM+
// يظهر وحده في قسم الوسائط حلقةَ فيديو، بعنوانه ووصفه وصورته. والحلقة الموجودة بالعنوان نفسه
// (مثل حلقات "استمع عبر AXIOM+") يُضاف إليها رابط الفيديو بدل تكرارها. يعمل مرّة في الساعة.
import { query, mutate } from './lib.mjs';
import { norm, parseFeed } from './youtube-rules.mjs';

const HANDLE = 'https://www.youtube.com/@axiomplusmedia';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PID = process.env.SANITY_PROJECT_ID, DATASET = process.env.SANITY_DATASET || 'production', TOKEN = process.env.SANITY_WRITE_TOKEN;

const state = (await query(`*[_id=="youtube-state"][0]{at, channelId}`)) || {};
if (state.at && Date.now() - Date.parse(state.at) < 55 * 60e3 && !process.env.FORCE) { console.log('يوتيوب: فُحص قبل أقلّ من ساعة.'); process.exit(0); }

let channelId = state.channelId;
if (!channelId) {
  const page = await fetch(HANDLE, { headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en' } }).then((r) => r.text()).catch(() => '');
  channelId = page.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1] || page.match(/channel\/(UC[\w-]{22})/)?.[1];
}
if (!channelId) { console.log('يوتيوب: تعذّر معرفة معرّف القناة.'); process.exit(0); }
const xml = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { headers: { 'User-Agent': UA } }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
const videos = parseFeed(xml);
const eps = (await query(`*[_type=="episode" && !(_id in path("drafts.**"))]{_id, title, youtubeUrl, "cover": defined(cover.asset)}`)) || [];

async function thumb(id) {
  for (const size of ['maxresdefault', 'hqdefault']) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`).catch(() => null);
    if (!r?.ok) continue;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 5000) continue; // صورة يوتيوب الرمادية الفارغة
    const up = await fetch(`https://${PID}.api.sanity.io/v2025-02-19/assets/images/${DATASET}?filename=youtube-${id}.jpg`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'image/jpeg' }, body: buf });
    if (up.ok) return (await up.json()).document._id;
  }
  return null;
}

const muts = [], log = [];
for (const v of videos) {
  const url = `https://www.youtube.com/watch?v=${v.id}`;
  if (eps.some((e) => (e.youtubeUrl || '').includes(v.id))) continue;
  const same = eps.find((e) => !e.youtubeUrl && norm(e.title) && norm(e.title) === norm(v.title));
  if (same) {
    muts.push({ patch: { id: same._id, set: { youtubeUrl: url } } });
    log.push(`رُبط: ${v.title}`);
    continue;
  }
  const img = await thumb(v.id);
  muts.push({ createIfNotExists: {
    _id: `yt-${v.id.replace(/[^\w-]/g, '')}`, _type: 'episode', mediaType: 'video', title: v.title,
    slug: { _type: 'slug', current: `video-${v.id.toLowerCase().replace(/[^a-z0-9-]/g, '')}` },
    description: v.description.split('\n').filter(Boolean).slice(0, 3).join(' ').slice(0, 400),
    youtubeUrl: url, publishedAt: v.published || new Date().toISOString(),
    ...(img ? { cover: { _type: 'image', asset: { _type: 'reference', _ref: img } } } : {}),
  } });
  log.push(`جديد: ${v.title}`);
}
muts.push({ createOrReplace: { _id: 'youtube-state', _type: 'automationLog', at: new Date().toISOString(), channelId, videos: videos.length } });
await mutate(muts);
console.log(`يوتيوب: القناة ${channelId}، ${videos.length} فيديو في الخلاصة، ${log.length} تغيير.`);
log.forEach((l) => console.log('  ' + l));
