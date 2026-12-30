// 21/12/2026 (الناشر: قناة يوتيوب تنشر، والأفضل أن تكون على الموقع): كلّ فيديو جديد في قناة AXIOM+
// يظهر وحده في قسم الوسائط حلقةَ فيديو، بعنوانه ووصفه وصورته. والحلقة الموجودة بالعنوان نفسه
// (مثل حلقات "استمع عبر AXIOM+") يُضاف إليها رابط الفيديو بدل تكرارها. يعمل مرّة في الساعة.
import { query, mutate } from './lib.mjs';
import { norm, parseFeed, cleanTitle, siteSlug, ytKind, ytSiteTitle, ytDocTitle, ytSiteKind } from './youtube-rules.mjs';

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
const eps = (await query(`*[_type=="episode" && !(_id in path("drafts.**"))]{_id, title, autoTitle, youtubeUrl, mediaType, ytFormat, "program": program._ref, "cover": defined(cover.asset)}`)) || [];
// شورت أم فيديو عادي: يُسأل يوتيوب عن رابط /shorts/ بلا تتبّع التحويل.
async function kindOf(id) {
  const r = await fetch(`https://www.youtube.com/shorts/${id}`, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': UA } }).catch(() => null);
  return r ? ytKind(r.status, r.headers.get('location') || '') : null;
}
// عنوان الشورت على الموقع: عنوان المقالة المذكورة في وصفه إن وُجدت، وإلّا عنوان القناة بعد تنظيفه.
// 26/12/2026 (الناشر: "الشورتات على حالها، فقط الفيديو"): الفيديو الطويل عنوانه "تحليل | " وعنوانه في القناة.
const slugs = videos.map((v) => siteSlug(v.description)).filter(Boolean);
const arts = slugs.length ? (await query(`*[_type=="article" && slug.current in $s && workflow=="published"]{"s": slug.current, title}`, { s: slugs })) || [] : [];
for (const v of videos) v.shortTitle = arts.find((a) => a.s === siteSlug(v.description))?.title || cleanTitle(v.title) || v.title;
const titleFor = (v, kind) => (kind === 'documentary' ? ytDocTitle(v.title) || v.title : kind === 'video' ? ytSiteTitle(v.title) || v.title : v.shortTitle);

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
  const mine = eps.find((e) => (e.youtubeUrl || '').includes(v.id));
  if (mine) {
    // يُصحَّح العنوان الآلي فقط؛ ما عدّله الفريق بيده لا يُمسّ.
    // 30/12/2026: فيديو طويل عنوانه "وثائقيات ..." يُنقل إلى قسم الوثائقيات.
    const mt = ytSiteKind(mine.mediaType, v.title);
    if (/^yt-/.test(mine._id) && mt !== mine.mediaType) { muts.push({ patch: { id: mine._id, set: { mediaType: mt, ytFormat: 'video' } } }); log.push(`نوع: ${v.title} ← وثائقيات`); }
    const want = titleFor(v, mt);
    if (/^yt-/.test(mine._id) && (!mine.autoTitle || mine.title === mine.autoTitle) && mine.title !== want) { muts.push({ patch: { id: mine._id, set: { title: want, autoTitle: want } } }); log.push(`عنوان: ${want}`); }
    continue;
  }
  const same = eps.find((e) => !e.youtubeUrl && norm(e.title) && (norm(e.title) === norm(v.title) || norm(e.title) === norm(v.shortTitle)));
  if (same) {
    muts.push({ patch: { id: same._id, set: { youtubeUrl: url } } });
    log.push(`رُبط: ${v.title}`);
    continue;
  }
  const img = await thumb(v.id);
  const fmt = (await kindOf(v.id)) || 'video';
  const kind = ytSiteKind(fmt, v.title);
  muts.push({ createIfNotExists: {
    _id: `yt-${v.id.replace(/[^\w-]/g, '')}`, _type: 'episode', mediaType: kind, ytFormat: fmt, title: titleFor(v, kind), autoTitle: titleFor(v, kind),
    slug: { _type: 'slug', current: `video-${v.id.toLowerCase().replace(/[^a-z0-9-]/g, '')}` },
    description: v.description.split('\n').filter(Boolean).slice(0, 3).join(' ').slice(0, 400),
    youtubeUrl: url, publishedAt: v.published || new Date().toISOString(),
    ...(img ? { cover: { _type: 'image', asset: { _type: 'reference', _ref: img } } } : {}),
  } });
  log.push(`جديد: ${v.title}`);
}
// 21/12/2026 (الناشر: القناة ستنظّم فيديوهاتها في أقسام): كلّ قائمة تشغيل في القناة تصير "برنامجاً" في قسم
// الوسائط على الموقع، وكلّ فيديو فيها يُنسب إلى برنامجه. ما يُضاف إلى القوائم في يوتيوب يظهر هنا وحده.
const plPage = await fetch(`${HANDLE}/playlists`, { headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en' } }).then((r) => r.text()).catch(() => '');
const plIds = [...new Set([...plPage.matchAll(/"playlistId":"((?:PL|OL)[\w-]{10,})"/g)].map((m) => m[1]))].slice(0, 20);
const progs = (await query(`*[_type=="program"]{_id}`)) || [];
let order = 10;
for (const pl of plIds) {
  const px = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${pl}`, { headers: { 'User-Agent': UA } }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
  const plTitle = cleanTitle((px.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  if (!plTitle) continue;
  const pid = `ytpl-${pl.replace(/[^\w-]/g, '')}`;
  if (!progs.some((p) => p._id === pid)) { muts.push({ createIfNotExists: { _id: pid, _type: 'program', title: plTitle, slug: { _type: 'slug', current: `playlist-${pl.toLowerCase().replace(/[^a-z0-9-]/g, '')}` }, order: order } }); log.push(`برنامج: ${plTitle}`); }
  order += 1;
  for (const v of parseFeed(px)) {
    const ep = eps.find((e) => (e.youtubeUrl || '').includes(v.id));
    const id = ep?._id || `yt-${v.id.replace(/[^\w-]/g, '')}`;
    // فيديو لم يُنشأ بعد (أقدم من خلاصة القناة) لا يُرقَّع، كي لا تفشل الدفعة كلّها.
    if (!ep && !videos.some((x) => x.id === v.id)) continue;
    if (!ep?.program) muts.push({ patch: { id, setIfMissing: { program: { _type: 'reference', _ref: pid } } } });
  }
}
// الحلقات الآلية القديمة (قبل 26/12 كانت كلّها "فيديو") تُصنَّف شورت أو فيديو مرّة واحدة، 40 في الدورة.
for (const e of eps.filter((x) => /^yt-/.test(x._id) && !x.ytFormat && ['video', 'short'].includes(x.mediaType)).slice(0, 40)) {
  const vid = (e.youtubeUrl || '').match(/[?&]v=([\w-]{6,})/)?.[1];
  const k = vid && (await kindOf(vid));
  if (!k) continue;
  muts.push({ patch: { id: e._id, set: { mediaType: k, ytFormat: k } } });
  if (k !== e.mediaType) log.push(`نوع: ${e.title} ← ${k === 'short' ? 'شورت' : 'فيديو'}`);
}
muts.push({ createOrReplace: { _id: 'youtube-state', _type: 'automationLog', at: new Date().toISOString(), channelId, videos: videos.length } });
await mutate(muts);
console.log(`يوتيوب: القناة ${channelId}، ${videos.length} فيديو في الخلاصة، ${log.length} تغيير.`);
log.forEach((l) => console.log('  ' + l));
