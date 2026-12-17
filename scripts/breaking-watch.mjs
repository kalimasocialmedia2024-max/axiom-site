// راصد العواجل (كلّ 15 دقيقة): يضع في خانة "عاجل" الحدث الكبير الذي نقله 3 مصادر موثوقة خلال ساعة،
// ويختفي بعد ساعتين. إن نشر المحرّرون الخبر عندنا يصير العنوان رابطاً إليه. يقرأ المحرّرون "breaking-watch" أوّل كلّ دورة.
import { query, mutate } from './lib.mjs';
import { clusters } from './breaking-rules.mjs';
import { sameStory } from './image-hunt-rules.mjs';

const now = Date.now();
const since = new Date(now - 60 * 60e3).toISOString();
const items = (await query(`*[_type=="article" && _createdAt > $since]{_id, title, source, section}`, { since })) || [];
const prev = ((await query(`*[_id=="breaking-watch"][0].items`)) || []).filter((x) => now - Date.parse(x.at) < 2 * 3600e3);

for (const c of clusters(items)) {
  const old = prev.find((p) => sameStory(p.title, c.title));
  if (old) { old.sources = [...new Set([...(old.sources || []), ...c.sources])]; continue; }
  prev.unshift({ _key: Math.random().toString(36).slice(2, 12), title: c.title, source: c.source, sources: c.sources, at: new Date().toISOString() });
  console.log(`عاجل: ${c.title} (${c.sources.join('، ')})`);
}

// ربط العاجل بخبرنا إن نُشر.
const ours = (await query(`*[_type=="article" && workflow=="published" && !(_id in path("drafts.**")) && publishedAt > $s]{_id, title, kind, "slug": slug.current}`, { s: new Date(now - 4 * 3600e3).toISOString() })) || [];
for (const p of prev) { const m = ours.find((a) => sameStory(p.title, a.title)); if (m) { p.storyId = m._id; p.slug = m.slug; p.kind = m.kind; } }

const list = prev.slice(0, 3);
await mutate([{ createOrReplace: { _id: 'breaking-watch', _type: 'automationLog', items: list, lastRun: new Date().toISOString() } }]);
console.log(`راصد العواجل: ${list.length} عاجل نشط.`);
