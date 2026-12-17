// قواعد راصد العواجل، منفصلة كي تُختبر. (17/12/2026، بطلب الناشر: "من سيتابع العواجل؟"؛ الفريق لا يُكلَّف بها.)
// العاجل = حدث كبير نقله 3 مصادر موثوقة مختلفة على الأقلّ خلال ساعة، لا مصدر واحد أبداً.
import { sameStory } from './image-hunt-rules.mjs';

export const NOT_NEWS = /الصحافة|رأي|أفكار|كووورة|الرياضية|سيدتي|ET بالعربي|فورين بوليسي|نيويورك تايمز|الغارديان/;
export const WIRES = ['الأناضول', 'وفا', 'واس', 'كونا', 'وام', 'بنا', 'سبأ', 'سانا', 'بترا', 'العمانية', 'تاس', 'وكالة الأنباء العراقية', 'وكالة الأنباء الجزائرية', 'وكالة تونس إفريقيا'];
const BIG = /(مقتل|قتلى|اغتيال|غارة|غارات|قصف|انفجار|زلزال|هجوم|استهداف|اشتباكات|صاروخ|صواريخ|مسيّر|مسير|وفاة|رحيل|استقال|انقلاب|حرب|وقف إطلاق النار|هدنة|يصوّت|يصوت|تبنّى|تبنى|عقوبات|إغلاق مضيق|تحطّم|تحطم|سقوط طائرة|إعدام|اقتحام|حظر تجوّل|حالة الطوارئ|توغّل|توغل|اجتياح)/;
// تصريح شخص أو جهة ("فلان: ...") ليس عاجلاً بذاته (17/12: التقط الراصد تصريحاً لمندوب سوريا).
const STATEMENT = /^[^:]{2,40}:/;
const MINOR = /(وقفة|تنديد|تندد|يندد|تدين|يدين|إدانة|ترحيب|يرحب|ترحب|تضامن|مباراة|الدوري|كأس|فنان|فيلم|مسلسل|أزياء|وصفة|برج|حظك)/;

export const isBig = (t) => BIG.test(t || '') && !MINOR.test(t || '') && !STATEMENT.test(clean(t));
export const clean = (t) => String(t || '').replace(/^\s*(عاجل|خبر عاجل|breaking)\s*[:|\-–—]\s*/i, '').trim();

// يعيد مجموعات الأحداث الكبيرة: [{title, sources[], ids[]}]
export function clusters(items, minSources = 3) {
  const pool = items.filter((a) => a.title && a.source && !NOT_NEWS.test(a.source) && a.section !== 'sports' && a.section !== 'variety');
  const used = new Set(), out = [];
  for (const a of pool) {
    if (used.has(a._id) || !isBig(a.title)) continue;
    const group = pool.filter((b) => b._id === a._id || (!used.has(b._id) && sameStory(clean(a.title), clean(b.title))));
    const sources = [...new Set(group.map((g) => g.source))];
    if (sources.length < minSources) continue;
    group.forEach((g) => used.add(g._id));
    const reps = group.filter((g) => isBig(g.title));
    const pick = [...reps].sort((x, y) => (WIRES.includes(y.source) ? 1 : 0) - (WIRES.includes(x.source) ? 1 : 0) || clean(x.title).length - clean(y.title).length)
      .find((g) => clean(g.title).length <= 120) || reps[0];
    out.push({ title: clean(pick.title), source: pick.source, sources, ids: group.map((g) => g._id) });
  }
  return out;
}
