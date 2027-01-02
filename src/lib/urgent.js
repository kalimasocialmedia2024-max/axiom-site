// 02/01/2027: عناصر "عاجل" المشتركة بين شريط العاجل ورأس الصفحة (القائمة الجديدة على الحاسوب).
// (17/12/2026، الناشر): أخبارنا المعلَّمة عاجلاً خلال ساعتين، وما رصده راصد العواجل ويبقى ساعتين، والنصّ اليدويّ.
import { articleUrl } from './config.js';
export function urgentItems(data, nowMs = Date.now()) {
  const twoH = nowMs - 2 * 3600 * 1000;
  const ours = data.articles.filter((a) => a.breaking && (data.sample || Date.parse(a.publishedAt) > twoH)).slice(0, 4);
  const watch = (data.watch || []).filter((w) => Date.parse(w.at) > twoH && !ours.some((a) => a.slug === w.slug));
  const manual = data.settings?.breakingText;
  return [
    ...(manual ? [{ text: manual }] : []),
    ...ours.map((a) => ({ text: a.title, href: articleUrl(a) })),
    ...watch.map((w) => ({ text: w.title /* 18/12/2026 (الناشر): العاجل بلا ذكر مصدره */, href: w.slug ? articleUrl({ kind: w.kind || 'news', slug: w.slug }) : null })),
  ].slice(0, 5);
}
// حين لا عاجل: أحدث العناوين البارزة، كي لا يبقى الرأس فارغاً.
export function headlineItems(data, n = 5) {
  const feat = data.articles.filter((a) => a.kind === 'news' && a.featured).slice(0, n);
  return (feat.length >= 2 ? feat : data.articles.filter((a) => a.kind === 'news').slice(0, n)).map((a) => ({ text: a.title, href: articleUrl(a) }));
}
