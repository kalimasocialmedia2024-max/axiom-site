// فرز الطابور (17/12/2026، الناشر: "المحرّر تصله كمية أخبار في الطابور فيضيع بينها").
// قبل أن يفتح المحرّر الطابور: نجمع الأخبار التي تروي الحدث نفسه في بطاقة واحدة، ونحذف ما نشرناه،
// ونوزّع على المكاتب، ونرتّب بالأهمّية. فيرى المحرّر 15 حدثاً مرتّباً بدل 120 خبراً متكرّراً.
import { sameStory } from './image-hunt-rules.mjs';
import { isBig, NOT_NEWS } from './breaking-rules.mjs';

const R = (s) => new RegExp(s);
export const SCOPE = [
  ['lebanon-1', R('لبنان|اللبناني|بيروت|حزب الله|الجنوب اللبناني|اليونيفيل|سوري|دمشق|حلب|حمص|إدلب|السويداء|الأردن|الأردني|عمّان|العراق|العراقي|بغداد|البصرة|أربيل|كردستان|فلسطين|الفلسطيني|غزة|غزّة|الضفة|القدس|حماس|رام الله|جنين|الأونروا')],
  ['lebanon-2', R('السعودي|الرياض|جدة|الإمارات|الإماراتي|أبوظبي|دبي|قطر|القطري|الدوحة|الكويت|البحرين|سلطنة عمان|العُماني|العماني|مسقط|اليمن|اليمني|الحوثي|صنعاء|عدن|تعز|مأرب|حضرموت|البحر الأحمر|مصر|المصري|القاهرة|السيسي|السودان|السوداني|الخرطوم|الدعم السريع|الخليج')],
  ['regional', R('.')],
];
const AXIS = [
  [5, R('لبنان|اللبناني|بيروت|حزب الله|اليونيفيل')],
  [4, R('اليمن|الحوثي|صنعاء|السعودي|الرياض|إيران|الإيراني|طهران|هرمز|الخليج|الإمارات|قطر|الكويت|البحرين|عمان')],
  [3, R('واشنطن|ترامب|الأميركي|الأمريكي|الولايات المتحدة|البنتاغون|الصين|الصيني|بكين|شي جين|مصر|المصري|القاهرة')],
];
// 18/12/2026: المنوّعات والأخبار الغريبة لمحرّرها الخاصّ. خبر سياسي أو أمني جاء من خلاصة منوّعات
// (مثل "إطلاق نار قرب مسجد بإيران" من بحث "منوعات" في الشرق الأوسط) يعود إلى مكتب الأخبار.
const HARD = /(قتيل|قتلى|مقتل|مصاب|إطلاق نار|غارة|قصف|انفجار|هجوم|اشتباك|اعتقال|محكمة|إدانة|عقوبات|وزير|رئيس الوزراء|البرلمان|انتخابات)/;
// 18/12/2026: خلاصات "منوّعات" في بعض المصادر (اليوم السابع...) تحمل مباريات وأسعاراً: هذه لمكتب الأقسام لا للمنوّعات.
const NOT_VARIETY = /(مباراة|مباريات|الدوري|كأس|بطولة|منتخب|بث مباشر|دوري أبطال|الأهلي|الزمالك|بيراميدز|سعر|أسعار|الذهب|النفط|الدولار|البورصة|الأسهم|التضخم|الفائدة|الطقس|درجات الحرارة)/;
export const deskOf = (a) => {
  if (a.section === 'variety' && NOT_VARIETY.test(a.title || '')) return 'other';
  if (a.section === 'variety' && !HARD.test(a.title || '') && !isBig(a.title)) return 'variety';
  if (['economy', 'health', 'sports'].includes(a.section)) return 'other';
  return SCOPE.find(([, re]) => re.test(a.title || ''))[0];
};
// صفحات عامّة لا خبر فيها ("الشرق الأوسط: تغطية شاملة لأخبار اليوم").
const PAGE = /تغطية شاملة|آخر الأخبار والمستجدات|الصفحة الرئيسية|أخبار اليوم العربية والعالمية/;
// 18/12/2026: مصادر الرياضة والمنوّعات (كووورة، الرياضية، سيدتي، ET بالعربي) مستبعدة من رصد العاجل،
// لكنّها مادّة مكتبَي الأقسام والمنوّعات: لا تُستبعد من طابورهما. المجمّعات ومقالات الرأي تُستبعد دائماً.
const SECTION_DESK = ['sports', 'variety', 'economy', 'health'];
const usable = (a) => (SECTION_DESK.includes(a.section) ? !/الصحافة|رأي|أفكار/.test(a.source || '') : !NOT_NEWS.test(a.source || ''));
// الرياضة، والمصرية أوّلاً (الناشر 18/12/2026: من أكثر الأخبار قراءة).
const EGYPT_SPORT = /الأهلي|الزمالك|بيراميدز|الدوري المصري|كأس مصر|منتخب مصر|الفراعنة|محمد صلاح|مرموش|تريزيجيه/;
export const axisWeight = (t) => (AXIS.find(([, re]) => re.test(t || '')) || [2])[0];

export function buildQueues(incoming, published, now = Date.now(), size = 15) {
  const pool = incoming.filter((a) => a.title && !PAGE.test(a.title) && usable(a) && !published.some((p) => sameStory(a.title, p.title)));
  const used = new Set(), cards = [];
  for (const a of pool) {
    if (used.has(a._id)) continue;
    const group = pool.filter((b) => b._id === a._id || (!used.has(b._id) && sameStory(a.title, b.title)));
    group.forEach((g) => used.add(g._id));
    const best = [...group].sort((x, y) => (y.hasText ? 1 : 0) - (x.hasText ? 1 : 0) || (y.hasImage ? 1 : 0) - (x.hasImage ? 1 : 0))[0];
    const sources = [...new Set(group.map((g) => g.source))];
    const ageMin = (now - Math.max(...group.map((g) => Date.parse(g._createdAt)))) / 60e3;
    const desk = deskOf(best);
    const base = Math.min(sources.length, 5) + (best.hasText ? 1 : 0) + (ageMin < 60 ? 1 : 0);
    const score = desk === 'variety' ? base + (best.hasImage ? 1 : 0)
      : desk === 'other' ? base + (best.section === 'sports' ? 2 : 0) + (best.section === 'sports' && EGYPT_SPORT.test(best.title) ? 3 : 0)
      : base + axisWeight(best.title) + (isBig(best.title) ? 2 : 0);
    cards.push({ desk, section: best.section || null, title: best.title, ids: [best._id, ...group.filter((g) => g._id !== best._id).map((g) => g._id)].slice(0, 6), sources: sources.slice(0, 6), n: sources.length, score, hasText: !!best.hasText, hasImage: !!best.hasImage });
  }
  const out = {};
  for (const d of ['lebanon-1', 'lebanon-2', 'regional', 'other', 'variety']) out[d] = cards.filter((c) => c.desk === d).sort((x, y) => y.score - x.score).slice(0, size);
  // 24/12/2026 (الناشر: "لماذا الموقع لا ينشر في قسم صحة؟"): مكافأة الرياضة ملأت طابور مكتب الأقسام كلّه بالرياضة،
  // فلم تدخله الصحّة. لكلّ قسم حصّة مضمونة في الطابور: صحّة 4، اقتصاد 5، والباقي للرياضة ثمّ للأعلى نقاطاً.
  const other = cards.filter((c) => c.desk === 'other').sort((x, y) => y.score - x.score);
  const take = (sec, n) => other.filter((c) => c.section === sec).slice(0, n);
  const reserved = [...take('health', 4), ...take('economy', 5)];
  const rest = other.filter((c) => !reserved.includes(c)).slice(0, Math.max(0, size - reserved.length));
  out.other = [...reserved, ...rest].sort((x, y) => y.score - x.score);
  return out;
}
