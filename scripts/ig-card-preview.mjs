// معاينة بطاقة إنستغرام لآخر خبر منشور، دون نشر شيء (للفحص من سير عمل يدويّ).
import { query } from './lib.mjs';
import { copyFileSync } from 'node:fs';
import { renderCard, leadText } from './ig-card.mjs';
import { cardLabel } from './social-label.mjs';
const list = await query(`*[_type=="article" && kind=="news" && defined(mainImage.asset) && !(_id in path("drafts.**"))]|order(publishedAt desc)[0...3]{title, excerpt, kind, section, tags, "img": mainImage.asset->url, "lead": array::join(body[_type == "block"][0].children[].text, "")}`);
let i = 0;
for (const a of list) {
  const f = await renderCard({ img: `${a.img}?w=1200&fm=jpg&q=85`, label: cardLabel(a), title: a.title, lead: leadText(a.lead || a.excerpt) });
  copyFileSync(f, `card-${++i}.jpg`); console.log(i, cardLabel(a), a.title);
}
