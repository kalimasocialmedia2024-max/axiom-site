// يضيف إلى "مكتبة الصور" صور الأماكن والمؤسّسات والشركات والأندية من ويكيميديا كومنز (رخص حرّة)،
// من القائمة المراجَعة في library-photos.json. لا صور لأشخاص: هذه يتولّاها فريق التحرير.
// تكرار التشغيل آمن: الصورة الموجودة (sourceFile) لا تُرفع مرّتين.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { query, mutate } from './lib.mjs';

const PROJECT = process.env.SANITY_PROJECT_ID, DATASET = process.env.SANITY_DATASET || 'production';
const TOKEN = process.env.SANITY_WRITE_TOKEN;
const list = JSON.parse(readFileSync(new URL('./library-photos.json', import.meta.url), 'utf8'));
const idOf = (n) => 'archive-' + createHash('md5').update(n).digest('hex').slice(0, 12);
const UA = 'AXIOMplusMedia/1.0 (https://axiomplusmedia.com; info@axiomplusmedia.com)';

let added = 0, failed = 0;
for (const e of list) {
  const id = idOf(e.name);
  await mutate([{ createIfNotExists: { _id: id, _type: 'archivePhoto', name: e.name, category: e.category, aliases: e.aliases } }]);
  const doc = await query(`*[_id == $id][0]{ "have": images[].sourceFile }`, { id });
  const have = new Set(doc?.have || []);
  for (const f of e.files) {
    if (have.has(f.file)) continue;
    try {
      const src = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f.file)}?width=1600`;
      const r = await fetch(src, { headers: { 'User-Agent': UA }, redirect: 'follow' });
      if (!r.ok) throw new Error('fetch ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      const ct = r.headers.get('content-type') || 'image/jpeg';
      const up = await fetch(`https://${PROJECT}.api.sanity.io/v2023-10-01/assets/images/${DATASET}?filename=${encodeURIComponent(f.file)}`, {
        method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': ct }, body: buf,
      });
      if (!up.ok) throw new Error('upload ' + up.status);
      const assetId = (await up.json()).document._id;
      const credit = f.author ? `ويكيميديا كومنز / ${f.author}` : 'ويكيميديا كومنز';
      await mutate([{ patch: { id, setIfMissing: { images: [] }, insert: { after: 'images[-1]', items: [{ _key: createHash('md5').update(f.file).digest('hex').slice(0, 12), _type: 'image', asset: { _type: 'reference', _ref: assetId }, credit, sourceFile: f.file, license: f.license }] } } }]);
      added++;
      await new Promise((res) => setTimeout(res, 700));
    } catch (err) { failed++; console.log('تعذّر', e.name, f.file, String(err.message)); }
  }
}
console.log(`أُضيفت ${added} صورة، تعذّرت ${failed}، مداخل: ${list.length}`);
