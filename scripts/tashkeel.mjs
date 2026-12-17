// تشكيل النصّ العربيّ قبل القراءة الآلية (Gemini)، منقول من النشرة الصوتية ليُستعمل في الريلز.
// إن غاب GEMINI_API_KEY يُعاد النصّ كما هو.
const MARKS = /[\u064B-\u0652\u0670\u0640]/g;
const norm = (t) => t.replace(MARKS, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const words = (t) => norm(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
async function tashkeelOne(key, p) {
  const prompt = 'شكّل الجملة العربية التالية تشكيلاً كاملاً صحيحاً نحوياً (الفتحة والضمة والكسرة والسكون والشدّة والتنوين) ليقرأها قارئ نشرة أخبار بالفصحى. قف على آخر كلّ جملة بالسكون مع إبقاء الشدّة على الحرف المشدّد (تَعِزّ لا تَعِزْ). اضبط أسماء الأعلام والأماكن العربية كما تُنطق في بلدها. لا تغيّر أي كلمة ولا تحذف ولا تضف شيئاً. أعد الجملة المشكَّلة فقط بلا أي شرح.\n\n' + p;
  let last = '';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let round = 0; round < 3; round++) {
    for (const model of ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest']) {
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          signal: AbortSignal.timeout(30000),
          headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0 } }),
        });
      } catch (e) { last = `${model} ${e.name}`; continue; }
      if (!r.ok) { last = `${model} ${r.status}`; continue; }
      const out = ((await r.json()).candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      const a = words(p), b = new Set(words(out));
      const kept = a.length ? a.filter((w) => b.has(w)).length / a.length : 0;
      if (out && kept >= 0.9 && out.length > p.length) return out;
      last = `${model} طابقت ${Math.round(kept * 100)}%`;
    }
    await sleep(4000 * (round + 1));
  }
  throw new Error(last);
}
// قاموس الأعلام والأماكن: يصحّح ما يخطئ فيه التشكيل الآليّ. كلّ خطأ يُرصد يُضاف هنا فلا يتكرّر.
// المفتاح بلا تشكيل، والقيمة كما تُقرأ. يُطبَّق على الكلمة وحدها أو مسبوقة بـ و/ف/ب/ل/ال.
export const NAMES = {
  'تعز': 'تَعِزّ', 'صنعاء': 'صَنْعاء', 'عدن': 'عَدَن', 'مأرب': 'مَأْرِب', 'الحديدة': 'الحُدَيْدَة', 'حضرموت': 'حَضْرَمَوْت',
  'الحوثي': 'الحُوثِيّ', 'الحوثيون': 'الحُوثِيُّون', 'الحوثيين': 'الحُوثِيِّين',
  'صور': 'صُور', 'صيدا': 'صَيْدا', 'بعلبك': 'بَعْلَبَكّ', 'الضاحية': 'الضّاحِيَة', 'الهرمل': 'الهِرْمِل', 'النبطية': 'النَّبَطِيَّة', 'طرابلس': 'طَرابُلُس', 'عكار': 'عَكّار',
  'هرمز': 'هُرْمُز', 'الدوحة': 'الدَّوْحَة', 'مسقط': 'مَسْقَط', 'الرياض': 'الرِّياض', 'طهران': 'طَهْران', 'دمشق': 'دِمَشْق', 'حلب': 'حَلَب', 'إدلب': 'إِدْلِب', 'غزة': 'غَزَّة',
  'اليونيفيل': 'اليُونِيفِيل', 'أكسيوم': 'أَكْسِيُوم', 'بلاس': 'بْلاس',
};
const strip = (w) => w.replace(/[\u064B-\u0652\u0670]/g, '');
export function fixNames(text) {
  return text.replace(/[\u0621-\u0652\u0670]+/g, (w) => {
    const b = strip(w);
    if (NAMES[b]) return NAMES[b];
    const m = b.match(/^(و|ف|ب|ل|وب|ول|فب)(.+)$/);
    if (m && NAMES[m[2]]) return m[1] + NAMES[m[2]];
    return w;
  });
}
export async function tashkeel(text) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fixNames(text);
  try { return fixNames(await tashkeelOne(key, text)); } catch (e) { console.log(`بلا تشكيل: ${e.message}`); return fixNames(text); }
}
