// نشر خبر واحد بعينه على إنستغرام ببطاقة القالب المعتمد (للتجربة أو لإعادة النشر اليدوي من سير عمل يدويّ).
// المدخل: SLUG. لا يمسّ فيسبوك ولا سجلّ النشر الآلي.
import { query } from './lib.mjs';
import { readFileSync } from 'node:fs';
import { renderCard, leadText } from './ig-card.mjs';
import { cardLabel, SECTION_LABEL } from './social-label.mjs';
const TOKEN = (process.env.META_PAGE_TOKEN || '').replace(/^\s*META_PAGE_TOKEN\s*=/, '').replace(/[\s"']/g, '');
const G = 'https://graph.facebook.com/v25.0';
async function api(path, params = {}, method = 'GET') {
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const r = method === 'GET' ? await fetch(`${G}/${path}?${body}`) : await fetch(`${G}/${path}`, { method, body });
  const u = r.headers.get('x-app-usage') || r.headers.get('x-business-use-case-usage'); if (u) console.log('usage', path.split('/').pop(), u);
  const j = await r.json(); if (j.error) throw new Error(`${path}: ${j.error.message} ${JSON.stringify(j.error)}`); return j;
}
const slug = process.env.SLUG;
const a = await query(`*[_type=="article" && slug.current==$slug && !(_id in path("drafts.**"))][0]{title, excerpt, kind, section, tags, "img": coalesce(mainImage.asset->url, feedImage), "lead": array::join(body[_type == "block"][0].children[].text, "")}`, { slug });
if (!a?.img) throw new Error('الخبر غير موجود أو بلا صورة');
const page = await api('me', { fields: 'id,instagram_business_account' });
const igId = page.instagram_business_account.id;
const img = a.img.includes('cdn.sanity.io') ? `${a.img}?w=1200&fm=jpg&q=85` : a.img;
const file = await renderCard({ img, label: cardLabel(a), title: a.title, lead: leadText(a.lead || a.excerpt) });
const fd = new FormData();
fd.append('source', new Blob([readFileSync(file)], { type: 'image/jpeg' }), 'card.jpg');
fd.append('published', 'false'); fd.append('access_token', TOKEN);
const up = await (await fetch(`${G}/${page.id}/photos`, { method: 'POST', body: fd })).json();
if (up.error) throw new Error(up.error.message);
const info = await api(up.id, { fields: 'images' });
const url = info.images.sort((x, y) => y.width - x.width)[0].source;
const toHash = (t) => '#' + String(t).trim().replace(/[\s\-–]+/g, '_').replace(/[^\p{L}\p{N}_]/gu, '');
const tags = [...new Set([SECTION_LABEL[a.section], ...(a.tags || [])].filter(Boolean).map(toHash))].slice(0, 6).join(' ');
const short = a.excerpt ? (a.excerpt.length > 220 ? a.excerpt.slice(0, 220).replace(/\s+\S*$/, '') + '…' : a.excerpt) : '';
const caption = `${a.title}\n\n${short}\n\nالخبر كاملاً على axiomplusmedia.com (الرابط في الصفحة)\n\n${tags}`.slice(0, 2100);
const c = await api(`${igId}/media`, { image_url: url, caption }, 'POST');
// ننتظر جاهزية الحاوية بدل انتظار ثابت: "Application request limit reached" تأتي غالباً من نشر حاوية لم تجهز.
for (let i = 0; i < 20; i++) {
  const st = await api(c.id, { fields: 'status_code,status' });
  console.log('حالة الحاوية', st.status_code, st.status || '');
  if (st.status_code === 'FINISHED') break;
  if (st.status_code === 'ERROR') throw new Error(`رفض إنستغرام الصورة: ${st.status}`);
  await new Promise((r) => setTimeout(r, 6000));
}
console.log('حدّ النشر', JSON.stringify(await api(`${igId}/content_publishing_limit`, { fields: 'config,quota_usage' }).catch((e) => e.message)));
console.log('رابط البطاقة', url.slice(0, 120));
// محاولة واحدة فقط: إنستغرام قد يردّ بخطأ وقد نُشر المنشور فعلاً، فتُسأل الحاوية عن حالتها ولا يُعاد النشر.
let pub;
try { pub = await api(`${igId}/media_publish`, { creation_id: c.id }, 'POST'); }
catch (e) {
  const st = await api(c.id, { fields: 'status_code' }).catch(() => ({}));
  if (st.status_code !== 'PUBLISHED') { try { await api(up.id, {}, 'DELETE'); } catch {} throw e; }
  pub = { id: c.id }; console.log('ردّ إنستغرام بخطأ لكنّ المنشور نُشر فعلاً.');
}
try { await api(up.id, {}, 'DELETE'); } catch {}
const pl = await api(pub.id, { fields: 'permalink' }).catch(() => ({}));
console.log(`نُشر على إنستغرام: ${pl.permalink || pub.id}`);
