// ينشر كلّ مادّة جديدة على الموقع في قناة تيليغرام: الصورة والعنوان والمقدّمة والرابط.
// يحفظ ما نُشر في مستند "telegram-log" حتى لا يتكرّر شيء. في أوّل تشغيل يسجّل الموجود دون إرسال.
import { query, mutate } from './lib.mjs';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT || '@Axiomplus';
const SITE = 'https://axiomplusmedia.com';
const SECTION_LABEL = { local: 'محلي', regional: 'إقليمي ودولي', economy: 'اقتصاد', health: 'صحة', sports: 'رياضة', variety: 'منوعات', 'world-press': 'الصحافة العالمية' };
const KIND_LABEL = { analysis: 'الوحدة التحليلية', opinion: 'رأي', investigation: 'تحقيق', special: 'خاصّ', study: 'دراسة' };
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };

if (!TOKEN) {
  console.log('لا يوجد TELEGRAM_BOT_TOKEN بعد؛ لا شيء يُرسل.');
  process.exit(0);
}

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const log = await query(`*[_id == "telegram-log"][0]{ ids }`);
const items = await query(
  `*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current)] | order(coalesce(publishedAt, _createdAt) desc)[0...80]{
    _id, title, excerpt, kind, section, breaking, featured, "slug": slug.current,
    "pub": coalesce(publishedAt, _createdAt), "credit": mainImage.credit, "hasImg": defined(mainImage.asset),
    "checked": count(history[status == "image-checked"]) > 0,
    "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0,
    "img": coalesce(mainImage.asset->url, feedImage)
  }`
);

if (!log) {
  await mutate([{ createIfNotExists: { _id: 'telegram-log', _type: 'automationLog', ids: items.map((a) => a._id) } }]);
  console.log(`أوّل تشغيل: سُجّلت ${items.length} مادّة قائمة دون إرسال.`);
  process.exit(0);
}

const seen = new Set(log.ids || []);
// قرار المالك (13 ديسمبر 2026): السرعة أوّلاً. يُنشر فوراً كلّ خبر صورته من المصدر نفسه (صورة الخبر الحقيقية).
// وحده الخبر الذي يحمل صورة بديلة (تعبيرية أو توضيحية أو أرشيفية) أو بلا صورة ينتظر مراجعة محرّر الصور،
// لأنّ فيسبوك وتيليغرام يحتفظان بالصورة الأولى. وأقصى انتظار 100 دقيقة.
const STANDIN = ['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'];
const ready = (a) => a.checked || a.team || (a.kind && a.kind !== 'news') || (a.hasImg && !STANDIN.includes(a.credit)) || Date.now() - Date.parse(a.pub) > 100 * 60 * 1000;
const unseen = items.filter((a) => !seen.has(a._id) && ready(a)).reverse();
// قرار المالك (11 ديسمبر 2026): كلّ ما يُنشر على الموقع يُرسل إلى تيليغرام.
// حتى 20 مادّة في الدورة (كلّ ربع ساعة)؛ ما يزيد ينتظر الدورة التالية.
const fresh = unseen.slice(0, 20);
const skipped = [];
const sent = [];

for (const a of fresh) {
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  const tag = a.breaking ? '🔴 عاجل' : (KIND_LABEL[a.kind] || SECTION_LABEL[a.section] || '');
  const short = a.excerpt ? (esc(a.excerpt).length > 130 ? esc(a.excerpt).slice(0, 130).replace(/\s+\S*$/, '') + '…' : esc(a.excerpt)) : '';
  const caption = [tag ? `<b>${tag}</b>` : '', `<b>${esc(a.title)}</b>`, short, `<a href="${url}">اقرأ على AXIOM+</a>`].filter(Boolean).join('\n\n');
  const method = a.img ? 'sendPhoto' : 'sendMessage';
  const body = a.img ? { chat_id: CHAT, photo: `${a.img}?w=1200`, caption, parse_mode: 'HTML' } : { chat_id: CHAT, text: caption, parse_mode: 'HTML' };
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) {
    console.error(`تعذّر إرسال ${a._id}: ${j.description}`);
    continue;
  }
  sent.push(a._id);
  await new Promise((res) => setTimeout(res, 3000));
}

if (sent.length || skipped.length) {
  const ids = [...sent, ...skipped, ...(log.ids || [])].slice(0, 600);
  await mutate([{ patch: { id: 'telegram-log', set: { ids } } }]);
}
console.log(`أُرسلت ${sent.length} مادّة إلى تيليغرام.`);
