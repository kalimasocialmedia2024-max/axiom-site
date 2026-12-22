// 22/12/2026 (Search Console: روابط أخبار محذوفة أو مكرّرة تعيد 404):
// أقرب خبر منشور لرابط قديم، بالكلمات المشتركة في الرابط. لا يُعاد التوجيه إلّا بتطابق واضح.
const STOP = new Set(['news', 'with', 'from', 'after', 'over', 'into', 'about', 'says', 'said', 'amid', 'calls', 'call']);
export function slugWords(slug) {
  return String(slug || '').toLowerCase().split(/[-_\s]+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !STOP.has(w));
}
export function bestSlug(slug, candidates) {
  const a = new Set(slugWords(slug)); if (a.size < 2) return null;
  let best = null, score = 0;
  for (const c of candidates || []) {
    if (!c?.slug || c.slug === slug) continue;
    const b = new Set(slugWords(c.slug)); if (!b.size) continue;
    let n = 0; for (const w of a) if (b.has(w)) n++;
    const s = n / Math.max(a.size, b.size);
    if (n >= 2 && s >= 0.5 && s > score) { best = c; score = s; }
  }
  return best;
}
// اسم كاتب أو رابط مكتوب بمسافات أو أحرف كبيرة: "Imad Salam" → "imad-salam"
export const normSlug = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/-+/g, '-');
