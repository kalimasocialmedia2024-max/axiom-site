// مدقّق الموقع: يقرأ الصفحات الحيّة كما يراها القارئ، فيصلح ما يمكن إصلاحه آلياً ويسجّل الباقي.
// يعمل كلّ ربع ساعة. الغاية ألّا يتكرّر الخطأ نفسه: كلّ نمط يُكتشف يتحوّل إلى إصلاح دائم.
//  1) صورة لا تُحمَّل: يُعدّ نطاقها؛ النطاق الذي تفشل صوره 3 مرّات يُضاف إلى excludedImageDomains فلا يُعرض بعدها أبداً.
//  2) صورة صغيرة (عرضها أقلّ من 600): تُسجَّل، وإن كانت صورة مصدر في خبر لم يعدّله الفريق وله مدخل في المكتبة يتولّاه حارس الصور.
//  3) صورة واحدة على أكثر من خبر في الصفحة نفسها.
//  4) نصّ يراه القارئ بلا همزة ("ارشيف").
import { query, mutate } from './lib.mjs';

const SITE = 'https://axiomplusmedia.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const PAGES = ['/', '/news/', '/section/local/', '/section/regional/', '/section/economy/', '/section/sports/', '/section/health/', '/section/variety/', '/section/world-press/', '/section/asrar/'];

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
const failByHost = new Map();
const articleLinks = new Set();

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
    if (!p.ok) {
      const h = host(src); failByHost.set(h, (failByHost.get(h) || 0) + 1);
      if (!hasFb) problems.push({ kind: 'broken', url: href, detail: `${h} ${p.why || ''}` });
    } else if (p.w && p.w < 600) problems.push({ kind: 'small', url: href, detail: `${p.w}px ${host(src)}` });
  }
  for (const [k, hrefs] of perPage) if (hrefs.size > 1 && !/\/brand\//.test(k)) problems.push({ kind: 'dup', url: path, detail: `${hrefs.size} أخبار بصورة واحدة: ${[...hrefs].slice(0, 3).join(' ')}` });
}

// النطاقات التي تفشل صورها مراراً تُستثنى نهائياً.
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains}`)) || {};
const ex = new Set((lib.excludedImageDomains || []).map((d) => String(d).toLowerCase()));
const prev = (await query(`*[_id=="site-audit"][0]{failHosts}`)) || {};
const hist = Object.fromEntries((prev.failHosts || []).map((x) => [x.h, x.n]));
for (const [h, n] of failByHost) hist[h] = (hist[h] || 0) + n;
const newEx = Object.entries(hist).filter(([h, n]) => n >= 3 && h && !h.includes('sanity.io') && !h.includes('axiomplusmedia') && ![...ex].some((d) => h === d || h.endsWith('.' + d))).map(([h]) => h);
if (newEx.length) {
  await mutate([{ patch: { id: 'image-library', setIfMissing: { excludedImageDomains: [] }, insert: { after: 'excludedImageDomains[-1]', items: newEx } } }]);
  problems.push(...newEx.map((h) => ({ kind: 'excluded', url: h, detail: 'صوره تفشل مراراً: استُثني نهائياً' })));
}

const key = () => Math.random().toString(36).slice(2, 12);
await mutate([{ createOrReplace: {
  _id: 'site-audit', _type: 'siteAudit', at: new Date().toISOString(),
  checked: { pages: PAGES.length, images: seen.size, articles: articleLinks.size },
  problems: problems.slice(0, 80).map((p) => ({ _key: key(), ...p })),
  failHosts: Object.entries(hist).map(([h, n]) => ({ _key: key(), h, n })),
} }]);
console.log(`صفحات: ${PAGES.length}، صور: ${seen.size}، مشكلات: ${problems.length}`);
for (const p of problems.slice(0, 60)) console.log(` ${p.kind}: ${p.url} | ${p.detail}`);
