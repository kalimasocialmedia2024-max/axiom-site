// المرحلة 2: مطابقة ما تعيده قاعدة D1 المستقلّة مع ما تعيده Sanity، قبل تحويل قراءة الموقع إليها.
// يقارن المجموعة الرئيسية (ALL) وعيّنة من الموادّ الكاملة، ويتجاهل ما عُدّل بعد آخر مزامنة.
import { query, ALL, ARTICLE } from '../../lib/sanity.js';
import { allD1, articleD1 } from '../../lib/store-d1.js';

// مقارنة لا تتأثّر بترتيب المفاتيح (Sanity تعيدها مرتّبة أبجدياً)
const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k] === undefined ? null : x[k])])) : (x === undefined ? null : x));
const norm = (v) => JSON.stringify(canon(v));
function diff(a, b, path = '', out = []) {
  if (out.length > 30) return out;
  if (norm(a) === norm(b)) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k] ?? null, b[k] ?? null, path + '.' + k, out);
    return out;
  }
  out.push({ path, sanity: norm(a).slice(0, 160), d1: norm(b).slice(0, 160) });
  return out;
}

export async function GET({ locals }) {
  const db = locals?.runtime?.env?.NEWSROOM;
  if (!db) return new Response('{"error":"no-binding"}', { status: 503 });
  const lastRun = (await db.prepare(`SELECT value FROM sync_state WHERE key='lastRun'`).first())?.value || '';
  const fresh = (x) => !x?.updatedAt || x.updatedAt <= lastRun;
  const [S, L] = await Promise.all([query(ALL), allD1(db)]);
  const report = { lastRun, sections: {} };
  const sids = new Map(S.articles.filter(fresh).map((a) => [a._id, a]));
  const lids = new Map(L.articles.map((a) => [a._id, a]));
  const missing = [...sids.keys()].filter((id) => !lids.has(id));
  const fieldDiffs = [];
  for (const [id, a] of sids) if (lids.has(id)) { const d = diff(a, lids.get(id), id); if (d.length) fieldDiffs.push(...d.slice(0, 3)); if (fieldDiffs.length > 40) break; }
  report.sections.articles = { sanity: S.articles.length, d1: L.articles.length, missingInD1: missing.length, missingSample: missing.slice(0, 5), fieldDiffs: fieldDiffs.slice(0, 40) };
  const bySlug = (arr) => (arr || []).slice().sort((a, b) => String(a?.slug).localeCompare(String(b?.slug)));
  for (const k of ['writers', 'episodes', 'programs', 'pages', 'exDom', 'noHot', 'watch', 'settings']) {
    const d = k === 'pages' ? diff(bySlug(S[k]), bySlug(L[k]), k) : diff(S[k], L[k], k);
    report.sections[k] = { ok: d.length === 0, diffs: d.slice(0, 6) };
  }
  // عيّنة موادّ كاملة
  const sample = S.articles.filter(fresh).slice(0, 6);
  report.sections.fullArticles = [];
  for (const a of sample) {
    const k = a.kind || 'news';
    const [sa, la] = await Promise.all([
      query(`*[_type == "article" && _id == ${JSON.stringify(a._id)}][0] ${ARTICLE}`),
      articleD1(db, k, [a.slug]),
    ]);
    report.sections.fullArticles.push({ id: a._id, diffs: diff(sa, la, 'a').slice(0, 5) });
  }
  return new Response(JSON.stringify(report, null, 1), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
