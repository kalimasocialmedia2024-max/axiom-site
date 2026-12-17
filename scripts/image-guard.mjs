// حارس الصور: قواعد ثابتة تُطبَّق برمجياً قبل النشر على المنصّات (لا تحتاج إلى رؤية الصورة).
// 1) صورة المصدر أوّلاً: إن كان للخبر صورة من مصدره (feedImage) ووضع المحرّر مكانها صورة بديلة
//    (تعبيرية أو توضيحية أو أرشيفية عامّة)، تُزال البديلة فيعود الموقع والمنصّات إلى صورة المصدر.
// 2) لا تكرار: الصورة البديلة نفسها لا تظهر على أكثر من خبر واحد في 72 ساعة. التكرار الذي لا بديل له
//    يُسجَّل في التقرير ليعالجه المحرّر.
// 3) مكتبة الفريق: الخبر الذي بلا صورة مصدر ويذكر عنوانه اسماً في "مكتبة الصور" (archivePhoto) يأخذ صورة الاسم
//    من المكتبة بدل الصورة البديلة. ويُحدَّث في المكتبة عدد الأخبار التي احتاجت كلّ اسم، ليرى الفريق الأولويات.
// لا يمسّ: صور فريق التحرير البشري، وصور "ارشيف - الاسم"، والمواد غير الإخبارية، وغلاف الموجز.
// DRY_RUN=1 يطبع ما كان سيفعله فقط.
import { query, mutate } from './lib.mjs';
import { readFileSync } from 'node:fs';

const DRY = process.env.DRY_RUN === '1';
const DAYS = Number(process.env.GUARD_DAYS || 14);
const GAP_H = 72;
const STANDIN = ['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'];
const BAD_URL = /(screen-?shot|capture|miniature|^AR-\d{8}-|-CS(-\d+)?\.|logo|default|placeholder|no-?image|share-?image|social-?share|banner|watermark|breaking)/i;

const since = new Date(Date.now() - DAYS * 86400e3).toISOString();
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains}`)) || {};
const badDomains = (lib.excludedImageDomains || []).map((d) => String(d).toLowerCase());
const okFeed = (u) => {
  // يُفحص اسم الملفّ وحده (مسار العربي الجديد فيه sites/default/files).
  if (!u || BAD_URL.test(decodeURIComponent(String(u).split('?')[0].split('/').pop() || ''))) return false;
  // صور الوكالات في النهار نظيفة.
  if (/(^|\.)annahar\.com\//i.test(u.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] + '/') && /\/(AFP|REUTERS|AP|EPA|XINHUA)__/i.test(u)) return true;
  try { const h = new URL(u).hostname.toLowerCase(); return !badDomains.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; }
};

const items = await query(
  `*[_type=="article" && kind=="news" && !(_id in path("drafts.**")) && defined(mainImage.asset) && coalesce(publishedAt,_createdAt) > $since && !(slug.current match "israeli-press-*")] | order(coalesce(publishedAt,_createdAt) asc){
    _id, title, section, source, feedImage, "pub": coalesce(publishedAt,_createdAt), "credit": mainImage.credit, "ref": mainImage.asset._ref,
    "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0 }`,
  { since }
);

// المكتبة: تُنشأ مداخلها الأولى إن لم توجد (لا تُستبدل ما عدّله الفريق).
const seed = JSON.parse(readFileSync(new URL('./library-seed.json', import.meta.url), 'utf8'));
for (let i = 0; i < seed.length; i += 50) await mutate(seed.slice(i, i + 50).map((d) => ({ createIfNotExists: d })));
const library = (await query(`*[_type=="archivePhoto" && !(_id in path("drafts.**"))]{_id, name, aliases, uses, note, "refs": array::compact([image.asset._ref] + images[].asset._ref), "wide": array::compact([select(image.asset->metadata.dimensions.width >= 800 => image.asset._ref)] + images[asset->metadata.dimensions.width >= 800].asset._ref), "credits": images[defined(credit)]{"r": asset._ref, "c": credit}, "team": array::compact([select(image.asset->metadata.dimensions.width >= 500 => image.asset._ref)] + images[(!defined(credit) || credit match "ارشيف*" || credit match "أرشيف*") && asset->metadata.dimensions.width >= 500].asset._ref)}`)) || [];
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// الاسم الذي يبدأ بـ@ في "أسماء أخرى" يُطابَق في أخبار القسم المحلّي فقط (مثل @سلام، @بري، @عون: كلمات عامّة خارج لبنان).
// "@*" في "أسماء أخرى" تجعل المدخل كلّه للأخبار المحلّية فقط (مثل قوى الأمن الداخلي، المنخفضات الجوية في لبنان).
// "!local" أو "!sports" (وأيّ قسم) في "أسماء أخرى": لا يُستعمل المدخل في أخبار ذلك القسم (صور الدول لا تصلح لخبر لبناني أو رياضي).
const terms = library.flatMap((e) => { const allLocal = (e.aliases || []).some((x) => x.trim() === '@*'); const notIn = (e.aliases || []).filter((x) => x.trim().startsWith('!')).map((x) => x.trim().slice(1)); return [e.name, ...(e.aliases || [])].filter((x) => x && x.trim() !== '@*' && !x.trim().startsWith('!')).map((raw) => {
  const localOnly = allLocal || raw.trim().startsWith('@');
  const t = raw.trim().replace(/^@/, '');
  return { e, localOnly, notIn, len: t.length, re: new RegExp(`(^|[\\s"«(:،-])${t.length > 2 ? '[وفبل]?' : ''}${esc(t)}(?=$|[\\s:"»)،.؛!?-])`) };
}); });
const findLib = (title, section) => {
  let best = null;
  for (const t of terms) {
    if (t.localOnly && section !== 'local') continue;
    if (t.notIn.includes(section)) continue;
    const m = t.re.exec(title || '');
    if (m && (!best || m.index < best.i || (m.index === best.i && t.len > best.len))) best = { e: t.e, i: m.index, len: t.len };
  }
  return best?.e || null;
};

// صور الأقسام الاحتياطية القديمة (خريطة العالم وغيرها): لا تنتمي إلى أيّ خبر.
const FALLBACK_REFS = ['image-2c702349da69b01b111a61dedf977fdd900e5666-768x1024-jpg', 'image-c2ad0a5eeedaf8c8776a551f44fe9cef2640b120-13622x6663-jpg', 'image-e33b119ecf12cead3378cd2a231557177b98b82d-5187x3444-jpg', 'image-d9465569b1872643a0c941850ce3f127a08c2af9-600x519-png', 'image-897911309bb64814dad1bf5246ae8be7bfb8928a-3656x2039-jpg', 'image-30dcf91029d8c25f9b4bc0635decf3dc541fa2bc-2116x2580-jpg'];
// صور اختارها محرّر الصور بذوق (17/12، ملاحظة المدخل فيها "بذوق") تبقى ولو كان اعتمادها ويكيميديا.
const curated = new Set(library.filter((e) => /بذوق/.test(e.note || '')).flatMap((e) => e.refs || []));
const restore = [], dupNoAlt = [], fromLib = [], generic = [];
const lastUse = new Map(); // asset -> time of the last kept use
for (const a of items) {
  const standin = STANDIN.includes((a.credit || '').trim());
  // صورة صغيرة (أقلّ من 500) على خبر لم يعدّله الفريق: تُستبدل بصورة من المكتبة إن وُجد مدخل مطابق.
  const w = +((a.ref || '').match(/-(\d+)x\d+-/) || [])[1] || 0;
  if (!a.team && !standin && w && w < 500) { const l = findLib(a.title, a.section); if (l?.team?.length) fromLib.push({ a, lib: l }); continue; }
  // 17/12/2026 (الناشر: "صور لا تنتمي إلى الخبر"): صورة ويكيميديا. (الشعار مسموح بقرار الناشر: "وكالة الطاقة الدولية: شعارها").
  // صورة ويكيميديا من المكتبة (معلم أو مبنى عامّ أو مدينة)،
  // على خبر لم يعدّله الفريق: تُزال، فيظهر الخبر بصورة مصدره إن كانت مقبولة، وإلّا ببطاقة AXIOM+.
  if (!a.team && Date.now() - Date.parse(a.pub) < 24 * 3600e3 && ((/^(ويكيميديا|wikimedia)/i.test((a.credit || '').trim()) && !curated.has(a.ref)) || FALLBACK_REFS.includes(a.ref))) { generic.push(a); continue; }
  // 17/12/2026 (الناشر: "صورة بعلامة"): نسخة مرفوعة من صورة مصدرٍ موقعُه مستبعد (علامة مائية، مثل هسبريس) على خبر
  // لم يعدّله الفريق خلال 24 ساعة: تُزال، فيجد لها صيّاد الصور صورة الحدث من منفذ آخر.
  if (!a.team && !standin && a.feedImage && !okFeed(a.feedImage) && a.source && (a.credit || '').trim() === a.source.trim() && Date.now() - Date.parse(a.pub) < 24 * 3600e3) { generic.push(a); continue; }
  if (a.team || !standin) continue;
  const t = Date.parse(a.pub);
  if (okFeed(a.feedImage)) { restore.push(a); continue; }
  const lib = findLib(a.title, a.section);
  // صور الفريق وحدها (لشخص أو حدث بعينه)؛ صور ويكيميديا للدول والمؤسّسات لا تنتمي إلى الخبر.
  if (lib?.team?.length) { fromLib.push({ a, lib }); continue; }
  const prev = lastUse.get(a.ref);
  if (prev && t - prev < GAP_H * 3600e3) dupNoAlt.push(a);
  else lastUse.set(a.ref, t);
}

const now = new Date().toISOString();
const key = () => Math.random().toString(36).slice(2, 14);
// الموقع ومواقع التواصل يقدّمون صورة المصدر على الصورة التعبيرية تلقائياً، وتبقى التعبيرية احتياطاً
// إن منع موقع المصدر عرض صوره، فلا يُحذف شيء هنا بعد الآن.
const muts = generic.flatMap((a) => [
  { patch: { id: a._id, unset: ['mainImage'] } },
  { patch: { id: a._id, setIfMissing: { history: [] } } },
  { patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: now, note: `أُزيلت صورة عامّة لا تنتمي إلى الخبر (${a.credit})` }] } } },
]);
// التناوب بين صور الاسم: تُختار الصورة الأقلّ استعمالاً في آخر 7 أيام، فلا تتكرّر واحدة ما دامت غيرها متاحة.
const libRefs = [...new Set(library.flatMap((e) => e.refs || []))];
const since7 = new Date(Date.now() - 7 * 86400e3).toISOString();
const usedRows = libRefs.length ? (await query(`*[_type=="article" && !(_id in path("drafts.**")) && coalesce(publishedAt,_createdAt) > $since7 && mainImage.asset._ref in $refs].mainImage.asset._ref`, { since7, refs: libRefs })) || [] : [];
const used = new Map();
for (const r of usedRows) used.set(r, (used.get(r) || 0) + 1);
const pick = (lib) => {
  // صور الفريق أوّلاً (ما رفعه فريق التحرير)، ثمّ صور ويكيميديا العريضة، ثمّ أيّ صورة.
  const pool = lib.team;
  const r = [...pool].sort((x, y) => (used.get(x) || 0) - (used.get(y) || 0))[0];
  used.set(r, (used.get(r) || 0) + 1);
  return r;
};
for (const { a, lib } of fromLib) muts.push({
  patch: {
    id: a._id,
    set: (() => { const r = pick(lib); const c = (lib.credits || []).find((x) => x.r === r)?.c; return { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: r }, credit: c || `ارشيف - ${lib.name}` } }; })(),
    setIfMissing: { history: [] },
    insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: now, note: `صورة من مكتبة الفريق: ${lib.name}` }] },
  },
});
if (!DRY) for (let i = 0; i < muts.length; i += 50) await mutate(muts.slice(i, i + 50));

// حاجة كلّ اسم في المكتبة: أخبار آخر 21 يوماً بلا صورة مصدر، صورتها بديلة أو من المكتبة نفسها.
const since21 = new Date(Date.now() - 21 * 86400e3).toISOString();
const needy = (await query(`*[_type=="article" && kind=="news" && !(_id in path("drafts.**")) && coalesce(publishedAt,_createdAt) > $since21 && !defined(feedImage) && (mainImage.credit in $c || mainImage.credit match "ارشيف*")]{title, section}`, { since21, c: STANDIN })) || [];
const counts = new Map();
for (const t of needy) { const e = findLib(t.title, t.section); if (e) counts.set(e._id, (counts.get(e._id) || 0) + 1); }
const usesMuts = library.filter((e) => (counts.get(e._id) || 0) !== (e.uses || 0)).map((e) => ({ patch: { id: e._id, set: { uses: counts.get(e._id) || 0 } } }));
if (!DRY) for (let i = 0; i < usesMuts.length; i += 50) await mutate(usesMuts.slice(i, i + 50));

for (const a of generic) console.log('  صورة عامّة أُزيلت:', a.credit, '<-', a.title);
console.log(`${DRY ? '(تجربة) ' : ''}صور عامّة أُزيلت: ${generic.length}، أخبار مفحوصة: ${items.length}، أُعيدت صورة المصدر: ${restore.length}، من مكتبة الفريق: ${fromLib.length}، تكرار بلا بديل: ${dupNoAlt.length}، مداخل المكتبة: ${library.length}`);
for (const { a, lib } of fromLib.slice(0, 60)) console.log('  مكتبة:', lib.name, '<-', a.title);
for (const [id, n] of [...counts].sort((x, y) => y[1] - x[1]).slice(0, 40)) { const e = library.find((x) => x._id === id); console.log('  حاجة:', n, e?.name, e?.refs?.length ? `(${e.refs.length} صورة)` : '(بانتظار صورة)'); }
for (const a of restore.slice(0, 40)) console.log('  صورة المصدر:', a.title);
for (const a of dupNoAlt.slice(0, 40)) console.log('  تكرار:', a.ref.slice(6, 14), a.title);
