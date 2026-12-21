// 21/12/2026 (الناشر: "لا نريد أن تفوتنا هكذا أخبار مهمّة"): المحرّر لا يكتب خبراً بلا نصّه، وجلب الصفحة
// قد يُمنع في جلسته (إذن الجلب في المهامّ المجدولة). فيجلب النظام هنا، كلّ 15 دقيقة، نصّ أعلى البطاقات
// في طوابير المكاتب حين لا يكون عند أيّ من مصادر البطاقة نصّ، ويضعه في feedText قبل أن يصل المحرّر.
import { query, mutate } from './lib.mjs';
import { articleText, realLink, BROWSER } from './article-text.mjs';

const TOP = 8, MAX = 30, MIN_TEXT = 200;
const d = await query(`{
  "cards": *[_id in path("desk-queue-*")].cards[0...${TOP}]{title, ids},
  "items": *[_type=="article" && workflow=="incoming" && _createdAt > $since]{_id, sourceUrl, "len": length(coalesce(feedText,"")), textFillTried}
}`, { since: new Date(Date.now() - 8 * 3600e3).toISOString() });
const byId = new Map((d.items || []).map((i) => [i._id, i]));
const todo = [];
for (const c of d.cards || []) {
  const items = (c.ids || []).map((id) => byId.get(id)).filter(Boolean);
  if (!items.length || items.some((i) => i.len >= MIN_TEXT)) continue;
  const pick = items.find((i) => i.sourceUrl && !i.textFillTried);
  if (pick) todo.push({ ...pick, title: c.title });
}

async function page(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': BROWSER, Accept: 'text/html,*/*', 'Accept-Language': 'ar,en;q=0.8' }, signal: ctl.signal, redirect: 'follow' });
    return r.ok ? await r.text() : '';
  } catch { return ''; } finally { clearTimeout(t); }
}

const muts = [], log = [];
const list = todo.slice(0, MAX);
let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < list.length) {
    const a = list[i++];
    let url = a.sourceUrl;
    if (/news\.google\./.test(url)) url = (await realLink(url)) || '';
    const text = url ? articleText(await page(url)) : '';
    const ok = text.length >= MIN_TEXT;
    muts.push({ patch: { id: a._id, set: { textFillTried: new Date().toISOString(), ...(ok ? { feedText: text, ...(url !== a.sourceUrl ? { sourceUrl: url } : {}) } : {}) } } });
    log.push(`${ok ? 'نصّ' : 'تعذّر'} | ${text.length} | ${a.title}`);
  }
}));
if (muts.length) await mutate(muts);
console.log(`تعبئة النصوص: ${todo.length} بطاقة بلا نصّ، جُرّبت ${list.length}، نجحت ${log.filter((l) => l.startsWith('نصّ')).length}.`);
log.forEach((l) => console.log('  ' + l));
