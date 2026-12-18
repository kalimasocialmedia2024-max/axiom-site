// يحدّث معاينة فيسبوك/واتساب لكلّ رابط تغيّرت صورته أو عنوانه بعد النشر، حتى لا تبقى المعاينة القديمة أو الفارغة.
// يعمل كلّ ربع ساعة بعد حارس الصور: يطلب من فيسبوك إعادة قراءة الصفحة (scrape) فيأخذ الصورة الحالية.
import { query } from './lib.mjs';

const TOKEN = (process.env.META_PAGE_TOKEN || '').replace(/^\s*META_PAGE_TOKEN\s*=/, '').replace(/[\s"']/g, '');
const SITE = 'https://axiomplusmedia.com';
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };
if (!TOKEN) { console.log('لا رمز فيسبوك: تخطٍّ.'); process.exit(0); }

const since = new Date(Date.now() - 25 * 60e3).toISOString();
const list = await query(`*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current) && (workflow == "published" || !defined(workflow)) && _updatedAt > $since && dateTime(_updatedAt) > dateTime(publishedAt) + 120] | order(_updatedAt desc)[0...40]{kind, "slug": slug.current}`, { since });
let ok = 0, bad = 0;
for (const a of list || []) {
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  try {
    const r = await fetch(`https://graph.facebook.com/v25.0/?id=${encodeURIComponent(url)}&scrape=true&access_token=${TOKEN}`, { method: 'POST' });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    ok++;
    if (!j.image?.length) console.log('بلا صورة في المعاينة:', url);
  } catch (e) { bad++; console.log('تعذّر التحديث:', url, String(e.message).slice(0, 120)); }
}
console.log(`معاينات حُدّثت: ${ok}، تعذّرت: ${bad}`);
