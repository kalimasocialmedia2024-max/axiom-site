// البوّابة (كلّ 5 دقائق، على مدار الساعة): المحرّرون يرسلون الأخبار بحالة "review" ولا تظهر للقرّاء.
// الخبر السليم يُنشر فوراً بتفويض مدير التحرير؛ وما فيه مشكلة أو يحتاج حكماً (عاجل، واجهة) يُحجز "held"
// لمدير التحرير مع أسبابه. (17/12/2026، الناشر: "الأخطاء ومعالجتها في غرفة التحرير لا على الموقع"، و"مدير التحرير يقرّر النشر".)
import { query, mutate } from './lib.mjs';
import { gateReasons } from './gate-rules.mjs';

const now = new Date().toISOString();
const d = await query(`{
  "lib": *[_id=="image-library"][0].excludedImageDomains,
  "curated": *[_type=="archivePhoto" && note match "*بذوق*"].images[].asset._ref,
  "review": *[_type=="article" && kind=="news" && defined(publishedBy) && workflow=="review" && !(_id in path("drafts.**"))]{
    _id, title, excerpt, section, kind, breaking, featured, "desk": publishedBy, feedImage, "tagsN": count(tags), "ref": mainImage.asset._ref,
    "credit": mainImage.credit, "file": mainImage.asset->originalFilename, "w": mainImage.asset->metadata.dimensions.width,
    "lead": array::join(body[_type=="block"][0].children[].text, ""), "draft": defined(*[_id == "drafts." + ^._id][0]._id) },
  "recent": *[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && publishedAt > $since]{_id, title}
}`, { since: new Date(Date.now() - 72 * 3600e3).toISOString() });
const curated = new Set(d.curated || []);
const key = () => Math.random().toString(36).slice(2, 14);
const muts = [], pubIds = [], log = [];
for (const a of d.review || []) {
  if (a.draft) continue; // المحرّر ما زال يعمل عليه
  const reasons = a.kind === 'news' ? gateReasons({ ...a, curated: curated.has(a.ref) }, d.recent || [], (d.lib || []).map(String)) : [];
  if (a.breaking) reasons.push('عاجل: يقرّره مدير التحرير');
  if (a.featured) reasons.push('واجهة: يقرّرها مدير التحرير');
  const ok = reasons.length === 0;
  muts.push({ patch: { id: a._id, set: ok ? { workflow: 'published', publishedAt: now } : { workflow: 'held', gate: { _type: 'object', at: now, reasons } } } });
  muts.push({ patch: { id: a._id, setIfMissing: { history: [] } } });
  muts.push({ patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: ok ? 'gate-approved' : 'gate-held', by: 'هيئة التحرير', at: now, ...(ok ? {} : { note: reasons.join('، ') }) }] } } });
  log.push(`${ok ? 'نُشر' : 'حُجز'} | ${a.desk || '-'} | ${a.title}${ok ? '' : ' | ' + reasons.join('، ')}`);
}
if (muts.length) await mutate(muts);
console.log(`البوّابة: ${(d.review || []).length} للمراجعة -> ${log.filter((l) => l.startsWith('نُشر')).length} نُشر، ${log.filter((l) => l.startsWith('حُجز')).length} حُجز.`);
log.forEach((l) => console.log('  ' + l));
