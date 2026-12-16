// يبحث عن خلاصات RSS العاملة لمواقع عربية مرشّحة: روابط <link rel=alternate> في الصفحة الرئيسية ثمّ المسارات الشائعة.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const SITES = [
  ['مصر', 'الأهرام', 'https://gate.ahram.org.eg'], ['مصر', 'المصري اليوم', 'https://www.almasryalyoum.com'], ['مصر', 'الشروق', 'https://www.shorouknews.com'], ['مصر', 'مصراوي', 'https://www.masrawy.com'], ['مصر', 'اليوم السابع', 'https://www.youm7.com'],
  ['السودان', 'سونا', 'https://suna-sd.net'], ['السودان', 'السوداني', 'https://www.alsudaninews.com'],
  ['السعودية', 'واس', 'https://www.spa.gov.sa'], ['السعودية', 'الرياض', 'https://www.alriyadh.com'], ['السعودية', 'عكاظ', 'https://www.okaz.com.sa'],
  ['الإمارات', 'وام', 'https://www.wam.ae'], ['الإمارات', 'الخليج', 'https://www.alkhaleej.ae'], ['الإمارات', 'البيان', 'https://www.albayan.ae'],
  ['قطر', 'قنا', 'https://www.qna.org.qa'], ['قطر', 'الشرق القطرية', 'https://al-sharq.com'], ['الكويت', 'كونا', 'https://www.kuna.net.kw'], ['الكويت', 'القبس', 'https://www.alqabas.com'],
  ['البحرين', 'بنا', 'https://www.bna.bh'], ['عُمان', 'العمانية', 'https://omannews.gov.om'], ['اليمن', 'سبأ', 'https://www.saba.ye'], ['اليمن', 'المصدر أونلاين', 'https://almasdaronline.com'],
  ['العراق', 'واع', 'https://www.ina.iq'], ['العراق', 'شفق نيوز', 'https://shafaq.com'], ['العراق', 'السومرية', 'https://www.alsumaria.tv'], ['العراق', 'رووداو', 'https://www.rudaw.net/arabic'],
  ['الأردن', 'بترا', 'https://petra.gov.jo'], ['الأردن', 'الغد', 'https://alghad.com'], ['الأردن', 'عمون', 'https://www.ammonnews.net'],
  ['فلسطين', 'وفا', 'https://www.wafa.ps'], ['فلسطين', 'عرب 48', 'https://www.arab48.com'], ['فلسطين', 'القدس العربي', 'https://www.alquds.co.uk'],
  ['المغرب', 'هسبريس', 'https://www.hespress.com'], ['المغرب', 'و.م.ع', 'https://www.mapexpress.ma/ar'], ['المغرب', 'اليوم 24', 'https://alyaoum24.com'],
  ['الجزائر', 'الخبر', 'https://www.elkhabar.com'], ['الجزائر', 'الشروق أونلاين', 'https://www.echoroukonline.com'], ['الجزائر', 'واج', 'https://www.aps.dz/ar'],
  ['تونس', 'وات', 'https://www.tap.info.tn/ar'], ['تونس', 'الشروق التونسية', 'https://www.alchourouk.com'], ['ليبيا', 'بوابة الوسط', 'https://alwasat.ly'], ['ليبيا', 'ليبيا الأحرار', 'https://libyaalahrar.net'],
  ['عربي', 'سكاي نيوز عربية', 'https://www.skynewsarabia.com'], ['عربي', 'العربية', 'https://www.alarabiya.net'], ['عربي', 'الجزيرة', 'https://www.aljazeera.net'], ['عربي', 'BBC عربي', 'https://www.bbc.com/arabic'], ['عربي', 'فرانس 24', 'https://www.france24.com/ar'], ['عربي', 'DW عربية', 'https://www.dw.com/ar'],
];
const PATHS = ['/feed', '/rss', '/rss.xml', '/feed/', '/rss/', '/feeds/rss', '/ar/rss', '/rssfeed', '/rss.aspx', '/index.xml', '/arc/outboundfeeds/rss/'];
const get = async (u) => { try { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(12000) }); return r.ok ? await r.text() : ''; } catch { return ''; } };
const isFeed = (t) => /<(rss|feed)[\s>]/i.test(t.slice(0, 3000)) && (t.match(/<(item|entry)[\s>]/gi) || []).length >= 3;
const latest = (t) => { const m = [...t.matchAll(/<(pubDate|updated|published|dc:date)>([^<]+)</gi)].map((x) => Date.parse(x[2])).filter(Boolean); return m.length ? new Date(Math.max(...m)).toISOString().slice(0, 16) : '?'; };
const out = [];
for (const [region, name, home] of SITES) {
  const html = await get(home);
  const cands = [...html.matchAll(/<link[^>]+type="application\/(?:rss|atom)\+xml"[^>]*>/gi)].map((m) => (m[0].match(/href="([^"]+)"/) || [])[1]).filter(Boolean).map((h) => new URL(h, home).href);
  for (const p of PATHS) cands.push(new URL(p, home.endsWith('/') ? home : home + '/').href.replace(/([^:])\/\//g, '$1/'), home.replace(/\/$/, '') + p);
  let found = null;
  for (const c of [...new Set(cands)]) { const t = await get(c); if (isFeed(t)) { found = { url: c, n: (t.match(/<(item|entry)[\s>]/gi) || []).length, last: latest(t), img: /<(media:content|media:thumbnail|enclosure)[^>]+(jpe?g|png|webp|image)/i.test(t) }; break; } }
  out.push(found ? `OK\t${region}\t${name}\t${found.url}\t${found.n}\t${found.last}\t${found.img ? 'صور' : '-'}` : `--\t${region}\t${name}\t${home}\t${html ? 'الصفحة تعمل' : 'الصفحة لا تفتح'}`);
  console.log(out[out.length - 1]);
}
