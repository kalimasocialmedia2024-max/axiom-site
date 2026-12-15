// شعارات المؤسّسات والشركات والهيئات في "مكتبة الصور": الشعار الرسمي من ويكي بيانات (الخاصّية P154)،
// يُوضع في وسط بطاقة بيضاء 1600×900 حتى لا يُقصّ في واجهة الموقع، ويُضاف إلى المدخل مع "شعار <الاسم>".
// تكرار التشغيل آمن: المدخل الذي فيه شعار لا يُعاد.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { query, mutate } from './lib.mjs';

const PROJECT = process.env.SANITY_PROJECT_ID, DATASET = process.env.SANITY_DATASET || 'production', TOKEN = process.env.SANITY_WRITE_TOKEN;
const UA = 'AXIOMplusMedia/1.0 (https://axiomplusmedia.com; info@axiomplusmedia.com)';
const list = JSON.parse(readFileSync(new URL('./library-logos.json', import.meta.url), 'utf8'));
const idOf = (n) => 'archive-' + createHash('md5').update(n).digest('hex').slice(0, 12);
const j = (u) => fetch(u, { headers: { 'User-Agent': UA } }).then((r) => r.json());

let ok = 0, miss = 0;
mkdirSync('logo-cards', { recursive: true });
const ONLY = process.env.ONLY_FORCED === '1';
for (const e of list) {
  const id = idOf(e.name);
  await mutate([{ createIfNotExists: { _id: id, _type: 'archivePhoto', name: e.name, category: 'institution', aliases: e.aliases } }]);
  if (ONLY && !e.force) continue;
  const doc = await query(`*[_id == $id][0]{ "logo": count(images[defined(logoOf)]), "files": images[defined(logoOf)].sourceFile, "keys": images[defined(logoOf)]._key }`, { id });
  if (doc?.logo && (!e.force || (doc.files || []).includes(e.file))) continue;
  if (doc?.logo) await mutate([{ patch: { id, unset: doc.keys.map((k) => `images[_key=="${k}"]`) } }]);
  try {
    let qid = e.qid, file = e.file, label = '';
    if (!qid && !file) {
      const s = await j(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&type=item&limit=5&search=${encodeURIComponent(e.en)}`);
      for (const c of s.search || []) {
        const ent = await j(`https://www.wikidata.org/wiki/Special:EntityData/${c.id}.json`);
        if (ent.entities[c.id]?.claims?.P154) { qid = c.id; break; }
      }
    }
    if (!file) {
      if (!qid) throw new Error('no logo on Wikidata');
      const ent = await j(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
      const claims = ent.entities[qid].claims.P154;
      file = (claims.find((c) => c.rank === 'preferred') || claims[claims.length - 1]).mainsnak.datavalue.value;
      label = ent.entities[qid].labels?.en?.value || '';
    }
    if (!qid) qid = 'F' + createHash('md5').update(file).digest('hex').slice(0, 8);
    const r = await fetch(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1200`, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error('fetch ' + r.status);
    const logo = await sharp(Buffer.from(await r.arrayBuffer())).resize(1100, 560, { fit: 'inside', withoutEnlargement: false }).png().toBuffer();
    const card = await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#ffffff' } }).composite([{ input: logo, gravity: 'center' }]).jpeg({ quality: 90 }).toBuffer();
    writeFileSync(`logo-cards/${id}.jpg`, card);
    const up = await fetch(`https://${PROJECT}.api.sanity.io/v2023-10-01/assets/images/${DATASET}?filename=${encodeURIComponent('logo-' + qid + '.jpg')}`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'image/jpeg' }, body: card });
    if (!up.ok) throw new Error('upload ' + up.status);
    const assetId = (await up.json()).document._id;
    await mutate([{ patch: { id, setIfMissing: { images: [] }, insert: { before: 'images[0]', items: [{ _key: 'logo' + qid.toLowerCase(), _type: 'image', asset: { _type: 'reference', _ref: assetId }, credit: `شعار ${e.name}`, sourceFile: file, logoOf: qid }] } } }]);
    ok++;
    console.log('شعار:', e.name, '<-', qid, label, '|', file);
    await new Promise((res) => setTimeout(res, 500));
  } catch (err) { miss++; console.log('بلا شعار:', e.name, String(err.message)); }
}
console.log(`شعارات أُضيفت: ${ok}، تعذّرت: ${miss}`);
