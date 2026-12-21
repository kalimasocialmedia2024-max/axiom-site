// 21/12/2026: استخراج نصّ الخبر من صفحة المصدر وفكّ روابط Google News، مشترك بين جلب الأخبار وتعبئة النصوص.
import { plain, decode } from './lib.mjs';

export function ldBody(html) {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (o) => {
        if (!o || typeof o !== 'object') return '';
        if (typeof o.articleBody === 'string' && o.articleBody.length > 120) return o.articleBody;
        for (const v of Array.isArray(o) ? o : Object.values(o)) { const r = walk(v); if (r) return r; }
        return '';
      };
      const t = walk(JSON.parse(m[1].trim()));
      if (t) return plain(t, 6000);
    } catch {}
  }
  return '';
}

export function articleText(html) {
  const ld = ldBody(html);
  const viaP = articleTextP(html);
  if (ld.length > viaP.length) return ld;
  if (viaP) return viaP;
  // بديل أخير: نصّ مقسوم بأسطر <br> داخل جسم الخبر، ثمّ الوصف المختصر للصفحة.
  const body = html.match(/<div[^>]+(?:itemprop=["']articleBody["']|class=["'][^"']*(?:article|news|details|content|body|text)[^"']*["'])[^>]*>([\s\S]{200,20000}?)<\/div>/i)?.[1] || '';
  const viaBr = body.split(/<br\s*\/?>/i).map((x) => plain(x, 2000)).filter((t) => t.length >= 40).join('\n\n');
  if (viaBr.length > 120) return viaBr.slice(0, 6000);
  const og = html.match(/<meta[^>]+(?:property|name)=["'](?:og:description|description)["'][^>]*content=["']([^"']{120,})/i)?.[1];
  return og ? plain(decode(og), 2000) : '';
}

function articleTextP(html) {
  let h = html
    .replace(/<(script|style|noscript|svg|iframe|form|button|nav|header|footer|aside|figure)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const scope =
    h.match(/<article[\s\S]*?<\/article>/i)?.[0] ||
    h.match(/<div[^>]+(?:itemprop=["']articleBody["']|class=["'][^"']*(?:article-body|article__body|entry-content|post-content|story-body|news-body|article-content|field-body|details-body|post-body)[^"']*["'])[\s\S]*$/i)?.[0] ||
    h;
  const paras = [...scope.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/gi)]
    .map((m) => plain(m[1], 2000))
    .filter((t) => t.length >= 40 && !/(©|جميع الحقوق|اشترك|تابعونا|حمّل تطبيق|اقرأ أيضاً|اقرأ أيضا|Read more|Subscribe|cookies)/i.test(t));
  const seen = new Set();
  const out = paras.filter((t) => (seen.has(t) ? false : seen.add(t)));
  const text = out.join('\n\n');
  return text.length > 6000 ? text.slice(0, 6000).replace(/\s+\S*$/, '') + '…' : text;
}

export const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
export async function realLink(link) {
  const id = link.match(/\/articles\/([^?/#]+)/)?.[1];
  if (!id) return '';
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const page = await fetch(`https://news.google.com/articles/${id}?hl=ar&gl=LB&ceid=LB:ar`, { headers: { 'User-Agent': BROWSER }, signal: ctl.signal }).then((r) => r.text());
    const sg = page.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = page.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sg || !ts) return '';
    const inner = JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]);
    const body = 'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]]));
    const res = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
      method: 'POST',
      headers: { 'User-Agent': BROWSER, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body,
      signal: ctl.signal,
    }).then((r) => r.text());
    const part = res.split('\n\n')[1];
    const url = JSON.parse(JSON.parse(part)[0][2])[1];
    return /^https?:\/\//.test(url) && !/news\.google\./.test(url) ? url : '';
  } catch {
    return '';
  } finally {
    clearTimeout(t);
  }
}
