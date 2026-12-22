// صور يطبع منفذها شعاره عليها في أقسام بعينها، لا في كلّ صوره (فلا يُمنع المنفذ كلّه).
// 22/12/2026 (الناشر: "صورة للزيدي عليها علامة آر تي"): صور RT العربية في قسمي التقارير المصوّرة (features)
// والصحافة (press) لقطات من شاشة القناة أو بطاقات مصمّمة عليها شعار RT؛ أمّا صور أخبارها العادية فنظيفة.
const STAMPED_SECTIONS = [
  { site: /(^|\.)(rtarabic\.com|arabic\.rt\.com)$/i, path: /^\/(features|press)\//i, img: /(^|\.)(russiatoday\.com|rtarabic\.com|rt\.com)$/i },
];
export function stampedBySource(sourceUrl, imageUrl) {
  if (!sourceUrl || !imageUrl) return false;
  try {
    const s = new URL(sourceUrl), i = new URL(imageUrl);
    return STAMPED_SECTIONS.some((r) => r.site.test(s.hostname) && r.path.test(s.pathname) && r.img.test(i.hostname));
  } catch { return false; }
}
