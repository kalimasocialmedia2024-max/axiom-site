// قواعد مزامنة يوتيوب، منفصلة كي تُختبر بلا اتّصال.
const decode = (s = '') => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
export const norm = (t) => String(t || '').replace(/استمع عبر\s*AXIOM\+?/gi, '').replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[^\u0621-\u064Aa-z0-9]+/gi, ' ').trim();
export function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: e.match(/<yt:videoId>([^<]+)/)?.[1],
    title: decode(e.match(/<title>([^<]*)/)?.[1] || '').trim(),
    published: e.match(/<published>([^<]+)/)?.[1],
    description: decode(e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] || '').trim(),
  })).filter((v) => v.id && v.title);
}


// 21/12/2026: عناوين القناة تحمل وسوماً (#news) وكلمات مقطّعة لتجاوز فلترة يوتيوب ("خط. ر")، وما يراه القارئ
// على الموقع بإملاء كامل: تُحذف الوسوم وعبارات الإحالة، وتُوصل الكلمات المقطّعة.
export function cleanTitle(t) {
  return String(t || '')
    .replace(/([\u0621-\u064A])\u0640?\.\s+(?=[\u0621-\u064A])/g, '$1')
    .replace(/\|\s*\+?AXIOM\+?#?/gi, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/\baxiom\+/gi, ' ')
    .replace(/المقال(ة)? كامل(ة)? في صندوق الوصف/g, ' ')
    .replace(/\s(يلقي الضوء|ملخص من|ملخّص من).*$/, '')
    .replace(/\u0640/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-|،:]+|[\s\-|،:]+$/g, '')
    .trim();
}
// رابط مقالة الموقع في وصف الفيديو: عنوان المقالة أدقّ من عنوان القناة.
export function siteSlug(description) {
  const m = String(description || '').match(/axiomplusmedia\.com\/(?:news|analysis|opinion|investigations?|studies|special)\/([^\s/]+)/);
  if (!m) return '';
  try { return decodeURIComponent(m[1]); } catch { return ''; }
}

// 26/12/2026 (الناشر: فيديو تحليل عُرض مع الشورت): يوتيوب يفتح الشورت على /shorts/<id> مباشرة (200)،
// ويحوّل الفيديو العادي منه إلى /watch (3xx). الحكم من ردّ يوتيوب نفسه لا من مدّة أو عنوان.
export const ytKind = (status, location = '') => (status === 200 ? 'short' : status >= 300 && status < 400 && /\/watch\?/.test(location) ? 'video' : null);

// 26/12/2026 (الناشر: "فليُكتب تحليل | ..."، ثمّ: "الشورتات على حالها، فقط الفيديو"): عنوان الفيديو الطويل على الموقع
// عنوانه في القناة بعد تنظيفه، مسبوقاً بـ"تحليل | ". الشورت يبقى بعنوان المقالة المذكورة في وصفه.
export const ytSiteTitle = (t) => { const c = cleanTitle(t); return c ? `تحليل | ${c}` : ''; };

// 30/12/2026 (الناشر: "الوثائقيات قسم خاص"): الفيديو الطويل الذي يبدأ عنوانه في القناة بـ"وثائقيات" نوعه "documentary"،
// وعنوانه على الموقع عنوان الوثائقي نفسه بلا "وثائقيات AXIOM+ |" وبلا "تحليل |"، وتبقى كلمات الوسوم (#كوبا ← كوبا).
export const isDocumentary = (t) => /^\s*وثائقي(ات)?(?![\u0621-\u064A])/.test(String(t || ''));
export const ytDocTitle = (t) => String(t || '')
  .replace(/^\s*وثائقي(ات)?\s*(\+?axiom\+?)?\s*[|:،\-]?\s*/i, '')
  .replace(/#(\S+)/g, (_, w) => w.replace(/_/g, ' '))
  .replace(/\s+/g, ' ').trim();
export const ytSiteKind = (kind, t) => (kind === 'video' && isDocumentary(t) ? 'documentary' : kind);
