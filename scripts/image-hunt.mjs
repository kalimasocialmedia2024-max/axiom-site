// صيّاد الصور (كلّ 15 دقيقة): الخبر المنشور في آخر 24 ساعة بلا صورة تنتمي إليه
// (بلا صورة، أو صورة مصدره من نطاق مستبعد) يأخذ صورة الحدث نفسه من منفذ آخر نقله، من الأخبار الواردة في آخر 36 ساعة.
// لا يمسّ ما عدّله فريق التحرير. DRY_RUN=1 يطبع فقط.
import { query, mutate, key } from './lib.mjs';
import { bestMatch, photoOk, creditFor } from './image-hunt-rules.mjs';

const DRY = process.env.DRY_RUN === '1';
const onNoHot = (u) => { try { const h = new URL(u).hostname.toLowerCase(); return noHot.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; } };
const { SANITY_PROJECT_ID: P, SANITY_DATASET: D, SANITY_WRITE_TOKEN: TOK } = process.env;
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains,noHotlinkDomains}`)) || {};
const bad = (lib.excludedImageDomains || []).map((d) => String(d).toLowerCase());
const noHot = (lib.noHotlinkDomains || []).map((d) => String(d).toLowerCase());
const since = new Date(Date.now() - 24 * 3600e3).toISOString(), since36 = new Date(Date.now() - 36 * 3600e3).toISOString();

const targets = (await query(`*[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && coalesce(publishedAt,_createdAt) > $since && !defined(mainImage.asset) && !(slug.current match "israeli-press-*") && !(slug.current match "world-press-*")
  && count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) == 0]{_id, title, feedImage, sourceUrl}`, { since })) || [];
// 22/12/2026 (الناشر: "أخبار دون صور"): صورة المصدر من موقع لا تظهر صوره بالربط (UPI) ولم تُرفع نسختها: الموقع يعرض الخبر بلا صورة.
const need = targets.filter((a) => !photoOk(a.feedImage, bad, a.sourceUrl) || onNoHot(a.feedImage));
if (!need.length) { console.log('صيّاد الصور: لا خبر بلا صورة.'); process.exit(0); }
const pool = (await query(`*[_type=="article" && _createdAt > $since36 && defined(feedImage)]{_id, title, source, sourceUrl, feedImage}`, { since36 })) || [];

let done = 0;
for (const a of need) {
  const m = bestMatch(a.title, pool.filter((c) => c._id !== a._id), bad);
  if (!m) { console.log('  بلا صورة مطابقة:', a.title); continue; }
  console.log(`  ${a.title}\n    <- ${m.source}: ${m.title}`);
  if (DRY) continue;
  try {
    const img = await fetch(m.feedImage, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const type = img.headers.get('content-type') || '';
    if (!img.ok || !type.startsWith('image/')) throw new Error(`تنزيل ${img.status} ${type}`);
    const buf = Buffer.from(await img.arrayBuffer());
    if (buf.length < 15000) throw new Error('صورة صغيرة جداً');
    const up = await fetch(`https://${P}.api.sanity.io/v2023-10-01/assets/images/${D}?filename=hunt-${a._id}.jpg`, { method: 'POST', headers: { Authorization: `Bearer ${TOK}`, 'Content-Type': type }, body: buf });
    const doc = (await up.json()).document;
    if (!doc?._id) throw new Error('رفع الصورة فشل');
    if ((doc.metadata?.dimensions?.width || 0) < 500) throw new Error(`عرض ${doc.metadata?.dimensions?.width}`);
    await mutate([
      { patch: { id: a._id, set: { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: doc._id }, credit: creditFor(m.source, m.feedImage) } } } },
      { patch: { id: a._id, setIfMissing: { history: [] } } },
      { patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key() + key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: new Date().toISOString(), note: `صورة الحدث نفسه من ${creditFor(m.source, m.feedImage)}: ${m.title.slice(0, 80)}` }] } } },
    ]);
    done++;
  } catch (e) { console.error(`  ${a._id}: ${e.message}`); }
}
console.log(`صيّاد الصور: ${need.length} خبر بلا صورة، وُضعت صورة الحدث لـ${done}.`);
