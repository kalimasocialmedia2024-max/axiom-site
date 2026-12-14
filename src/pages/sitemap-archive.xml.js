// خريطة الأخبار المؤرشفة خارج Sanity، كي تبقى روابطها معروفة لمحرّكات البحث.
import { esc, xml } from '../lib/xml.js';

export async function GET({ locals }) {
  const bucket = locals?.runtime?.env?.ARCHIVE;
  const rows = [];
  let cursor;
  for (let i = 0; bucket && i < 100; i++) {
    const page = await bucket.list({ prefix: 'news/', cursor, include: ['customMetadata'] });
    for (const o of page.objects) {
      const slug = o.key.slice(5, -5);
      const lm = o.customMetadata?.publishedAt || o.uploaded?.toISOString?.() || '';
      rows.push(`<url><loc>${esc(`https://axiomplusmedia.com/news/${encodeURIComponent(slug)}/`)}</loc>${lm ? `<lastmod>${esc(new Date(lm).toISOString())}</lastmod>` : ''}<changefreq>yearly</changefreq><priority>0.4</priority></url>`);
    }
    if (!page.truncated) break;
    cursor = page.cursor;
  }
  return xml(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.join('\n')}
</urlset>`);
}
