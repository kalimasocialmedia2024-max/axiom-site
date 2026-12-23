// المرحلة 2 من الاستقلال (23/12/2026): قراءة الموقع من قاعدة D1 المستقلّة بالشكل نفسه الذي تعيده Sanity.
// ملاحظة GROQ: kind != "news" صحيحة حين يكون kind فارغاً، فالموادّ بلا نوع تدخل القسم الثاني من ALL.
// كلّ دالّة هنا تقابل دالّة في sanity.js وتعيد البنية نفسها حرفاً بحرف (الإسقاطات LIST وARTICLE وALL مترجمة إلى JS).
// لا تُستعمل إلّا حين يُفعَّل مصدر القراءة "d1"، وأيّ خطأ يعيد الموقع إلى Sanity تلقائياً.

const P = '9rw3viyf', D = 'production';
export function assetUrl(ref) {
  const s = String(ref || '');
  let m = /^image-([a-f0-9]+)-(\d+x\d+)-(\w+)$/.exec(s);
  if (m) return `https://cdn.sanity.io/images/${P}/${D}/${m[1]}-${m[2]}.${m[3]}`;
  // صور غرفة التحرير المستقلّة: محفوظة في R2 وتُخدم من الموقع نفسه
  m = /^r2img-([a-f0-9]+)-(\d+x\d+)-(\w+)$/.exec(s);
  if (m) return `https://axiomplusmedia.com/img/${m[1]}-${m[2]}.${m[3]}`;
  m = /^file-([a-f0-9]+)-(\w+)$/.exec(s);
  if (m) return `https://cdn.sanity.io/files/${P}/${D}/${m[1]}.${m[2]}`;
  return null;
}
const refOf = (o) => o?.asset?._ref || null;
const def = (v) => v !== undefined && v !== null;
const nn = (v) => (v === undefined ? null : v);
// 24/12/2026: الوسوم تُسطَّح دائماً إلى قائمة نصوص (كائن {people, places, topics} أسقط الصفحة الرئيسية)
export const tagsOf = (t) => (Array.isArray(t) ? t : t && typeof t === 'object' ? Object.values(t).flat() : typeof t === 'string' ? t.split(/[,،]/) : [])
  .map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);

// pt::text: نصّ الكتل مفصولاً بسطرين
export function ptText(body) {
  if (!Array.isArray(body)) return null;
  return body.filter((b) => b?._type === 'block').map((b) => (b.children || []).map((c) => c?.text || '').join('')).join('\n\n');
}
const words = (body) => { const t = ptText(body); return t === null ? null : t.split(' ').length; };

export function person(w) {
  if (!w) return null;
  return { name: nn(w.name), slug: nn(w.slug?.current), role: nn(w.role), bio: nn(w.bio), photo: assetUrl(refOf(w.photo)), specialties: nn(w.specialties), x: nn(w.x), facebook: nn(w.facebook), email: nn(w.email) };
}
function image(a) {
  if (def(a.mainImage)) return { url: assetUrl(refOf(a.mainImage)), alt: nn(a.mainImage.alt), caption: nn(a.mainImage.caption), credit: nn(a.mainImage.credit) };
  if (def(a.feedImage)) return { url: a.feedImage, alt: '', credit: nn(a.source) };
  return null;
}
const HUMAN = (h) => def(h?.by) && h.by !== 'هيئة التحرير' && !/^المصادر الآلية/.test(h.by);
function feedImg(a) {
  const hist = a.history || [];
  const cond = a.kind === 'news'
    && (['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'].includes(a.mainImage?.credit) || hist.some((h) => h?.status === 'image-guard'))
    && def(a.feedImage) && !hist.some(HUMAN);
  return cond ? { url: a.feedImage, alt: '', credit: nn(a.source) } : null;
}
const authorsOf = (a, W) => (Array.isArray(a.authors) ? a.authors.map((r) => person(W.get(r?._ref))) : null);

export function listItem(a, W) {
  return {
    _id: a._id, title: nn(a.title), slug: nn(a.slug?.current), kind: nn(a.kind), section: nn(a.section), subtitle: nn(a.subtitle), excerpt: nn(a.excerpt),
    publishedAt: nn(a.publishedAt ?? a._createdAt), updatedAt: nn(a._updatedAt),
    readingMinutes: nn(a.readingMinutes), bodyWords: words(a.body), breaking: nn(a.breaking), featured: nn(a.featured), source: nn(a.source), sourceUrl: nn(a.sourceUrl), researchTeam: nn(a.researchTeam),
    image: image(a), feedImg: feedImg(a), authors: authorsOf(a, W), tags: tagsOf(a.tags),
  };
}
export function fullArticle(a, W, A) {
  const body = Array.isArray(a.body) ? a.body.map((b) => {
    if (b?._type === 'image') return { ...b, url: assetUrl(refOf(b)) };
    if (b?._type === 'evidence' || b?._type === 'chart') return { ...b, url: assetUrl(refOf(b.image)) };
    return b;
  }) : null;
  const pdfRef = refOf(a.pdf);
  return {
    _id: a._id, title: nn(a.title), slug: nn(a.slug?.current), kind: nn(a.kind), section: nn(a.section), subtitle: nn(a.subtitle), excerpt: nn(a.excerpt),
    publishedAt: nn(a.publishedAt ?? a._createdAt), updatedAt: nn(a._updatedAt),
    readingMinutes: nn(a.readingMinutes), breaking: nn(a.breaking), featured: nn(a.featured), source: nn(a.source), sourceUrl: nn(a.sourceUrl),
    context: nn(a.context), summary: nn(a.summary), pullQuote: nn(a.pullQuote), methodology: nn(a.methodology), keyFindings: nn(a.keyFindings),
    recommendations: nn(a.recommendations), pages: nn(a.pages), citation: nn(a.citation), researchTeam: nn(a.researchTeam),
    pdf: assetUrl(pdfRef), pdfSize: pdfRef ? nn(A.get(pdfRef)?.size) : null, englishUrl: nn(a.englishUrl),
    image: image(a), feedImg: feedImg(a), authors: authorsOf(a, W), tags: tagsOf(a.tags), body,
  };
}

const PUBLISHED = `type='article' AND is_draft=0 AND slug IS NOT NULL AND (workflow='published' OR workflow IS NULL)`;
const parse = (rows) => (rows?.results || []).map((r) => JSON.parse(r.data));

async function writers(db) {
  const all = parse(await db.prepare(`SELECT data FROM docs WHERE type='writer' AND is_draft=0`).all());
  return new Map(all.map((w) => [w._id, w]));
}

export async function allD1(db) {
  const [news, views, small, W] = await Promise.all([
    db.prepare(`SELECT data FROM docs WHERE ${PUBLISHED} AND kind='news' ORDER BY julianday(published_at) DESC LIMIT 400`).all(),
    db.prepare(`SELECT data FROM docs WHERE type='article' AND is_draft=0 AND slug IS NOT NULL AND (kind IS NULL OR kind!='news') ORDER BY julianday(published_at) DESC LIMIT 300`).all(),
    db.prepare(`SELECT data FROM docs WHERE is_draft=0 AND (type IN ('episode','program','page','siteSettings') OR id IN ('image-library','breaking-watch'))`).all(),
    writers(db),
  ]);
  const S = parse(small);
  const byType = (t) => S.filter((d) => d._type === t);
  const byId = new Map(S.map((d) => [d._id, d]));
  const programs = byType('program');
  const progById = new Map(programs.map((p) => [p._id, p]));
  const lib = byId.get('image-library'), watch = byId.get('breaking-watch'), settings = byType('siteSettings')[0];
  const ms = (x) => (x ? new Date(x).getTime() : 0);
  // mostReadManual يشير إلى موادّ قد لا تكون بين الأحدث: تُجلب بمعرّفاتها
  const mr = (settings?.mostReadManual || []).map((r) => r?._ref).filter(Boolean);
  const mrDocs = mr.length ? new Map(parse(await db.prepare(`SELECT data FROM docs WHERE id IN (${mr.map(() => '?').join(',')})`).bind(...mr).all()).map((d) => [d._id, d])) : new Map();
  return {
    articles: [...parse(news), ...parse(views)].map((a) => listItem(a, W)),
    writers: [...W.values()].filter((w) => def(w.slug?.current) && w.showOnSite !== false).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))).map(person),
    episodes: byType('episode').filter((e) => def(e.slug?.current)).sort((a, b) => ms(b.publishedAt ?? b._createdAt) - ms(a.publishedAt ?? a._createdAt)).map((e) => ({
      _id: e._id, title: nn(e.title), slug: nn(e.slug?.current), mediaType: nn(e.mediaType), guest: nn(e.guest), duration: nn(e.duration), description: nn(e.description),
      publishedAt: nn(e.publishedAt ?? e._createdAt), youtubeUrl: nn(e.youtubeUrl), spotifyUrl: nn(e.spotifyUrl), appleUrl: nn(e.appleUrl),
      audio: assetUrl(refOf(e.audio)), cover: assetUrl(refOf(e.cover)), transcript: nn(e.transcript),
      program: e.program?._ref && progById.get(e.program._ref) ? { title: nn(progById.get(e.program._ref).title), slug: nn(progById.get(e.program._ref).slug?.current) } : null,
    })),
    programs: programs.filter((p) => def(p.slug?.current)).sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity)).map((p) => ({ title: nn(p.title), slug: nn(p.slug?.current), description: nn(p.description), schedule: nn(p.schedule), cover: assetUrl(refOf(p.cover)) })),
    pages: byType('page').filter((p) => def(p.slug?.current)).map((p) => ({ title: nn(p.title), slug: nn(p.slug?.current), body: nn(p.body) })),
    exDom: nn(lib?.excludedImageDomains), noHot: nn(lib?.noHotlinkDomains),
    watch: watch?.items ? watch.items.map((i) => ({ title: nn(i.title), source: nn(i.source), at: nn(i.at), slug: nn(i.slug), kind: nn(i.kind) })) : null,
    settings: settings ? { breakingText: nn(settings.breakingText), markets: nn(settings.markets), matches: nn(settings.matches), mostReadManual: settings.mostReadManual ? settings.mostReadManual.map((r) => { const d = mrDocs.get(r?._ref); return d ? { title: nn(d.title), slug: nn(d.slug?.current), kind: nn(d.kind) } : null; }) : null } : null,
  };
}

export async function articleD1(db, kind, slugs) {
  const list = [...new Set(slugs.filter(Boolean))];
  if (!list.length) return null;
  const kindCond = kind === 'news' ? `(kind='news' OR kind IS NULL)` : `kind=?`;
  const args = kind === 'news' ? list : [kind, ...list];
  const row = await db.prepare(`SELECT data FROM docs WHERE type='article' AND is_draft=0 AND (workflow='published' OR workflow IS NULL) AND ${kindCond} AND slug IN (${list.map(() => '?').join(',')}) ORDER BY julianday(published_at) DESC LIMIT 1`).bind(...args).first(); // رابطان متطابقان: الأحدث
  if (!row) return null;
  const a = JSON.parse(row.data);
  const W = await writers(db);
  const pdfRef = refOf(a.pdf);
  const A = new Map();
  if (pdfRef) { const r = await db.prepare(`SELECT data FROM docs WHERE id=?`).bind(pdfRef).first(); if (r) A.set(pdfRef, JSON.parse(r.data)); }
  return fullArticle(a, W, A);
}

export async function findBySlugD1(db, slugs) {
  const list = [...new Set(slugs.filter(Boolean))];
  if (!list.length) return null;
  const r = await db.prepare(`SELECT slug, kind FROM docs WHERE type='article' AND is_draft=0 AND (workflow='published' OR workflow IS NULL) AND slug IN (${list.map(() => '?').join(',')}) LIMIT 1`).bind(...list).first();
  return r ? { slug: r.slug, kind: r.kind } : null;
}

export async function slugCandidatesD1(db, ws) {
  const w = ws.slice(0, 6);
  if (!w.length) return [];
  const r = await db.prepare(`SELECT slug, kind FROM docs WHERE ${PUBLISHED} AND (${w.map(() => 'slug LIKE ?').join(' OR ')}) ORDER BY julianday(published_at) DESC LIMIT 300`).bind(...w.map((x) => `%${x}%`)).all();
  return (r.results || []).map((x) => ({ slug: x.slug, kind: x.kind }));
}

export async function listD1(db, { kind, section, tag, tags, notSections, writer, limit = 200 } = {}) {
  const where = [PUBLISHED], args = [];
  if (kind) { where.push('kind=?'); args.push(kind); }
  if (section) { where.push('section=?'); args.push(section); }
  if (tag) { where.push(`EXISTS (SELECT 1 FROM json_each(docs.data,'$.tags') WHERE value=?)`); args.push(tag); }
  if (tags?.length) { where.push(`EXISTS (SELECT 1 FROM json_each(docs.data,'$.tags') WHERE value IN (${tags.map(() => '?').join(',')}))`); args.push(...tags); }
  if (notSections?.length) { where.push(`(section IS NULL OR section NOT IN (${notSections.map(() => '?').join(',')}))`); args.push(...notSections); }
  if (writer) {
    const w = await db.prepare(`SELECT id FROM docs WHERE type='writer' AND is_draft=0 AND slug=?`).bind(writer).first();
    if (!w) return [];
    where.push(`EXISTS (SELECT 1 FROM json_each(docs.data,'$.authors') WHERE json_extract(value,'$._ref')=?)`); args.push(w.id);
  }
  const [rows, W] = await Promise.all([
    db.prepare(`SELECT data FROM docs WHERE ${where.join(' AND ')} ORDER BY julianday(published_at) DESC LIMIT ?`).bind(...args, limit).all(),
    writers(db),
  ]);
  return parse(rows).map((a) => listItem(a, W));
}

export async function indexD1(db) {
  const [rows, W] = await Promise.all([
    db.prepare(`SELECT id, slug, kind, section, published_at, created_at, updated_at,
      json_extract(data,'$.title') title, json_extract(data,'$.excerpt') excerpt, json_extract(data,'$.subtitle') subtitle,
      json_extract(data,'$.tags') tags, json_extract(data,'$.authors') authors
      FROM docs WHERE ${PUBLISHED} ORDER BY julianday(published_at) DESC LIMIT 5000`).all(),
    writers(db),
  ]);
  return (rows.results || []).map((r) => ({
    title: r.title, slug: r.slug, kind: r.kind, section: r.section, excerpt: r.excerpt, subtitle: r.subtitle,
    publishedAt: r.published_at || r.created_at, updatedAt: r.updated_at,
    tags: tagsOf(r.tags ? JSON.parse(r.tags) : []),
    authors: r.authors ? JSON.parse(r.authors).map((x) => { const w = W.get(x?._ref); return w ? { name: nn(w.name), slug: nn(w.slug?.current) } : null; }) : [],
  }));
}
