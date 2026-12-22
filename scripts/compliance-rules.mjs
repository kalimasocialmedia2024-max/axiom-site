// قواعد التزام المحرّرين، منفصلة كي تُختبر. كلّ قاعدة تقابل خطأً وقع أو قراراً للناشر.
export const DESKS = {
  'lebanon-1': { name: 'محرّر المشرق', every: 1, min: 4, sections: ['local', 'regional'] },
  'lebanon-2': { name: 'محرّر الخليج ومصر', every: 1, min: 3, sections: ['regional', 'economy'] }, // 17/12: القرارات الاقتصادية للدولة في مصر والخليج من نطاقه      // 16/12: نشر خبراً لبنانياً (نفايات بيروت) وهو خارج نطاقه
  regional: { name: 'محرّر العالم والمغرب العربي', every: 1, min: 3, sections: ['regional', 'world-press'] },
  other: { name: 'محرّر الأقسام', every: 1, min: 4, sections: ['economy', 'health', 'sports'] },
  variety: { name: 'محرّر المنوّعات', every: 8, min: 3, sections: ['variety'] }, // 18/12: ثلاث دورات نهاراً
  'world-press': { name: 'محرّر الصحافة العالمية', every: 12, min: 0, sections: ['world-press'] }, // 22/12 (الناشر): الموجزان اليوميان، الإسرائيلي والعالمي
};
const STAND = ['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'];
const norm = (t) => String(t || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/[^ء-يa-z0-9 ]/gi, ' ').split(/\s+/).filter((w) => w.length > 2);
export function sameEvent(a, b) { const A = new Set(norm(a)), B = norm(b); if (!A.size || !B.length) return false; const inter = B.filter((w) => A.has(w)).length; return inter / Math.min(A.size, B.length) >= 0.7; }

// runs: آخر تقارير المكتب؛ stories: ما نشره في 24 ساعة {title, section, credit, url, publishedAt, featured}
export function checkDesk(desk, runs, stories, now = Date.now()) {
  const d = DESKS[desk], v = [];
  const last = runs.at(-1);
  const hourBeirut = (new Date(now).getUTCHours() + 2) % 24;
  if (hourBeirut >= 8 && hourBeirut <= 23) {
    const age = last ? (now - Date.parse(last.at)) / 3600e3 : 99;
    // 21/12 (الناشر: الزمهم بالتعليمات): المكتب الساعي يُحاسَب إن غاب أكثر من ساعة ونصف.
    if (age > (d.every === 1 ? 1.6 : d.every * 2.5)) v.push({ kind: 'missed-runs', detail: `آخر دورة قبل ${age.toFixed(1)} ساعة، والمفروض دورة كلّ ${d.every} ساعة` });
  }
  // 21/12: دورة نشرت أقلّ من الحدّ الأدنى في تعليماته.
  if (d.min && last && now - Date.parse(last.at) < 3 * 3600e3 && (last.published ?? 0) < d.min) v.push({ kind: 'under-quota', detail: `دورة ${last.at} أرسلت ${last.published ?? 0} والحدّ الأدنى ${d.min}` });
  for (const r of runs.filter((r) => now - Date.parse(r.at) < 24 * 3600e3)) {
    if (!/QUALITY:/.test(r.report || '')) v.push({ kind: 'no-quality-line', detail: `تقرير ${r.at} بلا سطر QUALITY` });
    if (desk !== 'photo' && !/\b[1-5]\b|الرتبة|تصنيف|درجة/.test(r.report || '')) v.push({ kind: 'no-scores', detail: `تقرير ${r.at} بلا درجات الأهمّية` });
  }
  if (d.sections) for (const s of stories) if (!d.sections.includes(s.section)) v.push({ kind: 'out-of-scope', url: s.url, detail: `نُشر في قسم ${s.section} وهو خارج نطاق ${d.name}` });
  for (const s of stories) if (badOpening(s.lead)) v.push({ kind: 'bad-opening', url: s.url, detail: `الخبر يبدأ بـ«${String(s.lead).split(/\s+/).slice(0, 4).join(' ')}…» لا بالواقعة` });
  const stand = stories.filter((s) => STAND.includes(s.credit)).length;
  // 17/12/2026 (الناشر: لا صور لا تنتمي إلى الخبر): شعار أو صورة معلم/مدينة من ويكيميديا أو صورة القسم الاحتياطية.
  const generic = stories.filter((s) => /^(ويكيميديا|wikimedia)/i.test((s.credit || '').trim()) || /^fallback-/i.test(s.file || '') || /(\.svg$|logo)/i.test(s.file || ''));
  for (const s of generic.slice(0, 5)) v.push({ kind: 'generic-image', detail: `${s.title}: صورة عامّة (${s.credit || s.file}) لا تنتمي إلى الخبر؛ المعالم وصور المدن ممنوعة، والشعار صورةً حقيقية في مكانه لا ملفّاً مسطّحاً`, url: s.url });
  if (stories.length >= 4 && stand / stories.length > 0.5) v.push({ kind: 'stand-in-heavy', detail: `${stand} من ${stories.length} بصورة بديلة: صورة المصدر أوّلاً` });
  return { desk, name: d.name, lastRun: last?.at || null, runs24: runs.filter((r) => now - Date.parse(r.at) < 24 * 3600e3).length, published24: stories.length, standIns: stand, violations: v };
}
// 16/12: الخبر يبدأ بالواقعة، لا بالسياق ولا باسم الوكالة ولا بالحشو.
export const BAD_OPEN = /^\s*(في ظل|في ظلّ|وسط|على وقع|في سياق|في إطار|بعد أن|أفاد|أفادت|ذكر|ذكرت|نقل|نقلت|قالت وكالة|قالت صحيفة|بحسب|حسب|وفقا|وفقاً|طبقا|في تطور|في تطوّر|في خطوة|في حدث|يذكر أن|يُذكر أن|تجدر الإشارة)/;
export const badOpening = (lead) => BAD_OPEN.test(String(lead || '').replace(/[\u064B-\u0652]/g, (c) => c === '\u0651' ? '' : c).replace(/[\u064B-\u0650\u0652]/g, ''));
// قواعد على مستوى الموقع: أكثر من خبر "في الواجهة"، وحدث واحد في أكثر من خبر.
// 21/12: عاجل مرّ عليه أكثر من 30 دقيقة دون نشر، ونصيب لبنان في آخر 3 ساعات نهاراً.
export function checkSite(stories, watch = [], now = Date.now()) {
  const v = [];
  for (const w of watch) if (!w.storyId && w.at && now - Date.parse(w.at) > 30 * 60e3) v.push({ kind: 'breaking-late', detail: `عاجل لم يُنشر منذ ${Math.round((now - Date.parse(w.at)) / 60e3)} دقيقة: «${w.title}». أوّل مكتب يعمل يرسله الآن، أيّاً كان صاحبه` });
  const h = (new Date(now).getUTCHours() + 2) % 24;
  const local3 = stories.filter((s) => s.section === 'local' && s.publishedAt && now - Date.parse(s.publishedAt) < 3 * 3600e3).length;
  if (h >= 10 && h <= 23 && local3 < 5) v.push({ kind: 'lebanon-behind', detail: `${local3} أخبار لبنانية فقط في آخر 3 ساعات، والمطلوب 10: مكتب لبنان 1 أوّلاً، وكلّ مكتب يرسل الخبر اللبناني الذي يجده` });
  const feat = stories.filter((s) => s.featured);
  if (feat.length > 1) v.push({ kind: 'featured-many', detail: `${feat.length} أخبار في الواجهة معاً، والمسموح واحد`, url: feat.map((s) => s.url).join(' ') });
  for (let i = 0; i < stories.length; i++) for (let j = i + 1; j < stories.length; j++)
    if (sameEvent(stories[i].title, stories[j].title)) v.push({ kind: 'duplicate', url: `${stories[i].url} ${stories[j].url}`, detail: `حدث واحد في خبرين: «${stories[i].title}» و«${stories[j].title}»` });
  return v;
}
