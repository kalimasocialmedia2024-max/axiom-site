// قواعد الاستثناء الآلي لنطاقات الصور. منفصلة كي تُختبر (tests/rules.test.mjs).
// خطأ 16/12: صورة واحدة من النهار فشلت فعُدّت في كلّ دورة (كلّ ربع ساعة) حتى بلغت 3، فاستُثني النهار كلّه خلافاً لقرار الناشر.
// القاعدة الآن: تُعدّ الصور المختلفة لا الدورات، ولا يُستثنى نطاق إلّا إذا فشلت 5 صور مختلفة منه على الأقلّ وكانت أغلب صوره (60%) فاشلة.
// والنطاقات التي قرّر الناشر السماح بها لا تُستثنى آلياً أبداً.
export const PROTECTED = ['annahar.com', 'alaraby.co.uk', 'aljazeera.net', 'skynewsarabia.com', 'aawsat.com', 'albayan.ae'];
export const MIN_BAD = 5, MIN_RATIO = 0.6;
const under = (h, d) => h === d || h.endsWith('.' + d);
export function decideExclusions(hosts, excluded = []) {
  return Object.entries(hosts)
    .filter(([h, s]) => h && !h.includes('sanity.io') && !h.includes('axiomplusmedia'))
    .filter(([h]) => !PROTECTED.some((d) => under(h, d)) && !excluded.some((d) => under(h, d)))
    .filter(([, s]) => { const bad = (s.bad || []).length, ok = s.ok || 0; return bad >= MIN_BAD && bad / (bad + ok) >= MIN_RATIO; })
    .map(([h]) => h);
}
const hash = (u) => { let x = 5381; for (const c of String(u)) x = ((x * 33) ^ c.charCodeAt(0)) >>> 0; return x.toString(36); };
// يدمج حصيلة دورة في السجلّ: الصور الفاشلة مجموعة بلا تكرار، والناجحة عدد صور مختلفة.
export function mergeHosts(prev, run) {
  const out = {};
  for (const [h, s] of Object.entries(prev)) out[h] = { bad: [...new Set(s.bad || [])], okSet: new Set(s.okList || []) };
  for (const [h, s] of Object.entries(run)) {
    const o = (out[h] ||= { bad: [], okSet: new Set() });
    o.bad = [...new Set([...o.bad, ...s.bad])].slice(-40);
    for (const u of s.ok) o.okSet.add(hash(u));
  }
  return Object.fromEntries(Object.entries(out).map(([h, o]) => { const okList = [...o.okSet].slice(-200); return [h, { bad: o.bad, okList, ok: okList.length }]; }));
}
