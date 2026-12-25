// معاينة بطاقة المنشورات كما تُرسم فعلاً (خطوط الموقع وصورة الخبر الحقيقية) لمادّة منشورة، تُرفع ملفّاً في سير العمل.
// الاستعمال: node scripts/card-preview.mjs <slug>
import { query } from './lib.mjs';
import { renderCard, leadText } from './ig-card.mjs';
import { cardLabel } from './social-label.mjs';
import { copyFileSync } from 'node:fs';
const slug = process.argv[2];
const a = await query(`*[_type=="article" && slug.current==$s && !(_id in path("drafts.**"))][0]{title, excerpt, kind, section, "img": mainImage.asset->url, "lead": array::join(body[_type=="block"][0].children[].text, "")}`, { s: slug });
if (!a) throw new Error('لا مادّة بهذا الرابط: ' + slug);
const f = await renderCard({ img: `${a.img}?w=1200&fm=jpg&q=85`, label: cardLabel(a), title: a.title, lead: leadText(a.lead || a.excerpt) });
copyFileSync(f, 'card-preview.jpg');
console.log('رُسمت البطاقة: ' + a.title);
