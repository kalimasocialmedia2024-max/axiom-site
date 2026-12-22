// قواعد "صيّاد الصور"، منفصلة كي تُختبر.
import { stampedBySource } from '../src/lib/image-stamp.js';
// 17/12/2026 (الناشر: "لا أريد البطاقة، أريد صورة تنتمي للخبر"): الخبر الذي بلا صورة يأخذ صورة الحدث نفسه
// من منفذ آخر نقل الحدث نفسه (من الأخبار الواردة)، لا صورة عامّة.
const STOP = new Set(['على', 'الى', 'إلى', 'الذي', 'التي', 'بعد', 'قبل', 'خلال', 'حول', 'بين', 'منذ', 'عند', 'عن', 'من', 'في', 'مع', 'دون', 'بشان', 'بشأن', 'اثر', 'إثر', 'لدى', 'ضد', 'هذا', 'هذه', 'ذلك', 'كان', 'قال', 'تقول', 'يقول', 'اليوم', 'جديد', 'جديدة']);
const stem = (w) => w.replace(/^(وال|بال|فال|لل|ال|و(?=..[^ ]))/, '').replace(/(ها|هم|ية|ي|ات|ة)$/, '');
export const words = (t) => [...new Set(String(t || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^ء-يa-z0-9 ]/gi, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 2))];
export function overlap(a, b) { const A = words(a), B = new Set(words(b)); const n = A.filter((w) => B.has(w)).length; return { n, r: n / Math.max(1, Math.min(A.length, B.size)) }; }
// كلمات عامّة لا تدلّ وحدها على حدث بعينه (دول، جهات، مقاييس): 17/12 طابقت "أدنى مستوى منذ أشهر" خبر النفط بخبر الأسهم،
// و"لبنان + الاتحاد الأوروبي" خبر البعثة بخبر الحوار الجمركي.
export const GENERIC = new Set(words('لبنان سوريا العراق ايران إيران اسرائيل إسرائيل الصين اليابان روسيا اوكرانيا أوكرانيا تركيا مصر السعودية الامارات قطر الكويت اليمن الجزائر المغرب تونس ليبيا السودان الاردن فلسطين غزة امريكا أميركا الأميركي الأمريكي الولايات المتحدة واشنطن بكين موسكو طهران بيروت دمشق الاتحاد الأوروبي اوروبا أوروبا الامم المتحدة وزير وزارة رئيس الرئيس الحكومة حكومة الجيش العسكرية الدولية دولي العالمي العالم عام اعلى أعلى ادنى أدنى مستوى أشهر اشهر شهر سنويا يرتفع ارتفاع تراجع يعلن اعلان مليار مليارات مليون ملايين الف ألف آلاف يورو دولار دولارات نسبة المئة بالمئة قياسية غرامة تتلقى يتلقى'));
// 18/12: "3 مليارات يورو" طابقت خبر الشريحة الأوكرانية بغرامة تيك توك (1.91 مليار يورو): المبالغ والعملات عامّة.
// حدث واحد: ثلاث كلمات مشتركة على الأقلّ، منها كلمتان خاصّتان بالحدث، وثلث كلمات العنوان الأقصر.
export const sameStory = (a, b) => { const o = overlap(a, b); if (o.n < 3 || o.r < 0.34) return false; const B = new Set(words(b)); return words(a).filter((w) => B.has(w) && !GENERIC.has(w)).length >= 2; };
const BAD = /(screen-?shot|capture|miniature|^AR-\d{8}-|-CS(-\d+)?\.|overlay|logo|default|placeholder|no-?image|share-?image|social|banner|watermark|breaking|screenshot|card|infograph|fallback)/i;
export function photoOk(u, badHosts = [], sourceUrl = '') {
  if (!u) return false;
  if (stampedBySource(sourceUrl, u)) return false;
  try {
    const x = new URL(u); const h = x.hostname.toLowerCase();
    if (badHosts.some((d) => h === d || h.endsWith('.' + d))) return false;
    // مسار يطبع شعار المنفذ على الصورة: overlay (هسبريس)، branded_arabic (BBC عربي)، 18/12/2026.
    return !BAD.test(decodeURIComponent(x.pathname.split('/').pop() || '')) && !/\/(overlay|branded_[a-z]+)\//i.test(x.pathname);
  } catch { return false; }
}
export function bestMatch(title, pool, badHosts = []) {
  let best = null;
  for (const c of pool) {
    if (!photoOk(c.feedImage, badHosts, c.sourceUrl) || !sameStory(title, c.title)) continue;
    const o = overlap(title, c.title);
    if (!best || o.n > best.n) best = { ...c, n: o.n };
  }
  return best;
}

// اعتماد الصورة باسم المنفذ الذي نشرها؛ خلاصات التجميع (مثل "الصين في الصحافة العربية") ليست منفذاً.
const HOSTS = { 'elbalad.news': 'صدى البلد', 'arageek.com': 'أراجيك', 'youm7.com': 'اليوم السابع', 'shorouknews.com': 'الشروق', 'masrawy.com': 'مصراوي', 'almasryalyoum.com': 'المصري اليوم', 'ahram.org.eg': 'الأهرام', 'yaffaps.com': 'وكالة يافا', 'shams.tv': 'شمس', 'alaraby.co.uk': 'العربي الجديد', 'aawsat.com': 'الشرق الأوسط', 'srpcdigital.com': 'الشرق الأوسط', 'skynewsarabia.com': 'سكاي نيوز عربية', 'aljazeera.net': 'الجزيرة', 'annahar.com': 'النهار' };
export function creditFor(source, url) {
  if (source && !/الصحافة|Google|أخبار جوجل/i.test(source)) return source;
  try { const h = new URL(url).hostname.replace(/^(www|media|cdn|static|i\d?)\./, ''); const k = Object.keys(HOSTS).find((d) => h === d || h.endsWith('.' + d)); return k ? HOSTS[k] : h; } catch { return source || ''; }
}
