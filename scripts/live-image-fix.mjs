// إصلاح صور الأخبار المنشورة في مكانها (الناشر، 17/12/2026: "الخبر المنشور يُصلَح ولا يُسحب"،
// و"الخطأ يُعالج داخل غرفة التحرير بآلية لا تؤخّر النشر"؛ وشرطه: صورة تعبّر عن الخبر، بلا علامات مائية ولا شعارات).
// يمرّ على كلّ خبر منشور بلا صورة أو بصورة ممنوعة (القواعد نفسها في البوّابة) ويضع له صورة بالترتيب نفسه:
// (1) صورة الفريق للاسم من "مكتبة الصور" (بلا بطاقات الشعارات)، (2) صورة الحدث نفسه من منفذ آخر نقله.
// لا يسحب خبراً، ولا يضع صورة عامّة أو شعاراً، ولا يمسّ نصّاً، ولا خبراً تدخّل فيه الفريق البشري.
// ما لم يجد له صورة يبقى منشوراً ويُسجَّل في *[_id=="live-image-fix"][0].unresolved، ويُعاد في الدورة التالية.
// الصور المرفوضة (رابطاً أو مرجع أصل) في *[_id=="live-image-fix"][0].rejected لا تُستعمل أبداً.
// النطاق: آخر 24 ساعة، ولا شيء قبل 17/12/2026 (موافقة الناشر شملت أخبار ذلك اليوم وما بعده؛ ما قبله تعديل جماعي يحتاج موافقة منفصلة).
// DRY_RUN=1: يطبع ما كان سيفعله فقط.
import { gateReasons } from './gate-rules.mjs';
import { imageFixer } from './image-fix.mjs';

export const START = '2026-12-16T22:00:00Z'; // منتصف ليل 17/12/2026 بتوقيت بيروت
export const IMG = /^(بلا صورة|صورة|شعار مسطّح)/;
// الخبر الذي يحتاج إصلاحاً: مشكلة صورة بقواعد البوّابة، ولم يتدخّل فيه الفريق البشري.
// لا يُعتمد هنا سبب "صورة بعلامة مائية": على المنشور يلتقط خطأً صورةً جاء بها الصيّاد من منفذ آخر نظيف.
export const needsFix = (a, badHosts, noHotlink = []) => (a.team ? [] : gateReasons(a, [], badHosts, noHotlink).filter((r) => IMG.test(r) && !r.includes('علامة مائية')));

const main = async () => {
  const { query, mutate } = await import('./lib.mjs'); // هنا لا في الرأس: الاختبارات تستورد القواعد دون رموز
  const DRY = process.env.DRY_RUN === '1';
  const since = new Date(Math.max(Date.now() - 24 * 3600e3, Date.parse(START))).toISOString();
  const now = new Date().toISOString();
  const d = await query(`{
    "lib": *[_id=="image-library"][0].excludedImageDomains,
    "nohot": *[_id=="image-library"][0].noHotlinkDomains,
    "curated": *[_type=="archivePhoto" && note match "*بذوق*"].images[].asset._ref,
    "state": *[_id=="live-image-fix"][0]{rejected},
    "live": *[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && publishedAt > $since] | order(publishedAt desc){
      _id, title, section, source, feedImage, "ref": mainImage.asset._ref, "credit": mainImage.credit, "file": mainImage.asset->originalFilename,
      "w": mainImage.asset->metadata.dimensions.width, "slug": slug.current,
      "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0 }
  }`, { since });
  const badHosts = (d.lib || []).map(String);
  const noHotlink = (d.nohot || []).map(String);
  const curated = new Set(d.curated || []);
  const todo = (d.live || []).map((a) => ({ a, why: needsFix({ ...a, curated: curated.has(a.ref) }, badHosts, noHotlink) })).filter((x) => x.why.length);
  // 18/12: الخبر السليم الذي لا نسخة مرفوعة لصورته تُرفع له نسخة (صورة المشاركة على منصّات التواصل)؛ حتّى 15 في الدورة.
  const toCopy = (d.live || []).filter((a) => !a.team && !a.ref && a.feedImage && !todo.some((x) => x.a._id === a._id)).slice(0, 15);
  if (!todo.length && !toCopy.length) { console.log('صور المنشور: لا شيء يحتاج إصلاحاً.'); return; }
  const fix = await imageFixer({ query, env: { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN }, badHosts, noHotlink, rejected: d.state?.rejected || [], dry: DRY });
  const key = () => Math.random().toString(36).slice(2, 14);
  const muts = [], unresolved = [];
  for (const { a, why } of todo) {
    const f = await fix(a);
    if (!f) { unresolved.push({ _key: key(), id: a._id, title: a.title, slug: a.slug, why: why.join('، ') }); console.log(`بلا صورة بعد | ${a.title} | ${why.join('، ')}`); continue; }
    console.log(`${DRY ? 'سيُصلَح' : 'أُصلح'} | ${a.title} | ${f.note} | ${f.dryUrl || f.ref}`);
    if (DRY) continue;
    muts.push({ patch: { id: a._id, set: { mainImage: f.mainImage } } });
    muts.push({ patch: { id: a._id, setIfMissing: { history: [] } } });
    muts.push({ patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: 'image-fixed-live', by: 'هيئة التحرير', at: now, note: `${why.join('، ')} -> ${f.note}` }] } } });
  }
  for (const a of toCopy) {
    const c = await fix.copy(a);
    if (!c) continue;
    console.log(`${DRY ? 'ستُرفع' : 'رُفعت'} نسخة | ${a.title} | ${c.dryUrl || c.ref}`);
    if (DRY) continue;
    muts.push({ patch: { id: a._id, set: { mainImage: c.mainImage } } });
    muts.push({ patch: { id: a._id, setIfMissing: { history: [] } } });
    muts.push({ patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: 'image-copied', by: 'هيئة التحرير', at: now, note: c.note }] } } });
  }
  if (DRY) return;
  muts.push({ createIfNotExists: { _id: 'live-image-fix', _type: 'automationLog', rejected: [] } });
  muts.push({ patch: { id: 'live-image-fix', set: { at: now, unresolved } } });
  await mutate(muts);
  console.log(`صور المنشور: ${todo.length} بحاجة -> ${todo.length - unresolved.length} أُصلح، ${unresolved.length} بلا صورة بعد.`);
};

if (import.meta.url === `file://${process.argv[1]}`) await main();
