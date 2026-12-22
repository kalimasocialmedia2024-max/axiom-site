// كنّاس الشعارات (بعد البوّابة كلّ 5 دقائق): الأخبار المنشورة في آخر 26 ساعة تُفحص صورها مرّة واحدة.
// الشعار المطبوع يُزال بالقصّ إن أمكن؛ وما لا يُزال بالقصّ يُسجَّل في logo-sweep-state.unresolved لمدير التحرير.
// لا يمسّ ما عدّله فريق التحرير، ولا الموجزين. DRY_RUN=1 يطبع فقط.
import { query, mutate, key } from './lib.mjs';
import { logoCheck, tryCrop } from './logo-fix.mjs';
import { isDigestSlug, logoReason } from './gate-rules.mjs';

const DRY = process.env.DRY_RUN === '1';
const env = { P: process.env.SANITY_PROJECT_ID, D: process.env.SANITY_DATASET || 'production', TOK: process.env.SANITY_WRITE_TOKEN };
const since = new Date(Date.now() - 26 * 3600e3).toISOString();
const st = (await query(`*[_id=="logo-sweep-state"][0]{checked, unresolved}`)) || {};
const checked = new Set(st.checked || []);
const items = (await query(`*[_type=="article" && kind=="news" && workflow=="published" && !(_id in path("drafts.**")) && defined(mainImage.asset) && coalesce(publishedAt,_createdAt) > $since
  && count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) == 0] | order(publishedAt desc){_id, title, "slug": slug.current, "ref": mainImage.asset._ref}`, { since })) || [];
const todo = items.filter((a) => !isDigestSlug(a.slug) && !checked.has(a._id + ':' + a.ref)).slice(0, Number(process.env.LIMIT || 25));
const unresolved = (st.unresolved || []).filter((u) => items.some((a) => a._id === u.id && a.ref === u.ref));
let fixed = 0;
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
    } else {
      unresolved.push({ _key: key(), id: a._id, ref: a.ref, title: a.title, reason: logoReason(v.what), at: new Date().toISOString() });
      console.log(`  لم يُزل بالقصّ: ${a.title} | ${v.what}`);
    }
  }
  checked.add(a._id + ':' + a.ref);
}
if (!DRY) await mutate([{ createOrReplace: { _id: 'logo-sweep-state', _type: 'automationLog', at: new Date().toISOString(), checked: [...checked].slice(-800), unresolved: unresolved.slice(-60) } }]);
console.log(`كنّاس الشعارات: فُحص ${todo.length}، قُصّ ${fixed}، بلا حلّ بالقصّ ${unresolved.length}.`);
