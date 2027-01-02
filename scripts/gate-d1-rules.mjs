// البوّابة الموازية على D1 (02/01/2027، المرحلة 4 من الانتقال): قواعد صافية قابلة للاختبار.
// تعيد بناء مدخلات البوّابة من نسخة الخبر في D1، وتقارن قرارها بقرار البوّابة الفعلي المسجّل في سجلّ الخبر.
import { gateReasons, confirmedBreaking, flatTags } from './gate-rules.mjs';

const blockText = (b) => (b?.children || []).map((c) => c.text || '').join('');
export const plainText = (body) => (Array.isArray(body) ? body.filter((b) => b?._type === 'block').map(blockText).join('\n') : '');

// آخر قرار للبوّابة في سجلّ الخبر: {status, at, note} أو null.
export function lastGateEntry(doc) {
  const h = Array.isArray(doc?.history) ? doc.history : [];
  for (let i = h.length - 1; i >= 0; i--) if (/^gate-(approved|held)$/.test(h[i]?.status || '')) return h[i];
  return null;
}

// نسخة D1 (data) + سطر الصورة من جدول assets ← الشكل الذي تتوقّعه gateReasons.
export function shadowInput(doc, asset = null) {
  const body = Array.isArray(doc.body) ? doc.body : [];
  const firstBlock = body.find((b) => b?._type === 'block');
  let meta = {};
  try { meta = asset?.data ? JSON.parse(asset.data) : {}; } catch { meta = {}; }
  return {
    _id: doc._id, title: doc.title || '', excerpt: doc.excerpt || '', section: doc.section, kind: doc.kind,
    breaking: !!doc.breaking, featured: !!doc.featured, slug: doc.slug?.current || '', desk: doc.publishedBy,
    source: doc.source, sourceUrl: doc.sourceUrl, feedImage: doc.feedImage || null,
    tagsN: flatTags(doc.tags).length, ref: doc.mainImage?.asset?._ref || null, credit: doc.mainImage?.credit || '',
    file: meta.originalFilename || '', w: asset?.w ?? null, lead: blockText(firstBlock),
  };
}

// قرار الظلّ: الأسباب نفسها التي تحسبها البوّابة قبل إصلاح الصور (الصورة المصلَحة محفوظة في النسخة أصلاً).
export function shadowVerdict(a, { recent = [], watch = [], incoming = [], badHosts = [], noHotlink = [] } = {}) {
  const reasons = a.kind === 'news' ? gateReasons(a, recent, badHosts, noHotlink) : [];
  if (a.breaking && !confirmedBreaking(a.title, watch, incoming)) reasons.push('عاجل: يقرّره مدير التحرير');
  if (a.featured) reasons.push('واجهة: يقرّرها مدير التحرير');
  return { verdict: reasons.length ? 'held' : 'approved', reasons };
}

// المقارنة: تطابق القرار (نشر/حجز). سبب lebanonGap لا يُحسب في الظلّ بعد، فالحجز بسببه وحده يُعلَّم "فجوة معروفة".
export function compareDecision(actualEntry, shadow) {
  const actual = actualEntry?.status === 'gate-approved' ? 'approved' : 'held';
  const note = String(actualEntry?.note || '');
  const knownGap = actual === 'held' && shadow.verdict === 'approved' && /لبنان/.test(note) && !/بلا صورة|مكرّر|وسوم|موجز|افتتاحية|جملة/.test(note);
  return { actual, shadow: shadow.verdict, match: actual === shadow.verdict, knownGap };
}
