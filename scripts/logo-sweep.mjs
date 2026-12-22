// كنّاس الشعارات (مع البوّابة، كلّ بضع دقائق): كلّ خبر منشور تُفحص صورته مرّة واحدة فور نشره (ويُراجع ما نُشر في آخر 26 ساعة ولم يُفحص).
// الشعار المطبوع يُزال بالقصّ فوراً، وما لا يُزال بالقصّ تُستبدل صورته فوراً (replaceImage)؛ ولا يبقى لمدير التحرير إلّا ما تعذّر الاثنان.
// لا يمسّ ما عدّله فريق التحرير، ولا الموجزين. DRY_RUN=1 يطبع فقط.
import { query, mutate, key } from './lib.mjs';
import { logoCheck, tryCrop, replaceImage } from './logo-fix.mjs';
import { isDigestSlug, logoReason } from './gate-rules.mjs';

const DRY = process.env.DRY_RUN === '1';
const env = { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN };
const since = new Date(Date.now() - 26 * 3600e3).toISOString();
const st = (await query(`*[_id=="logo-sweep-state"][0]{checked, unresolved}`)) || {};
const checked = new Set(st.checked || []);
const items = (await query(`*[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && defined(mainImage.asset) && coalesce(publishedAt,_createdAt) > $since
  && count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) == 0] | order(publishedAt desc){_id, title, section, source, sourceUrl, feedImage, "slug": slug.current, "ref": mainImage.asset._ref, "credit": mainImage.credit}`, { since })) || [];
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains, noHotlinkDomains}`)) || {};
const badHosts = (lib.excludedImageDomains || []).map(String), noHotlink = (lib.noHotlinkDomains || []).map(String);
const todo = items.filter((a) => !isDigestSlug(a.slug) && !checked.has(a._id + ':' + a.ref)).slice(0, Number(process.env.LIMIT || 25));
const unresolved = (st.unresolved || []).filter((u) => items.some((a) => a._id === u.id && a.ref === u.ref));
let fixed = 0, rep = null;
for (const a of todo) {
  const v = await logoCheck(a.ref);
  if (!v) continue; // الفحص لم يجب: يُعاد في الدورة التالية
  if (v.overlay) {
    const c = DRY ? null : await tryCrop(a.ref, env);
    if (c) {
      await mutate([
        { patch: { id: a._id, set: { 'mainImage.asset': { _type: 'reference', _ref: c.ref } } } },
        { patch: { id: a._id, setIfMissing: { history: [] } } },
        { patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key() + key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: new Date().toISOString(), note: `أُزيل شعار مطبوع بقصّ ${c.side}: ${String(v.what || '').slice(0, 80)}` }] } } },
      ]);
      checked.add(a._id + ':' + c.ref); fixed++;
      console.log(`  قُصّ (${c.side}): ${a.title}`);
    } else if (!DRY && (rep = await replaceImage(a, { query, env, badHosts, noHotlink }))) {
      await mutate([
        { patch: { id: a._id, set: { mainImage: rep.mainImage } } },
        { patch: { id: a._id, setIfMissing: { history: [] } } },
        { patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key() + key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: new Date().toISOString(), note: `استُبدلت صورة عليها شعار (${String(v.what || '').slice(0, 60)}): ${rep.note}` }] } } },
      ]);
      checked.add(a._id + ':' + rep.ref); fixed++;
      console.log(`  استُبدلت: ${a.title} <- ${rep.note}`);
    } else {
      unresolved.push({ _key: key(), id: a._id, ref: a.ref, title: a.title, reason: logoReason(v.what), at: new Date().toISOString() });
      console.log(`  لم يُزل بالقصّ: ${a.title} | ${v.what}`);
    }
  }
  checked.add(a._id + ':' + a.ref);
}
// ما بقي بلا حلّ يُعاد في كلّ دورة: تبديل فوري (الناشر، 22/12/2026).
for (const u of [...unresolved]) {
  if (DRY || todo.some((t) => t._id === u.id)) continue;
  const a = items.find((x) => x._id === u.id && x.ref === u.ref); if (!a) continue;
  const r2 = await replaceImage(a, { query, env, badHosts, noHotlink });
  if (!r2) continue;
  await mutate([
    { patch: { id: a._id, set: { mainImage: r2.mainImage } } },
    { patch: { id: a._id, setIfMissing: { history: [] } } },
    { patch: { id: a._id, insert: { after: 'history[-1]', items: [{ _key: key() + key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: new Date().toISOString(), note: `استُبدلت صورة عليها شعار: ${r2.note}` }] } } },
  ]);
  unresolved.splice(unresolved.indexOf(u), 1); checked.add(a._id + ':' + r2.ref); fixed++;
  console.log(`  استُبدلت (من القائمة): ${a.title} <- ${r2.note}`);
}
if (!DRY) await mutate([{ createOrReplace: { _id: 'logo-sweep-state', _type: 'automationLog', at: new Date().toISOString(), checked: [...checked].slice(-800), unresolved: unresolved.slice(-60) } }]);
console.log(`كنّاس الشعارات: فُحص ${todo.length}، قُصّ ${fixed}، بلا حلّ بالقصّ ${unresolved.length}.`);
