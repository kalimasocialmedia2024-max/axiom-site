// جلب المحتوى من Sanity عبر واجهة HTTP مباشرة، دون مكتبات إضافية.
// يُقرأ المنشور فقط (published): لا يظهر على الموقع إلا ما نشره رئيس التحرير.

import { SECTIONS } from './config.js';
import { allD1, articleD1, findBySlugD1, slugCandidatesD1, listD1, indexD1 } from './store-d1.js';
import { stampedBySource } from './image-stamp.js';
import { sampleData } from './sample.js';

const env = (k) => (import.meta.env && import.meta.env[k]) || (typeof process !== 'undefined' ? process.env[k] : undefined);

const PROJECT_ID = env('SANITY_PROJECT_ID') || '9rw3viyf';
const DATASET = env('SANITY_DATASET') || 'production';
const API_VERSION = '2025-02-19';

export const sanityEnabled = Boolean(PROJECT_ID);

export async function query(groq) {
  const url = new URL(`https://${PROJECT_ID}.apicdn.sanity.io/v${API_VERSION}/data/query/${DATASET}`);
  url.searchParams.set('query', groq);
  url.searchParams.set('perspective', 'published');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sanity query failed: ${res.status} ${await res.text()}`);
  return (await res.json()).result;
}

const PERSON = `{ name, "slug": slug.current, role, bio, "photo": photo.asset->url, specialties, x, facebook, email }`;

export const ARTICLE = `{
  _id, title, "slug": slug.current, kind, section, subtitle, excerpt,
  "publishedAt": coalesce(publishedAt, _createdAt), "updatedAt": _updatedAt,
  readingMinutes, breaking, featured, source, sourceUrl, context, summary, pullQuote,
  methodology, keyFindings, recommendations, pages, citation, researchTeam,
  "pdf": pdf.asset->url, "pdfSize": pdf.asset->size, "englishUrl": englishUrl,
  "image": coalesce(mainImage{ "url": asset->url, alt, caption, credit }, select(defined(feedImage) => { "url": feedImage, "alt": "", "credit": source })),
  "feedImg": select(kind == "news" && (mainImage.credit in ["صورة تعبيرية", "صورة توضيحية", "صورة أرشيفية"] || count(history[status == "image-guard"]) > 0) && defined(feedImage) && count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) == 0 => { "url": feedImage, "alt": "", "credit": source }),
  "authors": authors[]->${PERSON},
  tags,
  body[]{ ..., _type == "image" => { "url": asset->url }, _type == "evidence" => { "url": image.asset->url }, _type == "chart" => { "url": image.asset->url } }
}`;

// نسخة خفيفة للقوائم: بلا نصّ المادّة والحقول الطويلة. النصّ الكامل يُجلب في صفحة المادّة وحدها.
export const LIST = `{
  _id, title, "slug": slug.current, kind, section, subtitle, excerpt,
  "publishedAt": coalesce(publishedAt, _createdAt), "updatedAt": _updatedAt,
  readingMinutes, "bodyWords": length(string::split(pt::text(body), " ")), breaking, featured, source, sourceUrl, researchTeam,
  "image": coalesce(mainImage{ "url": asset->url, alt, caption, credit }, select(defined(feedImage) => { "url": feedImage, "alt": "", "credit": source })),
  "feedImg": select(kind == "news" && (mainImage.credit in ["صورة تعبيرية", "صورة توضيحية", "صورة أرشيفية"] || count(history[status == "image-guard"]) > 0) && defined(feedImage) && count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) == 0 => { "url": feedImage, "alt": "", "credit": source }),
  "authors": authors[]->${PERSON},
  tags
}`;

const EPISODE = `{
  _id, title, "slug": slug.current, mediaType, guest, duration, description,
  "publishedAt": coalesce(publishedAt, _createdAt), youtubeUrl, spotifyUrl, appleUrl,
  "audio": audio.asset->url, "cover": cover.asset->url, transcript,
  "program": program->{ title, "slug": slug.current }
}`;

export const ALL = `{
  "articles": (*[_type == "article" && defined(slug.current) && (workflow == "published" || !defined(workflow)) && kind == "news"] | order(publishedAt desc)[0...400] ${LIST}) + (*[_type == "article" && defined(slug.current) && (workflow == "published" || !defined(workflow)) && kind != "news"] | order(publishedAt desc)[0...300] ${LIST}),
  "writers": *[_type == "writer" && defined(slug.current) && showOnSite != false] | order(name asc) ${PERSON},
  "episodes": *[_type == "episode" && defined(slug.current)] | order(coalesce(publishedAt, _createdAt) desc) ${EPISODE},
  "programs": *[_type == "program" && defined(slug.current)] | order(order asc) { title, "slug": slug.current, description, schedule, "cover": cover.asset->url },
  "pages": *[_type == "page" && defined(slug.current)] { title, "slug": slug.current, body },
  "exDom": *[_id == "image-library"][0].excludedImageDomains,
  "noHot": *[_id == "image-library"][0].noHotlinkDomains,
  "watch": *[_id == "breaking-watch"][0].items[]{ title, source, at, slug, kind },
  "settings": *[_type == "siteSettings"][0] { breakingText, markets, matches, mostReadManual[]->{ title, "slug": slug.current, kind } }
}`;

// 23/12/2026 (الانتقال إلى غرفة التحرير المستقلّة): مصدر القراءة D1 حين يُفعَّل read_source=d1 وكانت آخر مزامنة
// حديثة (أقلّ من 20 دقيقة). أيّ خطأ أو قاعدة متأخّرة أو مادّة غير موجودة بعد في D1: الرجوع إلى Sanity تلقائياً.
let srcFlag = { t: 0, on: false };
async function readDb() {
  const db = globalThis.__axNewsroom;
  if (!db) return null;
  if (Date.now() - srcFlag.t > 30 * 1000) {
    srcFlag.t = Date.now();
    try {
      const r = await db.prepare(`SELECT key, value FROM sync_state WHERE key IN ('read_source','lastRun')`).all();
      const m = Object.fromEntries((r.results || []).map((x) => [x.key, x.value]));
      srcFlag.on = m.read_source === 'd1' && Date.now() - Date.parse(m.lastRun || 0) < 20 * 60 * 1000;
    } catch { srcFlag.on = false; }
  }
  return srcFlag.on ? db : null;
}
async function either(fromD1, fromSanity, { emptyFallback = false } = {}) {
  const db = await readDb();
  if (db) {
    try {
      const r = await fromD1(db);
      if (!(emptyFallback && (r === null || r === undefined))) return r;
    } catch (e) { console.log('d1-read', String(e?.message || e).slice(0, 120)); }
  }
  return fromSanity();
}
export const readSource = async () => ((await readDb()) ? 'd1' : 'sanity');

// ذاكرة مؤقّتة لدقيقة واحدة: ما يُنشر في Sanity يظهر على الموقع خلال دقيقة.
let cache;
let cachedAt = 0;
const TTL = 60 * 1000;

export function getData() {
  if (!cache || Date.now() - cachedAt > TTL) {
    cachedAt = Date.now();
    const prev = cache;
    const next = (sanityEnabled ? either((db) => allD1(db), () => query(ALL)) : Promise.resolve(sampleData())).then(normalize);
    cache = prev ? next.catch(() => prev) : next;
  }
  return cache;
}

// غلاف موحّد لموجز الصحافة الإسرائيلية اليومي، فتظهر الصورة نفسها في كلّ مكان دون تعديل كلّ موجز.
// غلاف الموجز: صورة الموجز نفسها (digest-cover في غرفة التحرير)، والملفّ الثابت احتياط فقط.
const DIGEST_COVER = { url: 'https://axiomplusmedia.com/brand/israeli-press-cover.jpg', alt: 'موجز الصحافة الإسرائيلية من AXIOM+', caption: '', credit: '' };
// 22/12/2026: موجز اليوم نُشر بوسم "إسرائيل" وحده فلم يظهر في الصفحة الرئيسية. الموجز يُعرف بعنوانه أو برابطه، لا بالوسم وحده.
// 23/12/2026 (الناشر: "لا أرى موجز الصحافة العالمية"): الموجز العالمي يُعرض في الرئيسية إلى جانب الإسرائيلي.
export const isWorldDigest = (a) => a?.kind === 'news' && (/^world-press-/.test(a.slug || '') || /^موجز الصحافة العالمية/.test(a.title || ''));
export const isDigest = (a) => a?.kind === 'news' && (/^israeli-press-/.test(a.slug || '') || /^موجز الصحافة الإسرائيلية/.test(a.title || ''));
// صورة المصدر تتقدّم دائماً على الصورة التعبيرية، فور النشر ومن دون انتظار حارس الصور.
const BAD_FEED = /(screen-?shot|capture|miniature|^AR-\d{8}-|-CS(-\d+)?\.|logo|default|placeholder|no-?image|share-?image|social-?share|banner|watermark|breaking|card|infographic|thumbnail-?default)/i;
// إن تعذّر تحميل صورة المصدر في المتصفّح (مواقع تمنع العرض من خارجها) تعود الصورة المرفوعة تلقائياً (fb).
// المواقع المستثناة في مكتبة الصور (excludedImageDomains): صورها عليها شعار أو تمنع العرض.
// 16/12: رُفع الحظر الشامل عن النهار والعربي الجديد (قرار الناشر)؛ تبقى صور الشعارات والبطاقات مرفوضة بـ BAD_FEED.
const BAD_HOST = /(^|\.)(sana\.sy|aa\.com\.tr|cgtn\.com|lbcgroup\.tv|lbci\.com)$/i;
// القائمة الثابتة + ما يضيفه مدقّق الموقع تلقائياً إلى excludedImageDomains في مكتبة الصور.
let exDom = [];
const hostOk = (u) => { try { const h = new URL(u).hostname.toLowerCase(); return !BAD_HOST.test(h) && !exDom.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; } };
// استثناء: صور الوكالات (AFP/رويترز/AP) في النهار نظيفة بلا شعار.
const AGENCY = /\/(AFP|REUTERS|AP|EPA|XINHUA)__/i;
const feedUrl = (u) => {
  try {
    const h = new URL(u).hostname.toLowerCase();
    if (/(^|\.)annahar\.com$/.test(h) && AGENCY.test(u)) return u;
    return hostOk(u) ? u : null;
  } catch { return null; }
};
// يُفحص اسم الملفّ وحده: مسار العربي الجديد فيه "sites/default/files" ولا يعني صورة افتراضية.
const fileName = (u) => { try { return decodeURIComponent(new URL(u).pathname.split('/').pop() || ''); } catch { return String(u); } };
const feedFirst = (a) => { const u = a.feedImg?.url && !BAD_FEED.test(fileName(a.feedImg.url)) && !/\/overlay\//i.test(a.feedImg.url) && !stampedBySource(a.sourceUrl, a.feedImg.url) ? feedUrl(a.feedImg.url) : null; return u ? { image: { ...a.feedImg, url: u, fb: a.image?.url } } : {}; };
// صور الخلاصات المصغّرة تُطلب بأصلها، وكلمة "ارشيف" المختصرة داخلياً تُعرض للقارئ "أرشيف".
const bigImage = (u) => String(u).replace(/^http:\/\//, 'https://').replace(/(naharnet\.com\/images\/\d+\/)w\d+(\.\w+)/i, '$1original$2').replace(/-\d{2,4}x\d{2,4}(\.(jpe?g|png|webp))(\?|$)/i, '$1$3');
const tidyImg = (im) => (im ? { ...im, ...(im.url && !im.url.includes('cdn.sanity.io') ? { url: bigImage(im.url) } : {}), ...(im.credit ? { credit: String(im.credit).replace(/^ارشيف/, 'أرشيف') } : {}) } : im);
const withFeed = (a) => ({ ...a, ...feedFirst(a) });
// 18/12/2026 (الناشر: "أخبار بصور عليها شعارات"): الصورة الخارجية المربوطة مباشرةً تمرّ بالفحص نفسه: لا موقع ممنوع،
// ولا موقع لا تظهر صوره بالربط، ولا ملفّ شعار، ولا مسار يطبع الشعار (overlay هسبريس، branded في BBC). ما يسقط: بطاقة الموقع.
export const LOGO_PATH = /\/(overlay|branded_[a-z]+)\//i;
const outsideOk = (u, src) => !!feedUrl(u) && !BAD_FEED.test(fileName(u)) && !LOGO_PATH.test(u) && !stampedBySource(src, u);
const safeImage = (im, src) => (!im?.url || im.url.includes('cdn.sanity.io') || im.url.includes('axiomplusmedia.com') || outsideOk(im.url, src) ? im : (im.fb ? { ...im, url: im.fb } : null));
// 24/12/2026 (الصفحة الرئيسية والوسوم وخريطة الموقع أعادت 404): محرّرون حفظوا الوسوم كائناً {people, places, topics}
// بدل قائمة، فانهار حساب الوسوم. الوسوم تُسطَّح دائماً إلى قائمة نصوص مهما كان شكلها المحفوظ.
export const tagList = (t) => (Array.isArray(t) ? t : t && typeof t === 'object' ? Object.values(t).flat() : typeof t === 'string' ? t.split(/[,،]/) : [])
  .map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);
// 24/12/2026 (الناشر: "موجزان بجوار بعض عن الصحف الإسرائيلية"): محرّر الصحافة وضع غلاف الموجز الإسرائيلي على الموجز العالمي.
// غلاف كلّ موجز يُحدَّد بنوعه دائماً، مهما كانت الصورة المحفوظة.
export const WORLD_COVER = { url: 'https://axiomplusmedia.com/brand/world-press-cover.jpg', alt: 'موجز الصحافة العالمية من AXIOM+', caption: '', credit: '' };
const ISRAELI_COVER_FILE = /646fbdd60fd09d5481a91bcac7ceb5492eeee733|israeli-press-cover/;
const WORLD_COVER_FILE = /5e94a857a5d67713afc73f5456480f717bd1d341|world-press-cover/;
export const digestCover = (a, img) => {
  const u = img?.url || '';
  if (isWorldDigest(a) && (!u.includes('cdn.sanity.io') || ISRAELI_COVER_FILE.test(u))) return WORLD_COVER;
  if (isDigest(a) && (!u.includes('cdn.sanity.io') || WORLD_COVER_FILE.test(u))) return DIGEST_COVER;
  return img;
};
export const fix = (a0) => { const a = withFeed(a0); return ({ ...a, image: digestCover(a, tidyImg(safeImage(a.image, a.sourceUrl))), authors: a.authors || [], tags: tagList(a.tags), body: a.body || [] }); };
const newest = (x, y) => Date.parse(y.publishedAt) - Date.parse(x.publishedAt);

function normalize(d) {
  // الممنوع (شعار على الصورة) + ما لا يظهر بالربط المباشر (noHotlinkDomains): لا يُربط من الموقع.
  exDom = [...(d.exDom || []), ...(d.noHot || [])].map((x) => String(x).toLowerCase());
  // الموقع يحمّل آخر 400 خبر وآخر 300 مادّة من الأنواع الأخرى فقط، لا الأرشيف كلّه.
  const articles = (d.articles || []).map(fix).sort(newest);
  return {
    articles,
    writers: d.writers || [],
    episodes: d.episodes || [],
    programs: d.programs || [],
    pages: d.pages || [],
    settings: d.settings || {},
    watch: d.watch || [],
    sections: SECTIONS,
    sample: !sanityEnabled,
  };
}

// ذاكرة مؤقّتة صغيرة للطلبات المحدّدة (مادّة واحدة، قائمة قسم أو وسم أو كاتب...).
const small = new Map();
function cached(key, ttl, fn) {
  const hit = small.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = fn().catch((e) => { small.delete(key); if (hit) return hit.p; throw e; });
  small.set(key, { t: Date.now(), p });
  if (small.size > 400) small.delete(small.keys().next().value);
  return p;
}
const q = (s) => JSON.stringify(String(s));

// مادّة واحدة كاملة بنصّها، لصفحة المادّة.
export function getArticle(kind, slugs) {
  if (!sanityEnabled) return getData().then((d) => d.articles.find((x) => x.kind === kind && slugs.includes(x.slug)) || null);
  const list = [...new Set(slugs.filter(Boolean))];
  return cached(`a:${kind}:${list.join('|')}`, TTL, () => either((db) => articleD1(db, kind, list),
    () => query(`*[_type == "article" && (kind == ${q(kind)}${kind === 'news' ? ' || !defined(kind)' : ''}) && (workflow == "published" || !defined(workflow)) && slug.current in [${list.map(q).join(',')}]][0] ${ARTICLE}`), { emptyFallback: true })
    .then((a) => (a ? fix({ ...a, kind: a.kind || 'news' }) : null)));
}

// 22/12/2026: مادّة منشورة بالرابط نفسه تحت نوع آخر (رابط /news/ لملفّ خاصّ مثلاً)، ليُعاد التوجيه إليها.
export function findBySlug(slugs) {
  if (!sanityEnabled) return Promise.resolve(null);
  const list = [...new Set(slugs.filter(Boolean))];
  return cached(`fs:${list.join('|')}`, TTL, () => either((db) => findBySlugD1(db, list),
    () => query(`*[_type == "article" && (workflow == "published" || !defined(workflow)) && slug.current in [${list.map(q).join(',')}]][0]{"slug": slug.current, kind}`), { emptyFallback: true }));
}
// مرشّحون لأقرب خبر: الأخبار المنشورة التي يحمل رابطها إحدى كلمات الرابط القديم.
export function slugCandidates(words) {
  if (!sanityEnabled || !words.length) return Promise.resolve([]);
  const cond = words.slice(0, 6).map((w) => `slug.current match ${q(w)}`).join(' || ');
  return cached(`sc:${words.join('|')}`, TTL, () => either((db) => slugCandidatesD1(db, words),
    () => query(`*[_type == "article" && (workflow == "published" || !defined(workflow)) && (${cond})] | order(publishedAt desc)[0...300]{"slug": slug.current, kind}`)).then((r) => r || []));
}

// قائمة موادّ بحسب شرط (قسم، نوع، وسم، كاتب)، من الأرشيف كلّه لا من الأحدث فقط.
export function getList({ kind, section, tag, tags, notSections, writer, limit = 200 } = {}) {
  if (!sanityEnabled) {
    return getData().then((d) => d.articles.filter((a) =>
      (!kind || a.kind === kind) && (!section || a.section === section) && (!tag || (a.tags || []).includes(tag)) && (!tags || (a.tags || []).some((t) => tags.includes(t))) && (!notSections || !notSections.includes(a.section)) &&
      (!writer || (a.authors || []).some((w) => w.slug === writer))).slice(0, limit));
  }
  const cond = ['_type == "article"', 'defined(slug.current)', '(workflow == "published" || !defined(workflow))'];
  if (kind) cond.push(`kind == ${q(kind)}`);
  if (section) cond.push(`section == ${q(section)}`);
  if (tag) cond.push(`${q(tag)} in tags`);
  if (tags) cond.push(`count(tags[@ in [${tags.map(q).join(',')}]]) > 0`);
  if (notSections) cond.push(`!(section in [${notSections.map(q).join(',')}])`);
  if (writer) cond.push(`${q(writer)} in authors[]->slug.current`);
  return cached(`l:${kind}:${section}:${tag}:${(tags || []).join('|')}:${(notSections || []).join('|')}:${writer}:${limit}`, TTL, () => either((db) => listD1(db, { kind, section, tag, tags, notSections, writer, limit }),
    () => query(`*[${cond.join(' && ')}] | order(publishedAt desc)[0...${limit}] ${LIST}`)).then((r) => (r || []).map(fix)));
}

// فهرس خفيف لكلّ الأرشيف (للبحث وخريطة الموقع): عنوان ورابط وتاريخ ووسوم فقط، يُحدَّث كلّ عشر دقائق.
export function getIndex() {
  if (!sanityEnabled) return getData().then((d) => d.articles);
  return cached('index', 10 * 60 * 1000, () => either((db) => indexD1(db), () =>
    query(`*[_type == "article" && defined(slug.current) && (workflow == "published" || !defined(workflow))] | order(publishedAt desc)[0...5000]{ title, "slug": slug.current, kind, section, excerpt, subtitle, "publishedAt": coalesce(publishedAt, _createdAt), "updatedAt": _updatedAt, tags, "authors": authors[]->{ name, "slug": slug.current } }`)
      ).then((r) => (r || []).map((a) => ({ ...a, tags: tagList(a.tags), authors: a.authors || [] }))));
}

// أدوات مساعدة
export const byKind = (list, kind) => list.filter((a) => a.kind === kind);
export const bySection = (list, slug) => list.filter((a) => a.section === slug);
export const byWriter = (list, slug) => list.filter((a) => (a.authors || []).some((w) => w.slug === slug));

// "الأكثر قراءة": يُختار من لوحة التحرير يدوياً إلى أن يُربط عدّاد الزيارات، وإلا فالأحدث.
export function mostRead(data, n = 5) {
  const manual = (data.settings.mostReadManual || []).filter(Boolean);
  if (manual.length) return manual.slice(0, n);
  // تشكيلة منوّعة: أخبار ومقالات رأي وتحليلات بالتناوب، الأحدث أولاً في كلّ نوع.
  const pool = { news: [], opinion: [], analysis: [] };
  for (const a of data.articles) {
    if (a.kind === 'opinion') pool.opinion.push(a);
    else if (a.kind === 'analysis') pool.analysis.push(a);
    else if (a.kind !== 'study') pool.news.push(a);
  }
  const order = ['news', 'opinion', 'news', 'analysis'];
  const out = [];
  for (let i = 0; out.length < n && i < n * 4; i++) {
    const k = order[i % order.length];
    const x = pool[k].shift() || pool.news.shift() || pool.opinion.shift() || pool.analysis.shift();
    if (x) out.push(x);
  }
  return out;
}

export function related(data, article, n = 3) {
  const tags = new Set(article.tags || []);
  return data.articles
    .filter((a) => a.slug !== article.slug)
    .map((a) => ({ a, score: (a.kind === article.kind ? 2 : 0) + (a.section && a.section === article.section ? 2 : 0) + (a.tags || []).filter((t) => tags.has(t)).length * 3 }))
    .sort((x, y) => y.score - x.score)
    .slice(0, n)
    .map((x) => x.a);
}

// الوسوم: عدد الموادّ لكلّ وسم، مرتّبة من الأكثر تداولاً.
export function tagCounts(list) {
  const m = new Map();
  for (const a of list) for (const t of a.tags || []) m.set(t, (m.get(t) || 0) + 1);
  return [...m.entries()].sort((x, y) => y[1] - x[1]).map(([tag, count]) => ({ tag, count }));
}
export const tagUrl = (t) => `/tag/${encodeURIComponent(t)}/`;
// يقدّم المادّة المصوّرة إلى رأس القائمة من دون تغيير ترتيب الباقي.
export function imageFirst(list) {
  const i = list.findIndex((a) => a.image?.url);
  return i > 0 ? [list[i], ...list.slice(0, i), ...list.slice(i + 1)] : list;
}
