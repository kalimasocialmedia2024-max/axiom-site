// 18/12/2026: مصادر محرّر المنوّعات والأخبار الغريبة: أيّها يعطي أخباراً كلّ يوم لخوادم GitHub؟
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const gn = (q, gl = 'LB') => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:1d')}&hl=ar&gl=${gl}&ceid=${gl}:ar`;
const S = [
  ['سكاي نيوز عربية منوّعات', gn('site:skynewsarabia.com/varieties')],
  ['سكاي نيوز عربية تكنولوجيا', gn('site:skynewsarabia.com/technology')],
  ['العربية منوّعات', gn('site:alarabiya.net/variety')],
  ['العربية منوّعات 2', gn('site:alarabiya.net/varieties')],
  ['الشرق الأوسط منوّعات', gn('site:aawsat.com منوعات')],
  ['الشرق الأوسط ثقافة وفنون', gn('site:aawsat.com ثقافة وفنون')],
  ['BBC عربي منوّعات', gn('site:bbc.com/arabic منوعات')],
  ['النهار منوّعات', gn('site:annahar.com منوعات')],
  ['RT منوّعات', gn('site:arabic.rt.com/varieties')],
  ['CNN بالعربية', gn('site:arabic.cnn.com')],
  ['الجزيرة منوّعات', gn('site:aljazeera.net/lifestyle')],
  ['العين الإخبارية منوّعات', gn('site:al-ain.com منوعات')],
  ['اليوم السابع فن', gn('site:youm7.com فن', 'EG')],
  ['مصراوي منوّعات', gn('site:masrawy.com منوعات', 'EG')],
  ['غرائب (بحث عامّ)', gn('غريب OR طريف OR غرائب')],
  ['اكتشاف أثري', gn('اكتشاف أثري')],
  ['ناسا والفضاء', gn('ناسا OR الفضاء OR كوكب')],
  ['Oddity Central', 'https://www.odditycentral.com/feed'],
  ['UPI Odd News', 'https://rss.upi.com/news/odd_news.rss'],
  ['Live Science', 'https://www.livescience.com/feeds/all'],
  ['ScienceAlert', 'https://www.sciencealert.com/feed'],
];
for (const [n, u] of S) {
  try { const t = await (await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })).text(); const items = t.match(/<item>[\s\S]*?<\/item>/g) || []; const titles = items.slice(0, 3).map((i) => (i.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/) || [])[1]).join(' | '); console.log(`${items.length >= 5 ? 'OK' : '--'}\t${n}\t${items.length}\t${titles.slice(0, 220)}\t${u}`); } catch (e) { console.log(`--\t${n}\tخطأ ${e.message}`); }
}
