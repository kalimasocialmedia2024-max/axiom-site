// قواعد "صيّاد الصور"، منفصلة كي تُختبر.
// 17/12/2026 (الناشر: "لا أريد البطاقة، أريد صورة تنتمي للخبر"): الخبر الذي بلا صورة يأخذ صورة الحدث نفسه
// من منفذ آخر نقل الحدث نفسه (من الأخبار الواردة)، لا صورة عامّة.
const STOP = new Set(['على', 'الى', 'إلى', 'الذي', 'التي', 'بعد', 'قبل', 'خلال', 'حول', 'بين', 'منذ', 'عند', 'عن', 'من', 'في', 'مع', 'دون', 'بشان', 'بشأن', 'اثر', 'إثر', 'لدى', 'ضد', 'هذا', 'هذه', 'ذلك', 'كان', 'قال', 'تقول', 'يقول', 'اليوم', 'جديد', 'جديدة']);
const stem = (w) => w.replace(/^(وال|بال|فال|لل|ال|و(?=..[^ ]))/, '').replace(/(ها|هم|ية|ي|ات|ة)$/, '');
export const words = (t) => [...new Set(String(t || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^ء-يa-z0-9 ]/gi, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 2))];
export function overlap(a, b) { const A = words(a), B = new Set(words(b)); const n = A.filter((w) => B.has(w)).length; return { n, r: n / Math.max(1, Math.min(A.length, B.size)) }; }
// حدث واحد: ثلاث كلمات مشتركة على الأقلّ، وثلث كلمات العنوان الأقصر.
export const sameStory = (a, b) => { const o = overlap(a, b); return o.n >= 3 && o.r >= 0.34; };
const BAD = /(logo|default|placeholder|no-?image|share-?image|social|banner|watermark|breaking|screenshot|thumbs_b_c|card|infograph|fallback)/i;
export function photoOk(u, badHosts = []) {
  if (!u) return false;
  try {
    const x = new URL(u); const h = x.hostname.toLowerCase();
    if (badHosts.some((d) => h === d || h.endsWith('.' + d))) return false;
    return !BAD.test(decodeURIComponent(x.pathname.split('/').pop() || ''));
  } catch { return false; }
}
export function bestMatch(title, pool, badHosts = []) {
  let best = null;
  for (const c of pool) {
    if (!photoOk(c.feedImage, badHosts) || !sameStory(title, c.title)) continue;
    const o = overlap(title, c.title);
    if (!best || o.n > best.n) best = { ...c, n: o.n };
  }
  return best;
}
