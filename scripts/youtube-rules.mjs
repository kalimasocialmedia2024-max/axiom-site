// قواعد مزامنة يوتيوب، منفصلة كي تُختبر بلا اتّصال.
const decode = (s = '') => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
export const norm = (t) => String(t || '').replace(/استمع عبر\s*AXIOM\+?/gi, '').replace(/[\u064B-\u0652ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[^\u0621-\u064Aa-z0-9]+/gi, ' ').trim();
export function parseFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: e.match(/<yt:videoId>([^<]+)/)?.[1],
    title: decode(e.match(/<title>([^<]*)/)?.[1] || '').trim(),
    published: e.match(/<published>([^<]+)/)?.[1],
    description: decode(e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] || '').trim(),
  })).filter((v) => v.id && v.title);
}

