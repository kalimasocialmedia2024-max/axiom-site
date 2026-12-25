// معاينة بطاقة المنشورات كما تُرسم فعلاً (خطوط الموقع وصورة الخبر الحقيقية) لمادّة منشورة، تُرفع ملفّاً في سير العمل.
// الاستعمال: node scripts/card-preview.mjs <slug>
import { query } from './lib.mjs';
import { renderCard, leadText } from './ig-card.mjs';
import { cardLabel } from './social-label.mjs';
import { copyFileSync, readFileSync } from 'node:fs';
const slug = process.argv[2];
const a = await query(`*[_type=="article" && slug.current==$s && !(_id in path("drafts.**"))][0]{title, excerpt, kind, section, "img": mainImage.asset->url, "lead": array::join(body[_type=="block"][0].children[].text, "")}`, { s: slug });
if (!a) throw new Error('لا مادّة بهذا الرابط: ' + slug);
const f = await renderCard({ img: `${a.img}?w=1200&fm=jpg&q=85`, label: cardLabel(a), title: a.title, lead: leadText(a.lead || a.excerpt) });
copyFileSync(f, 'card-preview.jpg');
console.log('رُسمت البطاقة: ' + a.title);
// تُرفع نسخة إلى مكتبة الصور كي تُفتح برابط (ملفّات سير العمل لا تُفتح من كلّ مكان).
const r = await fetch(`https://${process.env.SANITY_PROJECT_ID}.api.sanity.io/v2024-01-01/assets/images/${process.env.SANITY_DATASET || 'production'}?filename=card-preview-${slug}.jpg`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.SANITY_WRITE_TOKEN}`, 'Content-Type': 'image/jpeg' }, body: readFileSync('card-preview.jpg') });
const j = await r.json();
console.log('PREVIEW_URL ' + (j.document?.url || JSON.stringify(j).slice(0, 200)));
