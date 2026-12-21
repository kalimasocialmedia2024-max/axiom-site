// مدقّق التزام المحرّرين: كلّ ربع ساعة يقرأ تقارير المحرّرين وما نشروه في 24 ساعة ويقيسه بالقواعد،
// ويكتب المخالفات في وثيقة editor-compliance. كلّ محرّر يقرأ مخالفاته في بداية دورته ويُمنع من تكرارها.
import { query, mutate } from './lib.mjs';
import { DESKS, checkDesk, checkSite } from './compliance-rules.mjs';

const since = new Date(Date.now() - 24 * 3600e3).toISOString();
const data = await query(`{
  "desks": *[_type=="editorDesk"]{desk, "runs": runs[]{at, report, published}},
  "watch": *[_id=="breaking-watch"][0].items[]{title, at, storyId},
  "stories": *[_type=="article" && kind=="news" && defined(publishedAt) && publishedAt > $since && !(_id in path("drafts.**"))]{
    title, section, publishedAt, "desk": publishedBy, featured, "credit": mainImage.credit, "file": mainImage.asset->originalFilename, "lead": array::join(body[_type=="block"][0].children[].text, ""), "url": "/news/" + slug.current,
    "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0 }
}`, { since });
const auto = (data.stories || []).filter((s) => !s.team);
const out = [];
for (const desk of Object.keys(DESKS)) {
  const runs = (data.desks.find((d) => d.desk === desk)?.runs || []).sort((a, b) => a.at.localeCompare(b.at));
  out.push(checkDesk(desk, runs, auto.filter((s) => s.desk === desk)));
}
const unattributed = auto.filter((s) => !s.desk);
const site = checkSite(auto, data.watch || []);
const key = () => Math.random().toString(36).slice(2, 12);
await mutate([{ createOrReplace: {
  _id: 'editor-compliance', _type: 'editorCompliance', at: new Date().toISOString(),
  desks: out.map((d) => ({ _key: key(), ...d, violations: d.violations.slice(0, 20).map((x) => ({ _key: key(), ...x })) })),
  site: site.slice(0, 20).map((x) => ({ _key: key(), ...x })),
  unattributed: unattributed.length,
} }]);
console.log(out.map((d) => `${d.desk}: ${d.published24} منشور، ${d.violations.length} مخالفة`).join(' | '), `| بلا مكتب: ${unattributed.length} | الموقع: ${site.length}`);
