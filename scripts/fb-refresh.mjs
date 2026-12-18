// يحدّث معاينة فيسبوك/واتساب لكلّ رابط تغيّرت صورته أو عنوانه بعد النشر، حتى لا تبقى المعاينة القديمة أو الفارغة.
// يعمل كلّ ربع ساعة بعد حارس الصور: يطلب من فيسبوك إعادة قراءة الصفحة (scrape) فيأخذ الصورة الحالية.
import { query, mutate } from './lib.mjs';

const TOKEN = (process.env.META_PAGE_TOKEN || '').replace(/^\s*META_PAGE_TOKEN\s*=/, '').replace(/[\s"']/g, '');
const SITE = 'https://axiomplusmedia.com';
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };
if (!TOKEN) { console.log('لا رمز فيسبوك: تخطٍّ.'); process.exit(0); }

// نافذة ساعة (لا 25 دقيقة): تشغيل GitHub المجدول يتأخّر أحياناً؛ إعادة القراءة المكرّرة لا تضرّ.
const since = new Date(Date.now() - 60 * 60e3).toISOString();
let list = await query(`*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current) && (workflow == "published" || !defined(workflow)) && _updatedAt > $since && dateTime(_updatedAt) > dateTime(publishedAt) + 120] | order(_updatedAt desc)[0...40]{kind, "slug": slug.current}`, { since });
// 18/12/2026 (الناشر: "هذا يجب أن يفعله الموقع"): صورة المشاركة صارت من Sanity بصيغة JPEG؛ مرّة واحدة تُعاد قراءة كلّ روابط
// آخر 72 ساعة كي تتحدّث المعاينات العالقة دون أن يفعل القارئ شيئاً. العلامة في *[_id=="fb-refresh-state"][0].backfill.
const BACKFILL = 'og-sanity-jpeg-2026-12-18';
const st = await query(`*[_id == "fb-refresh-state"][0]{backfill}`);
if (st?.backfill !== BACKFILL) {
  const since72 = new Date(Date.now() - 72 * 3600e3).toISOString();
  const old = (await query(`*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current) && (workflow == "published" || !defined(workflow)) && publishedAt > $since72] | order(publishedAt desc)[0...150]{kind, "slug": slug.current}`, { since72 })) || [];
  const seen = new Set((list || []).map((a) => a.slug));
  list = [...(list || []), ...old.filter((a) => !seen.has(a.slug))];
  console.log(`إعادة قراءة شاملة لمرّة واحدة: ${list.length} رابطاً`);
}
let ok = 0, bad = 0;
for (const a of list || []) {
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  try {
    const r = await fetch(`https://graph.facebook.com/v25.0/?id=${encodeURIComponent(url)}&scrape=true&access_token=${TOKEN}`, { method: 'POST' });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    ok++;
    if (!j.image?.length) console.log('بلا صورة في المعاينة:', url);
  } catch (e) { bad++; console.log('تعذّر التحديث:', url, String(e.message).slice(0, 120)); if (/limit|too many|#4\b|#17\b|#32\b|#613\b/i.test(e.message)) { console.log('حدّ فيسبوك: يتوقّف الآن ويكمل في الدورة التالية.'); break; } }
}
console.log(`معاينات حُدّثت: ${ok}، تعذّرت: ${bad}`);
// تُسجَّل العلامة إن نجح معظمها، وإلّا تُعاد المحاولة في الدورة التالية.
if (st?.backfill !== BACKFILL && ok > 0 && ok >= bad) await mutate([{ createOrReplace: { _id: 'fb-refresh-state', _type: 'automationLog', backfill: BACKFILL, at: new Date().toISOString(), ok, bad } }]);
