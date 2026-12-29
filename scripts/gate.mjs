// البوّابة (كلّ 5 دقائق، على مدار الساعة): المحرّرون يرسلون الأخبار بحالة "review" ولا تظهر للقرّاء.
// الخبر السليم يُنشر فوراً بتفويض مدير التحرير؛ وما فيه مشكلة أو يحتاج حكماً (عاجل، واجهة) يُحجز "held"
// لمدير التحرير مع أسبابه. (17/12/2026، الناشر: "الأخطاء ومعالجتها في غرفة التحرير لا على الموقع"، و"مدير التحرير يقرّر النشر".)
import { query, mutate } from './lib.mjs';
import { autoTags } from '../src/lib/autotag.js';
import { NO_COPY_REASON, flatTags, gateReasons, confirmedBreaking, isDigestSlug, logoReason, lebanonGap, heldVerdict } from './gate-rules.mjs';
import { imageFixer } from './image-fix.mjs';
import { logoCheck, tryCrop, replaceImage } from './logo-fix.mjs';

const IMG = /^(بلا صورة|صورة|شعار مسطّح)/;

const now = new Date().toISOString();
// 19/12/2026: GitHub كفّ عن إطلاق جدول "كلّ 5 دقائق" ثلاث ساعات، فصارت البوّابة تعمل أيضاً من مهمّة تيليغرام (كلّ ربع ساعة).
// كي لا تعمل نسختان معاً: تُتخطّى الدورة إن عملت البوّابة قبل أقلّ من 4 دقائق. gate-state.at يقرؤه مدير التحرير أيضاً.
const last = await query(`*[_id=="gate-state"][0].at`);
if (last && Date.now() - Date.parse(last) < 4 * 60e3) { console.log(`البوّابة عملت قبل ${Math.round((Date.now() - Date.parse(last)) / 1000)} ثانية: تُتخطّى هذه الدورة.`); process.exit(0); }
await mutate([{ createOrReplace: { _id: 'gate-state', _type: 'automationLog', at: now, by: process.env.GATE_FROM || 'gate.yml' } }]);
// 29/12/2026 (الناشر: خبر "كورونا في مصر" بقي في المراجعة بلا صورة): مكتب أرسل الخبر دون حقل kind، فلم تره البوّابة
// (تبحث عن kind=="news") وبقي معلّقاً إلى الأبد. الموقع يعدّ الخبر بلا kind خبراً، فتضبطه البوّابة "news" أوّلاً ثمّ تفحصه.
const noKind = (await query(`*[_type=="article" && !defined(kind) && workflow in ["review","held"] && !(_id in path("drafts.**"))]._id`)) || [];
if (noKind.length) { await mutate(noKind.map((id) => ({ patch: { id, set: { kind: 'news' } } }))); console.log(`أخبار بلا نوع ضُبطت "news": ${noKind.length}`); }
const d = await query(`{
  "lib": *[_id=="image-library"][0].excludedImageDomains,
  "nohot": *[_id=="image-library"][0].noHotlinkDomains,
  "vocab": *[_id=="image-library"][0].tagList,
  "curated": *[_type=="archivePhoto" && note match "*بذوق*"].images[].asset._ref,
  "review": *[_type=="article" && kind=="news" && defined(publishedBy) && workflow=="review" && !(_id in path("drafts.**"))]{
    _id, title, excerpt, section, kind, breaking, featured, "slug": slug.current, "desk": publishedBy, source, sourceUrl, feedImage, "tagsN": count(tags), "allText": select(count(tags) > 0 => null, pt::text(body)), "tagsRaw": select(defined(tags) && !defined(tags[0]) => tags), "ref": mainImage.asset._ref,
    "credit": mainImage.credit, "file": mainImage.asset->originalFilename, "w": mainImage.asset->metadata.dimensions.width,
    "lead": array::join(body[_type=="block"][0].children[].text, ""), "bodyText": select(slug.current match "*-press-*" => pt::text(body)), "draft": defined(*[_id == "drafts." + ^._id][0]._id) },
  "held": *[_type=="article" && kind=="news" && workflow=="held" && !(_id in path("drafts.**")) && !(slug.current match "*-press-*")]{_id, title, _createdAt, "heldAt": gate.at},
  "watch": *[_id=="breaking-watch"][0].items[].title,
  "incoming": *[_type=="article" && _createdAt > $since6]{title, source},
  "leb": *[_type=="article" && _createdAt > $since24 && (title match "Leban*" || title match "Hezbollah" || title match "Beirut" || title match "Liban" || title match "لبنان" || title match "حزب الله" || title match "بيروت")]{title, source},
  "recent": *[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && publishedAt > $since]{_id, title}
}`, { since: new Date(Date.now() - 72 * 3600e3).toISOString(), since6: new Date(Date.now() - 6 * 3600e3).toISOString(), since24: new Date(Date.now() - 26 * 3600e3).toISOString() });
const curated = new Set(d.curated || []);
const key = () => Math.random().toString(36).slice(2, 14);
const muts = [], pubIds = [], log = [], cleared = []; // cleared: صور فُحصت فلا شعار عليها، تقرؤها المنصّات قبل النشر
let fix = null; // يُجهَّز عند أوّل خبر يحتاج صورة
const badHosts = (d.lib || []).map(String);
const noHotlink = (d.nohot || []).map(String);
for (const a of d.review || []) {
  if (a.tagsRaw && typeof a.tagsRaw === 'object') a.tagsN = flatTags(a.tagsRaw).length;
  if (a.draft) continue; // المحرّر ما زال يعمل عليه
  // 24/12/2026 (الناشر): خبر بلا وسوم تُولَّد وسومه من نصّه وقائمة الوسوم المعتمدة، بدل حجزه "بلا وسوم".
  if (!a.tagsN) { const t = autoTags({ title: a.title, excerpt: a.excerpt, text: a.allText }, d.vocab || {}); if (t.length) { muts.push({ patch: { id: a._id, set: { tags: t } } }); a.tagsN = t.length; log.push(`${a.title}: وسوم تلقائية (${t.join('، ')})`); } }
  let reasons = a.kind === 'news' ? gateReasons({ ...a, curated: curated.has(a.ref) }, d.recent || [], badHosts, noHotlink) : [];
  // مشكلة الصورة تُعالَج هنا قبل القرار، فلا ينتظر الخبر مدير التحرير ولا يراه القارئ بلا صورة (الناشر، 17/12/2026).
  let fixed = null;
  if (reasons.some((r) => IMG.test(r))) {
    fix ||= await imageFixer({ query, env: { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN }, badHosts, noHotlink });
    fixed = await fix(a);
    if (fixed) reasons = gateReasons({ ...a, ref: fixed.ref, w: fixed.w, credit: fixed.credit, file: '', feedImage: null, curated: true }, d.recent || [], badHosts, noHotlink);
  }
  // 21/12 (الناشر): العاجل الذي رصده نظام العاجل (3 منافذ موثوقة على الأقلّ) مؤكَّد، فلا ينتظر مدير التحرير ساعة.
  if (a.breaking && !confirmedBreaking(a.title, d.watch || [], d.incoming || [])) reasons.push('عاجل: يقرّره مدير التحرير');
  if (a.featured) reasons.push('واجهة: يقرّرها مدير التحرير');
  { const g = lebanonGap(a, a.bodyText, d.leb || []); if (g) reasons.push(g); }
  if (!fixed && a.kind === 'news' && !a.ref && a.feedImage && reasons.length === 0) {
    fix ||= await imageFixer({ query, env: { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN }, badHosts, noHotlink });
    fixed = await fix.copy(a); // 18/12: نسخة مرفوعة لكلّ خبر، فتعمل صورته على منصّات التواصل
    // 24/12/2026 (الناشر: "لماذا ينشر خبر تبون دون صورة؟"): فشل رفع نسخة يعني غالباً أنّ المنفذ يمنع جلب صوره
    // (وكالة الأنباء الجزائرية)، فلا تظهر بالربط المباشر أيضاً. يُبحث عن صورة بديلة، وإلّا يُحجز الخبر "بلا صورة".
    if (!fixed) {
      fixed = await fix(a);
      if (!fixed) reasons.push(NO_COPY_REASON);
    }
  }
  // 22/12/2026 (الناشر: "الشعارات واللوغوات تعود"): الصورة التي سيراها القارئ تُفحص بنموذج رؤية قبل النشر:
  // شعار قناة أو وكالة أو علامة مائية أو شريط أخبار أو بطاقة مصمّمة = حجز لمدير التحرير. فشل الفحص لا يوقف النشر.
  // والشعار في طرف الصورة يُزال بالقصّ أوّلاً، فلا يُحجز الخبر إلّا إن تعذّر.
  const seen = fixed?.ref || a.ref;
  let cropped = null;
  if (a.kind === 'news' && seen && !isDigestSlug(a.slug) && !curated.has(seen)) {
    const v = await logoCheck(seen);
    if (v?.overlay) {
      cropped = await tryCrop(seen, { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN });
      if (!cropped) {
        // قصّ تعذّر: تبديل فوري للصورة قبل أيّ حجز (الناشر، 22/12/2026).
        const rep = await replaceImage({ ...a, ref: seen }, { query, env: { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN }, badHosts, noHotlink });
        if (rep) { fixed = rep; cleared.push(a._id + ':' + rep.ref); } else { reasons.push(logoReason(v.what)); if (fixed && !a.ref) fixed = null; }
      }
      else if (fixed) { fixed.mainImage = { ...fixed.mainImage, asset: { _type: 'reference', _ref: cropped.ref } }; fixed.note = (fixed.note ? fixed.note + '، ' : '') + `أُزيل شعار مطبوع بقصّ ${cropped.side}`; }
      if (cropped) cleared.push(a._id + ':' + cropped.ref);
    } else if (v) cleared.push(a._id + ':' + seen);
  }
  const ok = reasons.length === 0;
  if (fixed) muts.push({ patch: { id: a._id, set: { mainImage: fixed.mainImage } } });
  else if (cropped) { muts.push({ patch: { id: a._id, set: { 'mainImage.asset': { _type: 'reference', _ref: cropped.ref } } } }); fixed = { note: `أُزيل شعار مطبوع بقصّ ${cropped.side}` }; }
  // 24/12/2026: وسوم محفوظة كائناً {people, places, topics} تُسطَّح إلى قائمة قبل النشر (كانت قد أسقطت الصفحة الرئيسية)
  if (a.tagsRaw && typeof a.tagsRaw === 'object') { const flat = flatTags(a.tagsRaw); if (flat.length) { muts.push({ patch: { id: a._id, set: { tags: flat } } }); a.tagsN = flat.length; } }
  muts.push({ patch: { id: a._id, set: ok ? { workflow: 'published', publishedAt: now } : { workflow: 'held', gate: { _type: 'object', at: now, reasons } } } });
  muts.push({ patch: { id: a._id, setIfMissing: { history: [] } } });
  muts.push({ patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: ok ? 'gate-approved' : 'gate-held', by: 'هيئة التحرير', at: now, ...(ok ? (fixed ? { note: fixed.note } : {}) : { note: reasons.join('، ') }) }] } } });
  if (ok) (d.recent ||= []).push({ _id: a._id, title: a.title }); // 21/12: مكرّر داخل الدفعة نفسها (نُشر خبران عن وفاة منير معاً)
  log.push(`${ok ? 'نُشر' : 'حُجز'} | ${a.desk || '-'} | ${a.title}${fixed ? ' | ' + fixed.note : ''}${ok ? '' : ' | ' + reasons.join('، ')}`);
}
// 25/12/2026: المحجوز القديم أو المكرّر يعود إلى الوارد قبل أن يصل إلى مدير التحرير (انظر heldVerdict).
for (const h of d.held || []) {
  const why = heldVerdict(h, d.recent || []);
  if (!why) continue;
  muts.push({ patch: { id: h._id, set: { workflow: 'incoming', editorNote: why } } });
  muts.push({ patch: { id: h._id, setIfMissing: { history: [] } } });
  muts.push({ patch: { id: h._id, insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: 'gate-withdrawn', by: 'هيئة التحرير', at: now, note: why }] } } });
  log.push(`سُحب | ${h.title} | ${why}`);
}
if (cleared.length) muts.push({ createIfNotExists: { _id: 'logo-sweep-state', _type: 'automationLog', checked: [], unresolved: [] } }, { patch: { id: 'logo-sweep-state', setIfMissing: { checked: [] } } }, { patch: { id: 'logo-sweep-state', insert: { after: 'checked[-1]', items: cleared } } });
if (muts.length) await mutate(muts);
console.log(`البوّابة: ${(d.review || []).length} للمراجعة -> ${log.filter((l) => l.startsWith('نُشر')).length} نُشر، ${log.filter((l) => l.startsWith('حُجز')).length} حُجز.`);
log.forEach((l) => console.log('  ' + l));
