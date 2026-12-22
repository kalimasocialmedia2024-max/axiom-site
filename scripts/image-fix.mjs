// إصلاح الصورة داخل غرفة التحرير قبل النشر (الناشر، 17/12/2026: "الخطأ يُعالج داخل غرفة التحرير بآلية لا تؤخّر النشر").
// تستعمله البوّابة للخبر الذي بلا صورة تنتمي إليه، قبل أن تقرّر: نشر أو حجز.
// الترتيب وفق قواعد الصورة: (1) صورة الفريق للاسم من "مكتبة الصور"، (2) صورة الحدث نفسه من منفذ آخر نقله (الصيّاد).
// لا شيء آخر: لا صورة عامّة، ولا معلم، ولا شعار مسطّح. إن لم يُوجد شيء يُحجز الخبر لمدير التحرير كما كان.
import { bestMatch, photoOk, creditFor } from './image-hunt-rules.mjs';
import { libraryMatcher } from './library-match.mjs';

const LIB_Q = `*[_type=="archivePhoto" && !(_id in path("drafts.**"))]{_id, name, aliases, category, "credits": images[defined(credit)]{"r": asset._ref, "c": credit}, "team": array::compact([select(image.asset->metadata.dimensions.width >= 500 => image.asset._ref)] + images[!defined(logoOf) && (!defined(credit) || credit match "ارشيف*" || credit match "أرشيف*") && asset->metadata.dimensions.width >= 500].asset._ref)}`;

// rejected: صور رفضها الناشر أو مدير التحرير (مرجع الأصل أو رابط الصورة) في *[_id=="live-image-fix"][0].rejected: لا تُستعمل أبداً.
// dry: يعيد الصورة المقترحة (dryUrl) دون رفع شيء، للمراجعة.
// noHotlink: منافذ مفتوحة لا تظهر صورها بالربط المباشر؛ صورة مصدر الخبر منها تُرفع نسخةً (وهي أولى من أيّ بديل).
const onHost = (u, list) => { try { const h = new URL(u).hostname.toLowerCase(); return list.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; } };
export async function imageFixer({ query, env, badHosts, noHotlink = [], rejected = [], dry = false }) {
  const since36 = new Date(Date.now() - 36 * 3600e3).toISOString();
  const since72 = new Date(Date.now() - 72 * 3600e3).toISOString();
  const [library, pool, used] = await Promise.all([
    query(LIB_Q),
    query(`*[_type=="article" && _createdAt > $since36 && defined(feedImage)]{_id, title, source, sourceUrl, feedImage}`, { since36 }),
    query(`*[_type=="article" && !(_id in path("drafts.**")) && coalesce(publishedAt,_createdAt) > $since72 && defined(mainImage.asset)].mainImage.asset._ref`, { since72 }),
  ]);
  // صورة الفريق للشخص فقط (قاعدة الناشر): صور الأماكن والمؤسّسات والمواضيع لا تعبّر عن الحدث، وصورة الحدث نفسه أولى منها.
  const findLib = libraryMatcher((library || []).filter((e) => e.category === 'person'));
  const usedSet = new Set(used || []);
  const no = new Set(rejected || []);

  async function upload(url, id) {
    const img = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const type = img.headers.get('content-type') || '';
    if (!img.ok || !type.startsWith('image/')) throw new Error(`تنزيل ${img.status}`);
    const buf = Buffer.from(await img.arrayBuffer());
    if (buf.length < 15000) throw new Error('صورة صغيرة جداً');
    const up = await fetch(`https://${env.P}.api.sanity.io/v2023-10-01/assets/images/${env.D}?filename=gate-${id}.jpg`, { method: 'POST', headers: { Authorization: `Bearer ${env.TOK}`, 'Content-Type': type }, body: buf });
    const doc = (await up.json()).document;
    const w = doc?.metadata?.dimensions?.width || 0;
    if (!doc?._id || w < 500) throw new Error(`رفع أو عرض غير كافٍ (${w})`);
    return { ref: doc._id, w };
  }

  // نسخة مرفوعة من صورة مصدر الخبر نفسه (أيّ منفذ مفتوح)، كي تعمل صورته على الموقع وعند المشاركة على منصّات التواصل
  // (18/12/2026: الرابط الخارجي يفشل حين يمنع منفذه الجلب). يعيد {mainImage, ref, w, credit, note} أو null، ولا يؤخّر النشر.
  async function copy(a) {
    if (a.ref || !a.feedImage || no.has(a.feedImage) || !photoOk(a.feedImage, badHosts, a.sourceUrl)) return null;
    const credit = creditFor(a.source, a.feedImage);
    if (dry) return { dryUrl: a.feedImage, credit, note: `نسخة من صورة المصدر (${credit})` };
    try {
      const { ref, w } = await upload(a.feedImage, a._id);
      return { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: ref }, credit }, ref, w, credit, note: `نسخة من صورة المصدر (${credit})` };
    } catch (err) { console.error(`  نسخة ${a._id}: ${err.message}`); return null; }
  }

  // يعيد {mainImage, ref, w, credit, note} أو null.
  const fixFn = async function fix(a) {
    // (0) صورة مصدر الخبر نفسه من منفذ مفتوح لا تُعرض بالربط: تُرفع نسخة منها.
    if (!a.ref && a.feedImage && !no.has(a.feedImage) && photoOk(a.feedImage, badHosts, a.sourceUrl) && onHost(a.feedImage, noHotlink)) {
      const credit = creditFor(a.source, a.feedImage);
      if (dry) return { dryUrl: a.feedImage, credit, note: `نسخة من صورة المصدر (${credit})` };
      try {
        const { ref, w } = await upload(a.feedImage, a._id);
        return { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: ref }, credit }, ref, w, credit, note: `نسخة من صورة المصدر (${credit})` };
      } catch (err) { console.error(`  صورة المصدر ${a._id}: ${err.message}`); }
    }
    // (1) صورة الفريق للاسم: تُفضَّل صورة لم تُستعمل في 72 ساعة.
    const e = findLib(a.title, a.section);
    const team = (e?.team || []).filter((x) => !no.has(x));
    if (team.length) {
      const r = team.find((x) => !usedSet.has(x)) || team[0];
      const credit = (e.credits || []).find((x) => x.r === r)?.c || `ارشيف - ${e.name}`;
      usedSet.add(r);
      return { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: r }, credit }, ref: r, w: 500, credit, note: `صورة الفريق: ${e.name}` };
    }
    // (2) صورة الحدث نفسه من منفذ آخر نقله؛ إن رفض المنفذ التنزيل يُجرَّب التالي (حتّى ثلاثة).
    const tried = new Set();
    for (let i = 0; i < 3; i++) {
      const m = bestMatch(a.title, (pool || []).filter((c) => c._id !== a._id && !no.has(c.feedImage) && !tried.has(c.feedImage)), badHosts);
      if (!m || !photoOk(m.feedImage, badHosts, m.sourceUrl)) break;
      tried.add(m.feedImage);
      const credit = creditFor(m.source, m.feedImage);
      if (dry) return { dryUrl: m.feedImage, credit, note: `صورة الحدث نفسه من ${credit}` };
      try {
        const { ref, w } = await upload(m.feedImage, a._id);
        return { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: ref }, credit }, ref, w, credit, note: `صورة الحدث نفسه من ${credit}` };
      } catch (err) { console.error(`  صورة ${a._id} (${credit}): ${err.message}`); }
    }
    return null;
  };
  fixFn.copy = copy;
  return fixFn;
}
