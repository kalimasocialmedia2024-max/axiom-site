// غرفة التحرير المستقلّة، المرحلة 1 (23/12/2026، الناشر: "نحن بحاجة إلى الاستقلالية").
// نسخة كاملة متجدّدة من Sanity في قاعدة Cloudflare D1 (axiom-newsroom)، والصور المرفوعة في R2 (axiom-archive/media/).
// - كلّ 15 دقيقة: ما تغيّر منذ آخر مزامنة (طلب واحد إلى Sanity).
// - مرّة يومياً، أو عند MIRROR_FULL=1: تصدير كامل (طلب واحد) يصحّح الفوارق ويحذف من النسخة ما حُذف من Sanity.
// لا يكتب شيئاً في Sanity، ولا يغيّر شيئاً على الموقع.
import { docRow, assetRow, r2KeyFor } from './mirror-rules.mjs';

const P = process.env.SANITY_PROJECT_ID || '9rw3viyf';
const D = process.env.SANITY_DATASET || 'production';
const TOK = process.env.SANITY_WRITE_TOKEN;
const CF = process.env.CLOUDFLARE_API_TOKEN;
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID || '0ee99e840843cdcc991991acf45a6179';
const DB = process.env.NEWSROOM_DB || 'fdc85ae2-ac91-4125-8ae5-f4c451b5773e';
const BUCKET = process.env.NEWSROOM_BUCKET || 'axiom-archive';
const FULL = process.env.MIRROR_FULL === '1' || new Date().getUTCHours() === 2 && new Date().getUTCMinutes() < 15;
const IMG_LIMIT = Number(process.env.MIRROR_IMAGES || 150); // صور في الدورة الواحدة، حتّى لا تطول
// ما دام رمز Cloudflare غير موضوع في أسرار المستودع، تتوقّف المزامنة بهدوء بلا فشل يتكرّر كلّ 15 دقيقة.
if (!TOK || !CF) { console.log('المزامنة متوقّفة: CLOUDFLARE_API_TOKEN غير موضوع بعد في أسرار axiom-site.'); process.exit(0); }

const cf = (path, init = {}) => fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}${path}`, { ...init, headers: { Authorization: `Bearer ${CF}`, ...(init.headers || {}) } });
async function sql(statements) {
  // دفعة من الأوامر في طلب واحد: [{sql, params}]
  const r = await cf(`/d1/database/${DB}/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ batch: statements }) });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error('D1: ' + JSON.stringify(j.errors || j).slice(0, 300));
  return j.result;
}
const one = async (s, params = []) => (await sql([{ sql: s, params }]))[0]?.results || [];
const san = (path) => fetch(`https://${P}.api.sanity.io/v2024-01-01${path}`, { headers: { Authorization: `Bearer ${TOK}` } });

async function getState(k) { return (await one('SELECT value FROM sync_state WHERE key=?', [k]))[0]?.value || ''; }
async function setState(k, v) { await one('INSERT INTO sync_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, String(v)]); }

const UPSERT_DOC = `INSERT INTO docs(id,type,is_draft,slug,kind,section,workflow,published_at,created_at,updated_at,rev,data) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET type=excluded.type,is_draft=excluded.is_draft,slug=excluded.slug,kind=excluded.kind,section=excluded.section,workflow=excluded.workflow,published_at=excluded.published_at,created_at=excluded.created_at,updated_at=excluded.updated_at,rev=excluded.rev,data=excluded.data`;
const UPSERT_ASSET = `INSERT INTO assets(id,kind,url,r2_key,mime,w,h,size,created_at,data) VALUES(?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,url=excluded.url,mime=excluded.mime,w=excluded.w,h=excluded.h,size=excluded.size,data=excluded.data,r2_key=COALESCE(assets.r2_key, excluded.r2_key)`;
const REV = 'INSERT INTO revisions(doc_id,at,by,rev,data) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM revisions WHERE doc_id=? AND rev=?)';

async function writeDocs(docs) {
  let n = 0;
  for (let i = 0; i < docs.length; i += 40) {
    const st = [];
    for (const d of docs.slice(i, i + 40)) {
      if (/^sanity\.(image|file)Asset$/.test(d._type)) { const a = assetRow(d); st.push({ sql: UPSERT_ASSET, params: a }); }
      const row = docRow(d);
      st.push({ sql: UPSERT_DOC, params: row });
      if (d._type === 'article') st.push({ sql: REV, params: [d._id, d._updatedAt || '', (d.history || []).slice(-1)[0]?.by || '', d._rev || '', row[11], d._id, d._rev || ''] });
    }
    await sql(st); n += st.length;
  }
  return n;
}

async function copyImages() {
  const todo = await one('SELECT id,url,mime FROM assets WHERE r2_key IS NULL AND url IS NOT NULL ORDER BY created_at DESC LIMIT ?', [IMG_LIMIT]);
  let ok = 0, bad = 0;
  for (const a of todo) {
    const key = r2KeyFor(a.id, a.url);
    try {
      const r = await fetch(a.url);
      if (!r.ok) throw new Error(String(r.status));
      const buf = Buffer.from(await r.arrayBuffer());
      const put = await cf(`/r2/buckets/${BUCKET}/objects/${encodeURIComponent(key)}`, { method: 'PUT', headers: { 'Content-Type': a.mime || 'application/octet-stream' }, body: buf });
      if (!put.ok) throw new Error('R2 ' + put.status + ' ' + (await put.text()).slice(0, 120));
      await one('UPDATE assets SET r2_key=? WHERE id=?', [key, a.id]); ok++;
    } catch (e) { bad++; if (bad <= 3) console.log('صورة', a.id, e.message); }
  }
  return { ok, bad, left: todo.length === IMG_LIMIT };
}

const t0 = Date.now();
const since = FULL ? '' : await getState('since');
let docs;
if (!since) {
  // تصدير كامل: طلب واحد يعيد كلّ الوثائق (منشورة ومسوّدات) بصيغة سطر لكلّ وثيقة
  const r = await san(`/data/export/${D}`);
  if (!r.ok) throw new Error('export ' + r.status);
  docs = (await r.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l));
} else {
  const q = encodeURIComponent(`*[_updatedAt > $s] | order(_updatedAt asc)[0...2000]`);
  const r = await san(`/data/query/${D}?query=${q}&%24s=${encodeURIComponent(JSON.stringify(since))}&perspective=raw`);
  if (!r.ok) throw new Error('query ' + r.status);
  docs = (await r.json()).result || [];
}
const newest = docs.reduce((m, d) => (d._updatedAt > m ? d._updatedAt : m), since);
const wrote = await writeDocs(docs);
let removed = 0;
if (!since) {
  // ما حُذف من Sanity يُحذف من النسخة (تبقى سجلّات التعديل في revisions)
  const ids = new Set(docs.map((d) => d._id));
  const have = await one('SELECT id FROM docs');
  const gone = have.map((x) => x.id).filter((id) => !ids.has(id));
  for (let i = 0; i < gone.length; i += 80) {
    const part = gone.slice(i, i + 80);
    await sql([{ sql: `DELETE FROM docs WHERE id IN (${part.map(() => '?').join(',')})`, params: part }]);
  }
  removed = gone.length;
}
if (newest) await setState('since', newest);
await setState('lastRun', new Date().toISOString());
const img = await copyImages();
const [{ n }] = await one('SELECT COUNT(*) n FROM docs');
const [{ m }] = await one('SELECT COUNT(*) m FROM assets WHERE r2_key IS NOT NULL');
const summary = `${FULL || !since ? 'كاملة' : 'تزايدية'}: ${docs.length} وثيقة، ${wrote} أمر، ${removed} محذوفة؛ صور ${img.ok}/${img.ok + img.bad}${img.left ? ' (بقي غيرها)' : ''}؛ في النسخة ${n} وثيقة و${m} صورة؛ ${Math.round((Date.now() - t0) / 1000)} ث`;
await setState('lastSummary', summary);
console.log(summary);
