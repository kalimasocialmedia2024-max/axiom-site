// خلاصة RSS لآخر الموادّ.
import { getData } from '../lib/sanity.js';
import { SITE, articleUrl, sectionTitle } from '../lib/config.js';
import { esc } from '../lib/xml.js';

// 01/01/2027 (الناشر: "ليبانون دايلي يأخذ من النهر لبقية أقسامه"): خلاصات بحسب القسم، ليقرأ الرافد من AXIOM+
// العربي والعالمي دون لبنان: /rss.xml?exclude=local أو /rss.xml?section=regional,world-press
export const rssFilter = (articles, params) => {
  const list = (k) => (params.get(k) || '').split(',').map((x) => x.trim()).filter(Boolean);
  const only = list('section'), skip = list('exclude'), kinds = list('kind');
  return articles.filter((a) => (!only.length || only.includes(a.section)) && !skip.includes(a.section) && (!kinds.length || kinds.includes(a.kind || 'news')));
};

export async function GET({ url }) {
  const d = await getData();
  const items = rssFilter(d.articles, url.searchParams).slice(0, 50);
  const u = (p) => new URL(p, SITE.url).href;
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
<title>${esc(SITE.name)}</title>
<link>${SITE.url}/</link>
<description>${esc(SITE.description)}</description>
<language>ar</language>
<atom:link href="${SITE.url}/rss.xml" rel="self" type="application/rss+xml"/>
${items.map((a) => `<item>
<title>${esc(a.title)}</title>
<link>${esc(u(articleUrl(a)))}</link>
<guid isPermaLink="true">${esc(u(articleUrl(a)))}</guid>
<pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>
${a.section ? `<category>${esc(sectionTitle(a.section))}</category>` : ''}
${(a.tags || []).map((t) => `<category>${esc(t)}</category>`).join('')}
${a.excerpt ? `<description>${esc(a.excerpt)}</description>` : ''}
${a.image?.url ? `<media:content url="${esc(a.image.url)}" medium="image"/>` : ''}
</item>`).join('\n')}
</channel>
</rss>`;
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
