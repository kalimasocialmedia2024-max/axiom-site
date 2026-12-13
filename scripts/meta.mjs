// ينشر كلّ مادّة جديدة على صفحة فيسبوك وحساب إنستغرام المربوط بها.
// يحتاج سرّاً واحداً: META_PAGE_TOKEN (رمز الصفحة الدائم). معرّف الصفحة وحساب إنستغرام يُستخرجان منه.
// يحفظ ما نُشر في مستند "meta-log"؛ في أوّل تشغيل يسجّل الموجود دون نشر.
import { query, mutate } from './lib.mjs';

// تنظيف الرمز: يزيل المسافات وأسطر النهاية وعلامات الاقتباس وبادئة "META_PAGE_TOKEN=" إن لُصقت خطأً.
const TOKEN = (process.env.META_PAGE_TOKEN || '').replace(/^\s*META_PAGE_TOKEN\s*=/, '').replace(/[\s"']/g, '');
const G = 'https://graph.facebook.com/v25.0';
const SITE = 'https://axiomplusmedia.com';
const SECTION_LABEL = { local: 'محلي', regional: 'إقليمي ودولي', economy: 'اقتصاد', health: 'صحة', sports: 'رياضة', variety: 'منوعات', 'world-press': 'الصحافة العالمية' };
const KIND_LABEL = { analysis: 'الوحدة التحليلية', opinion: 'رأي', investigation: 'تحقيق', special: 'خاصّ', study: 'دراسة' };
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };

if (!TOKEN) {
  console.log('لا يوجد META_PAGE_TOKEN بعد؛ لا شيء يُنشر.');
  process.exit(0);
}

async function api(path, params = {}, method = 'GET') {
  const u = new URL(`${G}/${path}`);
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const r = method === 'GET' ? await fetch(`${u}?${body}`) : await fetch(u, { method, body });
  const j = await r.json();
  if (j.error) throw new Error(`${path}: ${j.error.message}`);
  return j;
}

let page;
try {
  page = await api('me', { fields: 'id,name,instagram_business_account' });
} catch (e) {
  console.log(`رمز فيسبوك غير صالح، تُتخطّى خطوة فيسبوك: ${e.message}`);
  process.exit(0);
}
const igId = page.instagram_business_account?.id;
console.log(`الصفحة: ${page.name}${igId ? ' + إنستغرام' : ' (بلا إنستغرام مربوط)'}`);

const log = await query(`*[_id == "meta-log"][0]{ ids }`);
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
  await mutate([{ createIfNotExists: { _id: 'meta-log', _type: 'automationLog', ids: items.map((a) => a._id) } }]);
  console.log(`أوّل تشغيل: سُجّلت ${items.length} مادّة قائمة دون نشر.`);
  process.exit(0);
}

const seen = new Set(log.ids || []);
// قرار المالك (13 ديسمبر 2026): السرعة أوّلاً. يُنشر فوراً كلّ خبر صورته من المصدر نفسه (صورة الخبر الحقيقية).
// وحده الخبر الذي يحمل صورة بديلة (تعبيرية أو توضيحية أو أرشيفية) أو بلا صورة ينتظر مراجعة محرّر الصور،
// لأنّ فيسبوك وتيليغرام يحتفظان بالصورة الأولى. وأقصى انتظار 100 دقيقة.
const STANDIN = ['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'];
const ready = (a) => a.checked || a.team || (a.kind && a.kind !== 'news') || (a.hasImg && !STANDIN.includes(a.credit)) || Date.now() - Date.parse(a.pub) > 100 * 60 * 1000;
const unseen = items.filter((a) => !seen.has(a._id) && ready(a)).reverse();
// قرار المالك (11 ديسمبر 2026): كلّ ما يُنشر على الموقع يُنشر على فيسبوك.
// حتى 20 مادّة في الدورة (كلّ ربع ساعة)؛ ما يزيد ينتظر الدورة التالية.
const worth = (a) => a.breaking || a.featured || (a.kind && a.kind !== 'news');
const fresh = unseen.slice(0, 20);
// إنستغرام له حدّ يوميّ في Meta: المهمّ كلّه، وخبران عاديّان في الدورة.
const igOrdinary = new Set(fresh.filter((a) => !worth(a)).slice(-2).map((a) => a._id));
const toIg = (a) => worth(a) || igOrdinary.has(a._id);
const done = [];

for (const a of fresh) {
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  const tag = a.breaking ? '🔴 عاجل' : (KIND_LABEL[a.kind] || SECTION_LABEL[a.section] || '');
  const short = a.excerpt ? (a.excerpt.length > 130 ? a.excerpt.slice(0, 130).replace(/\s+\S*$/, '') + '…' : a.excerpt) : '';
  const text = [tag, a.title, short].filter(Boolean).join('\n\n');
  try {
    await api(`${page.id}/feed`, { message: text, link: url }, 'POST');
  } catch (e) {
    console.error(`فيسبوك ${a._id}: ${e.message}`);
  }
  if (igId && a.img && toIg(a)) {
    try {
      const caption = `${text}\n\nالخبر كاملاً على axiomplusmedia.com (الرابط في البايو)`.slice(0, 2100);
      const c = await api(`${igId}/media`, { image_url: a.img.includes('cdn.sanity.io') ? `${a.img}?w=1080&h=1080&fit=crop&fm=jpg` : a.img, caption }, 'POST');
      await new Promise((res) => setTimeout(res, 8000));
      await api(`${igId}/media_publish`, { creation_id: c.id }, 'POST');
    } catch (e) {
      console.error(`إنستغرام ${a._id}: ${e.message}`);
    }
  }
  done.push(a._id);
  await new Promise((res) => setTimeout(res, 3000));
}

if (done.length) {
  await mutate([{ patch: { id: 'meta-log', set: { ids: [...done, ...(log.ids || [])].slice(0, 600) } } }]);
}
console.log(`نُشرت ${done.length} مادّة على فيسبوك/إنستغرام.`);
