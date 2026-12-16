// المواقع التي لا تعطي خلاصة لخوادم GitHub: هل تغطّيها خلاصة أخبار غوغل حسب الموقع؟
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const S = [['مصر','اليوم السابع','youm7.com','EG'],['مصر','الشروق','shorouknews.com','EG'],['مصر','مصراوي','masrawy.com','EG'],['مصر','الأهرام','ahram.org.eg','EG'],['مصر','المصري اليوم','almasryalyoum.com','EG'],
['السعودية','واس','spa.gov.sa','SA'],['السعودية','عكاظ','okaz.com.sa','SA'],['الإمارات','وام','wam.ae','AE'],['الإمارات','البيان','albayan.ae','AE'],['قطر','قنا','qna.org.qa','QA'],['الكويت','كونا','kuna.net.kw','KW'],['الكويت','القبس','alqabas.com','KW'],['البحرين','بنا','bna.bh','BH'],['عُمان','العمانية','omannews.gov.om','OM'],
['اليمن','سبأ','saba.ye','YE'],['العراق','شفق نيوز','shafaq.com','IQ'],['العراق','السومرية','alsumaria.tv','IQ'],['العراق','واع','ina.iq','IQ'],['الأردن','عمون','ammonnews.net','JO'],['الأردن','بترا','petra.gov.jo','JO'],['فلسطين','وفا','wafa.ps','PS'],
['الجزائر','واج','aps.dz','DZ'],['تونس','وات','tap.info.tn','TN'],['ليبيا','بوابة الوسط','alwasat.ly','LY'],['السودان','سونا','suna-sd.net','SD'],['عربي','العربية','alarabiya.net','SA'],['عربي','DW عربية','dw.com/ar','DE']];
for (const [r, n, site, gl] of S) {
  const u = `https://news.google.com/rss/search?q=${encodeURIComponent('site:' + site + ' when:1d')}&hl=ar&gl=${gl}&ceid=${gl}:ar`;
  try { const t = await (await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) })).text(); const n2 = (t.match(/<item>/g) || []).length; console.log(`${n2 >= 5 ? 'OK' : '--'}\t${r}\t${n}\t${n2} خبراً في 24 ساعة\t${u}`); } catch (e) { console.log(`--\t${r}\t${n}\tخطأ`); }
}
