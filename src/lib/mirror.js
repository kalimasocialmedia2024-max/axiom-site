// غرفة التحرير المستقلّة، المرحلة 1 (23/12/2026، الناشر: "نحن بحاجة إلى الاستقلالية").
// يعمل داخل الموقع نفسه على Cloudflare: يقرأ من Sanity عبر الواجهة العامّة (شبكة CDN، فلا يمسّ حدّ الطلبات
// المباشرة ولا يحتاج رمزاً سرّياً)، ويكتب في قاعدة D1 المربوطة باسم NEWSROOM، والصور في R2 المربوط باسم ARCHIVE.
// لا يكتب شيئاً في Sanity. آمن للتكرار.
import { docRow, assetRow, r2KeyFor, unpublishedIds } from '../../scripts/mirror-rules.mjs';

const P = '9rw3viyf', D = 'production';
const PER_CALL = 150;     // وثائق في الاستدعاء الواحد
const IMGS_PER_CALL = 25; // صور في الاستدعاء الواحد
const RECENT_CHECK = 150; // أحدث المقالات المنشورة التي تُطابَق مع Sanity في كلّ تشغيل

const UPSERT_DOC = `INSERT INTO docs(id,type,is_draft,slug,kind,section,workflow,published_at,created_at,updated_at,rev,data) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET type=excluded.type,is_draft=excluded.is_draft,slug=excluded.slug,kind=excluded.kind,section=excluded.section,workflow=excluded.workflow,published_at=excluded.published_at,created_at=excluded.created_at,updated_at=excluded.updated_at,rev=excluded.rev,data=excluded.data
WHERE json_extract(docs.data,'$.nrEdited') IS NOT 1`; // ما عُدّل في غرفة التحرير لا تكتب فوقه Sanity
const UPSERT_ASSET = `INSERT INTO assets(id,kind,url,r2_key,mime,w,h,size,created_at,data) VALUES(?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,url=excluded.url,mime=excluded.mime,w=excluded.w,h=excluded.h,size=excluded.size,data=excluded.data,r2_key=COALESCE(assets.r2_key, excluded.r2_key)`;
const REV = 'INSERT INTO revisions(doc_id,at,by,rev,data) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM revisions WHERE doc_id=? AND rev=?)';

async function groq(q, params = {}) {
  const u = new URL(`https://${P}.apicdn.sanity.io/v2024-01-01/data/query/${D}`);
  u.searchParams.set('query', q);
  u.searchParams.set('perspective', 'published');
  for (const [k, v] of Object.entries(params)) u.searchParams.set('$' + k, JSON.stringify(v));
  const r = await fetch(u);
  if (!r.ok) throw new Error('sanity ' + r.status);
  return (await r.json()).result;
}
const state = async (db, k) => (await db.prepare('SELECT value FROM sync_state WHERE key=?').bind(k).first())?.value || '';
const setState = (db, k, v) => db.prepare('INSERT INTO sync_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, String(v));

export async function runMirror(env, { reconcile = false } = {}) {
  const db = env?.NEWSROOM;
  if (!db) return { error: 'no-newsroom-binding' };
  const since = await state(db, 'pub_since');      // آخر _updatedAt منسوخ
  const lastId = await state(db, 'pub_last_id');   // ومعرّف آخر وثيقة به، لتجاوز التعادل في الوقت
  const docs = (await groq(
    `*[_updatedAt > $s || (_updatedAt == $s && _id > $id)] | order(_updatedAt asc, _id asc)[0...${PER_CALL}]`,
    { s: since || '1970-01-01T00:00:00Z', id: lastId || '' },
  )) || [];
  const st = [];
  for (const d of docs) {
    if (/^sanity\.(image|file)Asset$/.test(d._type)) st.push(db.prepare(UPSERT_ASSET).bind(...assetRow(d)));
    const row = docRow(d);
    st.push(db.prepare(UPSERT_DOC).bind(...row));
    if (d._type === 'article') st.push(db.prepare(REV).bind(d._id, d._updatedAt || '', (d.history || []).slice(-1)[0]?.by || '', d._rev || '', row[11], d._id, d._rev || ''));
  }
  const last = docs[docs.length - 1];
  if (last) st.push(setState(db, 'pub_since', last._updatedAt), setState(db, 'pub_last_id', last._id));
  st.push(setState(db, 'lastRun', new Date().toISOString()));
  for (let i = 0; i < st.length; i += 90) await db.batch(st.slice(i, i + 90));

  // 24/12/2026 (الناشر: "علّق النشر"): السحب من النشر لا يغيّر _updatedAt للنسخة المنشورة، فلا تلتقطه المزامنة
  // التدريجية وبقي المقال ظاهراً. في كلّ تشغيل: أحدث المقالات المنشورة في النسخة تُطابَق مع Sanity، وما غاب يُحذف.
  // لا يُمسّ ما عُدّل في غرفة التحرير (قد لا يكون في Sanity أصلاً). حماية: لا حذف إن بدت القراءة ناقصة.
  let unpublished = 0;
  {
    const recent = (await db.prepare(`SELECT id FROM docs WHERE is_draft=0 AND type='article' AND json_extract(data,'$.nrEdited') IS NOT 1 ORDER BY updated_at DESC LIMIT ${RECENT_CHECK}`).all()).results.map((x) => x.id);
    if (recent.length) {
      const live = new Set((await groq('*[_id in $ids]._id', { ids: recent })) || []);
      const gone = unpublishedIds(recent, live);
      if (gone.length) {
        await db.prepare(`DELETE FROM docs WHERE id IN (${gone.map(() => '?').join(',')})`).bind(...gone).run();
        unpublished = gone.length;
      }
    }
  }

  // ما حُذف من Sanity يُحذف من النسخة (سجلّ التعديلات يبقى). مرّة في اليوم.
  let removed = 0;
  if (reconcile && docs.length < PER_CALL) {
    const ids = new Set((await groq('*[]._id')) || []);
    const have = (await db.prepare('SELECT id FROM docs WHERE is_draft=0').all()).results.map((x) => x.id);
    const gone = have.filter((id) => !ids.has(id));
    // حماية: إن بدا أنّ أكثر من ربع النسخة "محذوف" فالقراءة ناقصة على الأرجح، فلا يُحذف شيء.
    if (ids.size > 100 && gone.length < have.length / 4) {
      for (let i = 0; i < gone.length; i += 80) {
        const part = gone.slice(i, i + 80);
        await db.prepare(`DELETE FROM docs WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part).run();
      }
      removed = gone.length;
    }
  }

  // الصور: نسخة من ملفّ Sanity في R2 تحت media/
  let imgs = 0, imgFail = 0;
  if (env.ARCHIVE) {
    const todo = (await db.prepare('SELECT id,url,mime FROM assets WHERE r2_key IS NULL AND url IS NOT NULL ORDER BY created_at DESC LIMIT ?').bind(IMGS_PER_CALL).all()).results;
    for (const a of todo) {
      const key = r2KeyFor(a.id, a.url);
      try {
        if (!(await env.ARCHIVE.head(key))) {
          const r = await fetch(a.url);
          if (!r.ok) throw new Error(String(r.status));
          await env.ARCHIVE.put(key, await r.arrayBuffer(), { httpMetadata: { contentType: a.mime || 'application/octet-stream', cacheControl: 'public, max-age=31536000, immutable' } });
        }
        await db.prepare('UPDATE assets SET r2_key=? WHERE id=?').bind(key, a.id).run();
        imgs++;
      } catch { imgFail++; }
    }
  }
  const more = docs.length === PER_CALL;
  const imgLeft = (await db.prepare('SELECT COUNT(*) n FROM assets WHERE r2_key IS NULL AND url IS NOT NULL').first())?.n || 0;
  return { docs: docs.length, more, removed, unpublished, imgs, imgFail, imgLeft, since: last?._updatedAt || since };
}
