// مدقّق الموقع: يقرأ الصفحات الحيّة كما يراها القارئ، فيصلح ما يمكن إصلاحه آلياً ويسجّل الباقي.
// يعمل كلّ ربع ساعة. الغاية ألّا يتكرّر الخطأ نفسه: كلّ نمط يُكتشف يتحوّل إلى إصلاح دائم.
//  1) صورة لا تُحمَّل: تُسجَّل لنطاقها؛ القاعدة في audit-rules.mjs (5 صور مختلفة فاشلة وأغلبية فاشلة، والنطاقات المسموحة بقرار الناشر محميّة).
//  2) صورة صغيرة (عرضها أقلّ من 600): تُسجَّل، وإن كانت صورة مصدر في خبر لم يعدّله الفريق وله مدخل في المكتبة يتولّاه حارس الصور.
//  3) صورة واحدة على أكثر من خبر في الصفحة نفسها.
//  4) نصّ يراه القارئ بلا همزة ("ارشيف").
import { query, mutate } from './lib.mjs';
import { decideExclusions, mergeHosts, staleSections, canAutoFix } from './audit-rules.mjs';
import { imageFixer } from './image-fix.mjs';

const SITE = 'https://axiomplusmedia.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const PAGES = ['/', '/news/', '/section/local/', '/section/regional/', '/section/economy/', '/section/sports/', '/section/health/', '/section/variety/', '/section/world-press/', '/section/asrar/',
  // 24/12/2026: صفحات سقطت مع الصفحة الرئيسية (وسوم بصيغة خاطئة) فتُفحص هي أيضاً.
  `/tag/${encodeURIComponent('لبنان')}/`, '/sitemap.xml', '/rss.xml', '/writers/', '/media/'];

const dims = (b) => {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') {
    const t = b.slice(12, 16).toString();
    if (t === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
    if (t === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  if (b.slice(0, 3).toString() === 'GIF') return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  return null;
};
async function probe(url) {
  // صور Sanity: الأبعاد في اسم الملفّ.
  const m = url.match(/cdn\.sanity\.io\/images\/[^?]*-(\d+)x(\d+)\.\w+/);
  if (m) return { ok: true, w: +m[1], h: +m[2] };
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Range: 'bytes=0-131071', Accept: 'image/*' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok || !/image/.test(r.headers.get('content-type') || '')) return { ok: false, why: `${r.status} ${r.headers.get('content-type') || ''}` };
    const b = Buffer.from(await r.arrayBuffer());
    const d = dims(b);
    return { ok: true, ...(d || {}) };
  } catch (e) { return { ok: false, why: String(e.message).slice(0, 60) }; }
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };

const problems = [];
const seen = new Map(); // src -> {ok,w}
const runHosts = {}; // host -> {bad:[], ok:[]}
const note = (h, u, ok) => { if (!h || h.includes('sanity.io')) return; const o = (runHosts[h] ||= { bad: [], ok: [] }); (ok ? o.ok : o.bad).push(u); };
const articleLinks = new Set();
const noImage = new Set(); // أخبار يراها القارئ بلا صورة

for (const path of PAGES) {
  let html;
  try { const r = await fetch(SITE + path, { headers: { 'User-Agent': UA } }); if (!r.ok) { problems.push({ kind: 'page', url: path, detail: `HTTP ${r.status}` }); continue; } html = await r.text(); }
  catch (e) { problems.push({ kind: 'page', url: path, detail: String(e.message) }); continue; }
  if (/(^|[\s>«(])ارشيف/.test(html.replace(/<[^>]+>/g, ' ').replace(/alt="[^"]*"/g, ''))) problems.push({ kind: 'text', url: path, detail: 'كلمة "ارشيف" بلا همزة ظاهرة للقارئ' });
  // كلّ بطاقة: رابط المادّة + صورتها.
  const cards = [...html.matchAll(/<a href="(\/(?:news|analysis|investigation|opinion|study|special|report)\/[^"]+)"[^>]*>\s*<div class="media[^"]*"[^>]*><img src="([^"]+)"([^>]*)>/g)];
  const perPage = new Map();
  for (const [, href, src0, rest] of cards) {
    articleLinks.add(href);
    const src = src0.replace(/&amp;/g, '&');
    const key = src.split('?')[0];
    if (!perPage.has(key)) perPage.set(key, new Set());
    perPage.get(key).add(href);
    if (!seen.has(key)) seen.set(key, await probe(src.includes('cdn.sanity.io') ? key : src));
    const p = seen.get(key);
    const hasFb = /data-fb=/.test(rest);
    note(host(src), key, p.ok);
    // 24/12/2026 (خبر تبون): صورة لا تُحمَّل ولها بديل (data-fb) يظهر مكانها شعار AXIOM+، فالقارئ يرى خبراً بلا صورة.
    // وكذلك البطاقة التي صورتها شعار الموقع نفسه. كلاهما "بلا صورة" ويُصلَح آلياً أدناه.
    if (/\/brand\//.test(key) && /^\/news\//.test(href)) noImage.add(href);
    if (!p.ok) {
      const h = host(src);
      if (!hasFb) problems.push({ kind: 'broken', url: href, detail: `${h} ${p.why || ''}` });
      // البديل عادةً صورة الخبر المرفوعة: لا يُعدّ الخبر بلا صورة إلّا إن كان البديل شعار الموقع.
      else if (/^\/news\//.test(href) && /data-fb="[^"]*\/brand\//.test(rest)) noImage.add(href);
    } else if (p.w && p.w < 600) problems.push({ kind: 'small', url: href, detail: `${p.w}px ${host(src)}` });
  }
  for (const [k, hrefs] of perPage) if (hrefs.size > 1 && !/\/brand\//.test(k)) problems.push({ kind: 'dup', url: path, detail: `${hrefs.size} أخبار بصورة واحدة: ${[...hrefs].slice(0, 3).join(' ')}` });
}

// النطاقات التي تفشل صورها مراراً بالربط المباشر تُسجَّل في noHotlinkDomains: مفتوحة، لكن تُرفع نسخة من صورها
// (الناشر، 17/12/2026: "كلّ المصادر مفتوحة"؛ قائمة المنع excludedImageDomains للعلامات المائية وحدها).
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains, noHotlinkDomains}`)) || {};
const ex = new Set([...(lib.excludedImageDomains || []), ...(lib.noHotlinkDomains || [])].map((d) => String(d).toLowerCase()));
const prev = (await query(`*[_id=="site-audit"][0]{hosts}`)) || {};
const hist = mergeHosts(Object.fromEntries((prev.hosts || []).map((x) => [x.h, x]).filter(([h]) => h)), runHosts);
const newEx = decideExclusions(hist, [...ex]);
if (newEx.length) {
  await mutate([{ patch: { id: 'image-library', setIfMissing: { noHotlinkDomains: [] } } }, { patch: { id: 'image-library', insert: { after: 'noHotlinkDomains[-1]', items: newEx } } }]);
  problems.push(...newEx.map((h) => ({ kind: 'nohotlink', url: h, detail: 'صوره لا تظهر بالربط المباشر: تُرفع نسخة منها' })));
}

// 24/12/2026 (الناشر: "هناك أخطاء تتكرّر باستمرار"): المدقّق يصلح ما يراه القارئ بنفسه بدل أن يسجّله فقط.
// (أ) خبر منشور بلا صورة ظاهرة: صورة الفريق أو صورة الحدث من منفذ آخر، تُرفع وتوضع مكانها فوراً.
const fixedNow = [], unresolved = [];
if (noImage.size) {
  const slugs = [...noImage].map((h) => decodeURIComponent(h.split('/')[2] || ''));
  const docs = (await query(`*[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && slug.current in $slugs]{_id, title, section, source, sourceUrl, feedImage, "ref": mainImage.asset._ref, "slug": slug.current, "by": history[].by}`, { slugs })) || [];
  const fx = await imageFixer({ query, env: { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN }, badHosts: [...(lib.excludedImageDomains || [])], noHotlink: [...(lib.noHotlinkDomains || [])] });
  for (const d of docs.slice(0, 5)) {
    if (d.ref) continue; // له صورة مرفوعة الآن: الصفحة لم تتحدّث بعد، فلا يُستبدل ما وضعه الفريق (خبر تبون، 24/12/2026)
    if (!canAutoFix(d.by)) { unresolved.push(d); continue; }
    const f = await fx({ ...d, ref: null });
    if (f?.mainImage) { await mutate([{ patch: { id: d._id, set: { mainImage: f.mainImage } } }]); fixedNow.push(`${d.title} (${f.note})`); }
    else unresolved.push(d);
  }
  for (const d of unresolved) problems.push({ kind: 'noimage', url: `/news/${d.slug}/`, detail: `منشور بلا صورة ظاهرة، لم يُعثر على بديل: ${d.title}` });
  for (const t of fixedNow) problems.push({ kind: 'noimage-fixed', url: '', detail: t });
}
// (ب) قسم توقّف عن النشر أطول من المعتاد (قسم الصحّة يومان بلا خبر، 24/12/2026).
const latest = (await query(`{${['local', 'regional', 'economy', 'sports', 'health', 'variety'].map((s) => `"${s}": (*[_type=="article" && kind=="news" && workflow=="published" && section=="${s}" && defined(publishedAt) && !(_id in path("drafts.**"))] | order(publishedAt desc))[0].publishedAt`).join(',')}}`)) || {};
for (const s of staleSections(latest)) problems.push({ kind: 'stale', url: `/section/${s.section}/`, detail: `لا خبر منذ ${s.hours} ساعة (الحدّ ${s.limit})` });
// ما يحتاج تدخّلاً عاجلاً: مدير التحرير يقرؤه أوّل كلّ دورة ويرسل إشعاراً للناشر.
const critical = problems.filter((p) => ['page', 'stale', 'noimage'].includes(p.kind));

const key = () => Math.random().toString(36).slice(2, 12);
await mutate([{ createOrReplace: {
  _id: 'site-audit', _type: 'siteAudit', at: new Date().toISOString(),
  checked: { pages: PAGES.length, images: seen.size, articles: articleLinks.size },
  problems: problems.slice(0, 80).map((p) => ({ _key: key(), ...p })),
  critical: critical.slice(0, 30).map((p) => ({ _key: key(), ...p })),
  failHosts: Object.entries(hist).filter(([, o]) => o.bad.length).map(([h, o]) => ({ _key: key(), h, n: o.bad.length, ok: o.ok })),
  hosts: Object.entries(hist).map(([h, o]) => ({ _key: key(), h, bad: o.bad, okList: o.okList })),
} }]);
console.log(`صفحات: ${PAGES.length}، صور: ${seen.size}، مشكلات: ${problems.length}`);
for (const p of problems.slice(0, 60)) console.log(` ${p.kind}: ${p.url} | ${p.detail}`);
