// البوّابة في وضع المراقبة: كلّ ربع ساعة تفحص ما نشره المحرّرون منذ آخر فحص، وتسجّل ما كانت ستوقفه في "gate-shadow".
import { query, mutate } from './lib.mjs';
import { gateReasons } from './gate-rules.mjs';

const log = (await query(`*[_id=="gate-shadow"][0]{lastAt, checked, blocked, items}`)) || {};
const from = log.lastAt || new Date(Date.now() - 30 * 60e3).toISOString();
const now = new Date().toISOString();
const d = await query(`{
  "lib": *[_id=="image-library"][0].excludedImageDomains,
  "curated": *[_type=="archivePhoto" && note match "*بذوق*"].images[].asset._ref,
  "news": *[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && defined(publishedBy) && publishedAt > $from && publishedAt <= $now
    && count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) == 0]{
    _id, title, excerpt, section, "desk": publishedBy, feedImage, "tagsN": count(tags), "ref": mainImage.asset._ref, "credit": mainImage.credit,
    "file": mainImage.asset->originalFilename, "w": mainImage.asset->metadata.dimensions.width,
    "lead": array::join(body[_type=="block"][0].children[].text, ""), "slug": slug.current },
  "recent": *[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && publishedAt > $since72 && publishedAt <= $from]{_id, title}
}`, { from, now, since72: new Date(Date.now() - 72 * 3600e3).toISOString() });
const curated = new Set(d.curated || []);
const key = () => Math.random().toString(36).slice(2, 12);
const found = [];
for (const a of d.news || []) {
  const reasons = gateReasons({ ...a, curated: curated.has(a.ref) }, d.recent || [], (d.lib || []).map(String));
  if (reasons.length) found.push({ _key: key(), at: now, id: a._id, title: a.title, desk: a.desk, url: `/news/${a.slug}/`, reasons });
}
await mutate([{ createOrReplace: { _id: 'gate-shadow', _type: 'automationLog', mode: 'shadow', lastAt: now,
  checked: (log.checked || 0) + (d.news || []).length, blocked: (log.blocked || 0) + found.length,
  items: [...found, ...(log.items || [])].slice(0, 300) } }]);
console.log(`البوّابة (مراقبة): فُحص ${(d.news || []).length}، كانت ستوقف ${found.length}.`);
for (const f of found) console.log(`  ${f.desk} | ${f.title} | ${f.reasons.join('، ')}`);
