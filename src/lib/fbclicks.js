// 25/12/2026 (الناشر: "نفذ"، مرحلة القياس قبل أيّ تخفيف للنشر على فيسبوك): عدّ النقرات القادمة من منشورات
// فيسبوك. الرابط يحمل utm_source=fb وutm_content=نوع المنشور (photo، card، link)، فيُسجَّل في D1 (جدول fb_clicks)
// يوماً ومساراً ونوعاً. زاحف فيسبوك والروبوتات لا تُعدّ. لا يؤخّر الصفحة: الكتابة بعد إرسال الردّ.
const BOT = /bot|crawl|spider|facebookexternalhit|facebookcatalog|meta-externalagent|preview|slurp|headless/i;
const TYPES = new Set(['photo', 'card', 'link']);
export function fbClick(url, ua = '', method = 'GET') {
  if (method !== 'GET' || BOT.test(ua || '')) return null;
  let u; try { u = new URL(url); } catch { return null; }
  if (u.searchParams.get('utm_source') !== 'fb') return null;
  const t = u.searchParams.get('utm_content');
  return { day: new Date().toISOString().slice(0, 10), path: decodeURIComponent(u.pathname).slice(0, 300), kind: TYPES.has(t) ? t : 'other' };
}
export const FB_CLICK_SQL = `INSERT INTO fb_clicks(day,path,kind,n) VALUES(?,?,?,1) ON CONFLICT(day,path,kind) DO UPDATE SET n=n+1`;
