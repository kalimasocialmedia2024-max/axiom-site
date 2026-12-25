// بوّابة ما قبل النشر (17/12/2026، الناشر: "الأخطاء ومعالجتها تكون في غرفة التحرير لا تظهر على الموقع"، و"ليس على حساب سرعة النشر").
// تبدأ في وضع المراقبة: تسجّل ما كانت ستوقفه دون أن توقف شيئاً.
import { badOpening, sameEvent } from './compliance-rules.mjs';
import { photoOk } from './image-hunt-rules.mjs';
import { deskOf } from './triage-rules.mjs';

const onHost = (u, list) => { try { const h = new URL(u).hostname.toLowerCase(); return list.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; } };
// noHotlink: منافذ مفتوحة لا تظهر صورها بالربط المباشر من موقعنا (17/12/2026): الخبر يحتاج نسخة مرفوعة.
// 22/12/2026: رابط صورة Sanity من معرّف الأصل، لفحص الشعارات المطبوعة.
export const assetUrl = (ref) => { const m = /^image-([a-f0-9]+)-(\d+x\d+)-(\w+)$/.exec(String(ref || '')); return m ? `https://cdn.sanity.io/images/9rw3viyf/production/${m[1]}-${m[2]}.${m[3]}` : null; };
export const isDigestSlug = (s) => /^(israeli|world)-press-/.test(s || '');
// 23/12/2026 (الناشر: "ألم تقل الصحافة العالمية ولا الإسرائيلية شيئاً عن لبنان؟"): موجز يُغفل لبنان
// وفي موادّ يومه من صحفه ما يخصّ لبنان يُحجز لمدير التحرير كي يُضاف إليه.
export const IL_SRC = ['هآرتس', 'تايمز أوف إسرائيل', 'جيروزاليم بوست', 'يديعوت أحرونوت', 'يسرائيل هيوم', 'معاريف', 'i24'];
export const WORLD_SRC = ['نيويورك تايمز', 'واشنطن بوست', 'الغارديان', 'لوموند', 'فايننشال تايمز', 'فورين بوليسي', 'فورين أفيرز', 'وول ستريت جورنال', 'الإيكونوميست', 'المونيتور', 'ساوث تشاينا مورنينغ بوست', 'بوليتيكو', 'تاس', 'دير شبيغل'];
export const LEB_RE = /لبنان|لبناني|بيروت|حزب الله|الليطاني|يونيفيل|Leban|Beirut|Hezbollah|Hizbullah|Liban|Beyrouth|Hezbollah|UNIFIL|Litani/i;
export function lebanonGap(a, bodyText = '', items = []) {
  const m = /^(israeli|world)-press-/.exec(a?.slug || '');
  if (!m || LEB_RE.test(bodyText || '')) return null;
  const list = m[1] === 'israeli' ? IL_SRC : WORLD_SRC;
  const hits = items.filter((x) => LEB_RE.test(x.title || '') && list.some((s) => String(x.source || '').startsWith(s)));
  if (!hits.length) return null;
  return 'الموجز أغفل لبنان، وفي صحفه اليوم ' + hits.length + ' مادّة عنه، منها: ' + hits.slice(0, 2).map((x) => x.source + ': ' + String(x.title).slice(0, 70)).join(' | ');
}
// 24/12/2026: صورة المصدر التي لم تُرفع منها نسخة ولا بديل لها: لا يُنشر الخبر بها.
export const NO_COPY_REASON = 'بلا صورة (تعذّر رفع نسخة من صورة المصدر)';
export const flatTags = (t) => (Array.isArray(t) ? t : t && typeof t === 'object' ? Object.values(t).flat() : []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
export const logoReason = (what) => ('شعار على الصورة' + (what ? ': ' + String(what).replace(/\s+/g, ' ').slice(0, 90) : '')).trim();
export function gateReasons(a, recent = [], badHosts = [], noHotlink = []) {
  const r = [];
  const file = a.file || '', credit = (a.credit || '').trim();
  if (!a.ref && !photoOk(a.feedImage, badHosts, a.sourceUrl)) r.push('بلا صورة');
  if (/^fallback-/i.test(file)) r.push('صورة القسم العامّة');
  if (/^(ويكيميديا|wikimedia)/i.test(credit) && !a.curated) r.push('صورة ويكيميديا عامّة');
  if (/\.svg$/i.test(file) || /(^|[-_ ])logo([-_. ]|$)/i.test(file)) r.push('شعار مسطّح');
  if (a.ref && a.w && a.w < 500) r.push(`صورة صغيرة (${a.w}px)`);
  if (!a.ref && a.feedImage && !photoOk(a.feedImage, badHosts, a.sourceUrl)) r.push('صورة مصدر من موقع مستبعد');
  if (!a.ref && a.feedImage && photoOk(a.feedImage, badHosts, a.sourceUrl) && onHost(a.feedImage, noHotlink)) r.push('صورة مصدر تحتاج نسخة مرفوعة');
  if (a.ref && a.feedImage && !photoOk(a.feedImage, badHosts, a.sourceUrl) && !/^(صورة|ارشيف|أرشيف|شعار)/.test(credit)) r.push('صورة بعلامة مائية (نسخة من مصدر مستبعد)');
  if (badOpening(a.lead)) r.push('افتتاحية ممنوعة');
  if (!a.lead || a.lead.length < 60) r.push('جملة أولى ناقصة');
  if (!a.excerpt) r.push('بلا موجز');
  if (!a.tagsN) r.push('بلا وسوم');
  // 21/12: موجز الصحافة الإسرائيلية يومي، وعنوانه يتكرّر بتغيّر التاريخ فقط: ليس مكرّراً.
  const dup = /^(israeli|world)-press-/.test(a.slug || '') ? null : recent.find((p) => p._id !== a._id && (sameEvent(a.title, p.title) || sameNamedEvent(a.title, p.title)));
  if (dup) r.push(`مكرّر: «${dup.title.slice(0, 60)}»`);
  if (a.desk && a.desk !== 'other' && ['lebanon-1', 'lebanon-2', 'regional'].includes(a.desk) && a.section !== 'economy') {
    const d = deskOf({ title: a.title, section: a.section });
    if (d !== a.desk && d !== 'regional') r.push(`خارج نطاق المكتب (${d})`);
  }
  return r;
}

// 21/12/2026: خبر عاجل يطابق حدثاً في رصد العاجل (breaking-watch) مؤكَّد: كلمتان مميّزتان مشتركتان على الأقلّ (اسم علم غالباً).
const STOP = new Set(['في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'بعد', 'قبل', 'عاجل', 'خبر', 'وفاة', 'رحيل', 'الفنان', 'الرئيس', 'وزير', 'قائد', 'السابق', 'السابقين', 'مصر', 'لبنان']);
const words = (t) => String(t || '').replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/[^\u0621-\u064Aa-z0-9 ]/gi, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/^ال/, ''));
// 21/12: رصد العاجل يحفظ الحدث ساعتين فقط؛ فالحدث مؤكَّد أيضاً إذا نقلته 3 مصادر مختلفة في الوارد خلال 6 ساعات.
export function confirmedBreaking(title, watch, incoming = []) {
  const A = new Set(words(title));
  if ((watch || []).some((w) => words(w).filter((x) => A.has(x)).length >= 2)) return true;
  const src = new Set((incoming || []).filter((i) => words(i.title).filter((x) => A.has(x)).length >= 3).map((i) => i.source));
  return src.size >= 3;
}
// 21/12: «رحيل المغني المصري محمد منير عن 72 عاماً» و«وفاة الفنان المصري محمد منير عن 72 عاماً» خبر واحد: نصف الكلمات المميّزة مشتركة، ومنها 3 على الأقلّ.
export function sameNamedEvent(a, b) {
  const A = new Set(words(a)), B = words(b);
  const inter = B.filter((x) => A.has(x)).length;
  return inter >= 3 && inter / Math.min(A.size, B.length || 1) >= 0.5;
}

// 25/12/2026 (الناشر: "ما هذا الخبر القديم على الموقع؟"): خبر القرار الاتهامي في انفجار المرفأ (منشور منذ 21/12)
// بقي محجوزاً 12 ساعة، ثمّ أفرج عنه مدير التحرير فظهر خبراً جديداً. المحجوز يُسحب إلى الوارد بلا انتظار
// إذا تجاوز حجزه 6 ساعات (لم يعد خبراً)، أو نُشر خبر عن الحدث نفسه بعد حجزه.
export const HELD_MAX_HOURS = 6;
export function heldVerdict(a, recent = [], nowMs = Date.now()) {
  const at = Date.parse(a?.heldAt || a?._createdAt || '');
  if (at && nowMs - at > HELD_MAX_HOURS * 3600e3) return `قديم: محجوز أكثر من ${HELD_MAX_HOURS} ساعات`;
  const dup = recent.find((p) => p._id !== a._id && (sameEvent(a.title, p.title) || sameNamedEvent(a.title, p.title)));
  return dup ? `مكرّر: «${dup.title.slice(0, 60)}»` : null;
}
