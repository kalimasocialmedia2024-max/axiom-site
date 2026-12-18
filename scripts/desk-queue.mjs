// يبني كلّ ربع ساعة طابوراً مرتّباً لكلّ مكتب في "desk-queue-<desk>" (انظر triage-rules.mjs).
import { query, mutate } from './lib.mjs';
import { buildQueues } from './triage-rules.mjs';

const now = Date.now();
// 18/12: 6 ساعات كي يجد محرّر المنوّعات (كلّ 4 ساعات) ما فاته.
const since = new Date(now - 6 * 3600e3).toISOString(), since72 = new Date(now - 72 * 3600e3).toISOString();
const d = await query(`{
  "incoming": *[_type=="article" && workflow=="incoming" && _createdAt > $since]{_id, title, source, section, _createdAt, "hasText": length(coalesce(feedText,"")) > 200, "hasImage": defined(feedImage)},
  "published": *[_type=="article" && workflow=="published" && !(_id in path("drafts.**")) && publishedAt > $since72]{title}
}`, { since, since72 });
const q = buildQueues(d.incoming || [], d.published || [], now);
const key = () => Math.random().toString(36).slice(2, 12);
await mutate(Object.entries(q).map(([desk, cards]) => ({ createOrReplace: { _id: `desk-queue-${desk}`, _type: 'automationLog', at: new Date().toISOString(), incoming: (d.incoming || []).length, cards: cards.map((c) => ({ _key: key(), ...c })) } })));
console.log(`الطابور المفروز: ${(d.incoming || []).length} خبراً وارداً -> ` + Object.entries(q).map(([k, v]) => `${k}: ${v.length}`).join('، '));
