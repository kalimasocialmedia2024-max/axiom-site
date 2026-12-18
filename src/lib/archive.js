// أرشيف الأخبار المنقولة القديمة خارج Sanity، في مخزن Cloudflare R2 المربوط باسم ARCHIVE.
// الهدف: إبقاء عدد الوثائق في Sanity تحت سقف الخطّة المجانية، مع بقاء رابط كلّ خبر يعمل كما هو.
// لكلّ خبر يُحفظ ملفّان: news/<slug>.json (المادّة جاهزة للعرض) و raw/<id>.json (الوثيقة الأصلية كاملة لاسترجاعها عند الحاجة)،
// وتُحفظ صوره المرفوعة إلى Sanity في img/<asset>.jpg. الحذف من Sanity لا يجري هنا، بل في scripts/archive-prune.mjs بعد التحقّق.
import { query, ARTICLE, fix } from './sanity.js';

export const ARCHIVE_DAYS = 60;
const PER_CALL = 10; // حدّ آمن لعدد الطلبات الخارجية في الاستدعاء الواحد
const SITE = 'https://axiomplusmedia.com';

export const newsKey = (slug) => `news/${slug}.json`;
const isSanityImg = (u) => typeof u === 'string' && u.includes('cdn.sanity.io/images/');
const imgName = (u) => u.split('/').pop().split('?')[0].replace(/\.[a-z0-9]+$/i, '') + '.jpg';

// شرط الخبر القابل للأرشفة: خبر منقول (kind news) غير بارز، أقدم من 60 يوماً.
export const candidateFilter = (cut) =>
  `_type == "article" && kind == "news" && section != "asrar" && featured != true && defined(slug.current) && (workflow == "published" || !defined(workflow)) && !(_id in path("drafts.**")) && coalesce(publishedAt, _createdAt) < "${cut}"`;

export async function getArchived(env, slug) {
  const o = env?.ARCHIVE ? await env.ARCHIVE.get(newsKey(slug)) : null;
  return o ? o.json() : null;
}

async function copyImage(env, url) {
  const key = 'img/' + imgName(url);
  if (await env.ARCHIVE.head(key)) return `${SITE}/archive-img/${imgName(url)}`;
  const r = await fetch(`${url}?w=1600&fit=max&fm=jpg&q=82`);
  if (!r.ok) throw new Error(`image ${r.status}`);
  await env.ARCHIVE.put(key, r.body, { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' } });
  return `${SITE}/archive-img/${imgName(url)}`;
}

// ينسخ دفعة من الأخبار المؤهّلة غير المؤرشفة بعد. آمن للتكرار: ما نُسخ سابقاً يُتجاوز.
export async function runArchive(env, { days = ARCHIVE_DAYS, limit = PER_CALL } = {}) {
  const cap = Math.max(1, Math.min(PER_CALL, limit));
  if (!env?.ARCHIVE) return { error: 'no-archive-binding' };
  const cut = new Date(Date.now() - days * 86400e3).toISOString();
  const done = [], failed = [];
  let after = '';
  for (let page = 0; page < 20 && done.length < cap; page++) {
    const list = await query(`*[${candidateFilter(cut)} && _id > ${JSON.stringify(after)}] | order(_id asc)[0...50]{ _id, "slug": slug.current }`);
    if (!list?.length) break;
    after = list[list.length - 1]._id;
    for (const it of list) {
      if (done.length >= cap) break;
      if (await env.ARCHIVE.head(newsKey(it.slug))) continue;
      try {
        const got = await query(`*[_id == ${JSON.stringify(it._id)}][0]{ "raw": @, "a": @${ARTICLE} }`);
        const a = got?.a, raw = got?.raw;
        if (!a || !raw) throw new Error('missing');
        const imgs = [];
        if (isSanityImg(a.image?.url)) { a.image.url = await copyImage(env, a.image.url); imgs.push(a.image.url); }
        for (const b of a.body || []) if (isSanityImg(b.url)) { b.url = await copyImage(env, b.url); imgs.push(b.url); }
        const assets = [...JSON.stringify(raw).matchAll(/"_ref":"(image-[^"]+|file-[^"]+)"/g)].map((m) => m[1]);
        await env.ARCHIVE.put(`raw/${it._id}.json`, JSON.stringify(raw), { httpMetadata: { contentType: 'application/json' } });
        // يُكتب ملفّ العرض أخيراً: وجوده يعني أنّ الصور والنسخة الأصلية محفوظة.
        await env.ARCHIVE.put(newsKey(it.slug), JSON.stringify({ ...fix(a), archived: true, archivedAt: new Date().toISOString(), imgs, assets }), {
          httpMetadata: { contentType: 'application/json' },
          customMetadata: { id: it._id, publishedAt: a.publishedAt || '' },
        });
        done.push(it.slug);
      } catch (e) {
        failed.push({ slug: it.slug, error: String(e.message || e) });
      }
    }
  }
  return { archived: done.length, more: done.length >= cap, failed, slugs: done };
}
