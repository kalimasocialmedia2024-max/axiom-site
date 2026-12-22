// ينشر كلّ مادّة جديدة على الموقع في قناة تيليغرام: الصورة والعنوان والمقدّمة والرابط.
// يحفظ ما نُشر في مستند "telegram-log" حتى لا يتكرّر شيء. في أوّل تشغيل يسجّل الموجود دون إرسال.
const bigImage = (u) => String(u).replace(/^http:\/\//, 'https://').replace(/(naharnet\.com\/images\/\d+\/)w\d+(\.\w+)/i, '$1original$2').replace(/-\d{2,4}x\d{2,4}(\.(jpe?g|png|webp))(\?|$)/i, '$1$3');
import { query, mutate } from './lib.mjs';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT || '@Axiomplus';
const SITE = 'https://axiomplusmedia.com';
const SECTION_LABEL = { local: 'محلّي', regional: 'إقليمي ودولي', economy: 'اقتصاد', health: 'صحّة', sports: 'رياضة', variety: 'منوّعات', 'world-press': 'الصحافة العالمية', asrar: 'أسرار AXIOM+' };
const KIND_LABEL = { analysis: 'الوحدة التحليلية', opinion: 'رأي', investigation: 'تحقيق', special: 'خاصّ', study: 'دراسة' };
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };

if (!TOKEN) {
  console.log('لا يوجد TELEGRAM_BOT_TOKEN بعد؛ لا شيء يُرسل.');
  process.exit(0);
}

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const log = await query(`*[_id == "telegram-log"][0]{ ids, lastRun }`);
const items = await query(
  `*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current) && (workflow == "published" || !defined(workflow))] | order(coalesce(publishedAt, _createdAt) desc)[0...80]{
    _id, title, excerpt, kind, section, breaking, featured, tags, "slug": slug.current,
    "pub": coalesce(publishedAt, _createdAt), "credit": mainImage.credit, "hasImg": defined(mainImage.asset),
    "checked": count(history[status == "image-checked"]) > 0,
    "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0,
    "ref": mainImage.asset._ref, "img": mainImage.asset->url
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
// 17/12/2026: لا محرّر صور بعد اليوم (قرار الناشر)؛ الخبر الذي له صورة يُنشر فوراً، والذي بلا صورة ينتظر 30 دقيقة ليجد له صيّاد الصور صورة.
// 22/12/2026 (الناشر حذف منشور إنستغرام للزيدي عليه شعار): لا تُنشر صورة خبر على المنصّات قبل أن يفحصها كاشف الشعارات
// (البوّابة أو كنّاس الشعارات يسجّلانها في logo-sweep-state.checked). وصورة المصدر المربوطة (feedImage) لا تُستعمل على المنصّات أبداً.
// الخبر الذي لم تُفحص صورته بعد 45 دقيقة يُنشر بلا صورة (منشور رابط).
const LS = (await query(`*[_id=="logo-sweep-state"][0]{checked, "bad": unresolved[].id}`)) || {};
const cleared = new Set(LS.checked || []), badLogo = new Set(LS.bad || []);
const digest = (a) => /^(israeli|world)-press-/.test(a.slug || '');
const logoOk = (a) => a.kind !== 'news' || a.team || digest(a) || (a.ref && cleared.has(a._id + ':' + a.ref) && !badLogo.has(a._id));
for (const a of items) if (a.img && !logoOk(a)) a.imgWait = true;
const ready = (a) => {
  const old = Date.now() - Date.parse(a.pub) > 45 * 60 * 1000;
  if (a.imgWait) { if (!old) return false; a.img = null; }
  return a.checked || a.team || (a.kind && a.kind !== 'news') || a.hasImg || Date.now() - Date.parse(a.pub) > 30 * 60 * 1000;
};
const unseen = items.filter((a) => !seen.has(a._id) && ready(a)).reverse();
// أسلوب النشر (14 ديسمبر 2026، بحسب ممارسات قنوات الأخبار):
// - تيليغرام يعرض الرسائل بترتيب زمني، والدفعات الكبيرة تُغرق القناة وتدفع المشتركين إلى كتم الإشعارات،
//   لذلك نرسل حتى 4 موادّ في الدورة (كلّ ربع ساعة)، الأهمّ أوّلاً.
// - الإشعار بصوت للعاجل والموادّ الأصلية والمميّزة فقط؛ الأخبار العادية صامتة، وكلّ شيء صامت ليلاً.
// - زرّ "اقرأ على AXIOM+" تحت كلّ رسالة، ووسم القسم للتنقّل داخل القناة.
// - الخبر الذي فاته الإرسال 3 ساعات لا يُرسل متأخّراً (يُسجَّل كأنّه أُرسل).
const HASH = { local: '#لبنان', regional: '#إقليمي_ودولي', economy: '#اقتصاد', health: '#صحة', sports: '#رياضة', variety: '#منوعات', 'world-press': '#الصحافة_العالمية', asrar: '#أسرار_AXIOM' };
const KHASH = { analysis: '#الوحدة_التحليلية', opinion: '#رأي', investigation: '#تحقيقات', special: '#خاص', study: '#دراسات' };
// وسوم المنصّات من وسوم الخبر (قائمة الوسوم الثابتة): مسافات تتحوّل إلى _ وتُحذف الرموز.
const toHash = (t) => '#' + String(t).trim().replace(/[\s\-–]+/g, '_').replace(/[^\p{L}\p{N}_]/gu, '');
const tagHashes = (a, n) => [...new Set((a.tags || []).filter(Boolean).map(toHash))].filter((h) => h.length > 2).slice(0, n);
// "أسرار AXIOM+" مادّة خاصّة بالفريق، تُعامل كالمحتوى الأصلي في الأولوية والتنبيه.
const original = (a) => (a.kind && a.kind !== 'news') || a.section === 'asrar';
const rank = (a) => (a.breaking ? 0 : original(a) || a.featured ? 1 : 2);
const STALE = 3 * 60 * 60 * 1000;
const stale = unseen.filter((a) => !a.breaking && !original(a) && Date.now() - Date.parse(a.pub) > STALE);
const queue = unseen.filter((a) => !stale.includes(a)).sort((x, y) => rank(x) - rank(y) || Date.parse(x.pub) - Date.parse(y.pub));
// GitHub يشغّل الدورة المجدولة كلّ ساعة إلى ساعتين ونصف فعلياً لا كلّ ربع ساعة، فتُحسب الحصّة من الوقت
// المنقضي منذ الدورة السابقة: نحو 16 موادّ لكلّ ساعة انقضت (بين 4 و30).
const sinceMin = log.lastRun ? (Date.now() - Date.parse(log.lastRun)) / 60000 : 15;
const CAP = Math.min(30, Math.max(4, Math.round(sinceMin / 3.75)));
const fresh = queue.slice(0, CAP);
const skipped = stale.map((a) => a._id);
const sent = [];
const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Beirut' }).format(new Date()));
const night = hour >= 23 || hour < 7;

for (const a of fresh) {
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  const tag = a.breaking ? '🔴 عاجل' : (KIND_LABEL[a.kind] || SECTION_LABEL[a.section] || '');
  const short = a.excerpt ? (esc(a.excerpt).length > 200 ? esc(a.excerpt).slice(0, 200).replace(/\s+\S*$/, '') + '…' : esc(a.excerpt)) : '';
  // تيليغرام: وسم القسم ووسمان من موضوع الخبر؛ الوسوم فيه عالمية وتُظهر الخبر في بحث القنوات العامة.
  const hash = [...new Set([KHASH[a.kind] || HASH[a.section], ...tagHashes(a, 2)].filter(Boolean))].join(' ');
  const caption = [tag ? `<b>${tag}</b>` : '', `<b>${esc(a.title)}</b>`, short, hash].filter(Boolean).join('\n\n');
  const silent = night || !(a.breaking || original(a) || a.featured);
  const extra = { parse_mode: 'HTML', disable_notification: silent, reply_markup: { inline_keyboard: [[{ text: 'اقرأ على AXIOM+', url }]] } };
  if (a.img && !a.img.includes('cdn.sanity.io')) a.img = bigImage(a.img);
  const method = a.img ? 'sendPhoto' : 'sendMessage';
  const body = a.img ? { chat_id: CHAT, photo: a.img.includes("cdn.sanity.io") ? `${a.img}?w=1200` : a.img, caption, ...extra } : { chat_id: CHAT, text: caption, ...extra };
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) {
    console.error(`تعذّر إرسال ${a._id}: ${j.description}`);
    continue;
  }
  sent.push(a._id);
  await new Promise((res) => setTimeout(res, 3000));
}

{
  const ids = [...sent, ...skipped, ...(log.ids || [])].slice(0, 600);
  await mutate([{ patch: { id: 'telegram-log', set: { ids, lastRun: new Date().toISOString() } } }]);
}
console.log(`أُرسلت ${sent.length} مادّة إلى تيليغرام.`);
