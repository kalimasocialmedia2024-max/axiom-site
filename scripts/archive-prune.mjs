// المرحلة الثانية من الأرشفة: يحذف من Sanity الأخبار المنقولة الأقدم من 60 يوماً، لكن فقط بعد التحقّق من نسختها في الأرشيف:
// ملفّ العرض موجود، عنوانه مطابق، وكلّ صوره تُفتح. ثم يحذف الصور التي لم تعد مستعملة في أيّ وثيقة،
// ما عدا صور مكتبة الصور وصور أرشيف الفريق ("ارشيف - الاسم"). النسخة الأصلية الكاملة لكلّ خبر تبقى في raw/<id>.json.
// DRY_RUN=1 يطبع ما كان سيُحذف دون أن يحذف شيئاً.
import { query, mutate } from './lib.mjs';

const SITE = 'https://axiomplusmedia.com';
const DRY = process.env.DRY_RUN === '1';
// TEST_DAYS للتجربة فقط (مع DRY_RUN): يفحص أخباراً أحدث دون نسخ ولا حذف.
const TEST = DRY && Number(process.env.TEST_DAYS) > 0;
const DAYS = TEST ? Number(process.env.TEST_DAYS) : 60;
const MAX = TEST ? 20 : Number(process.env.MAX_DELETE || 600);
// صور الأقسام الاحتياطية (cleanup-incoming.mjs) لا تُحذف أبداً، وصور المكتبة محميّة لأنّ وثيقة المكتبة تشير إليها.
const KEEP = new Set(['image-2c702349da69b01b111a61dedf977fdd900e5666-768x1024-jpg','image-c2ad0a5eeedaf8c8776a551f44fe9cef2640b120-13622x6663-jpg','image-e33b119ecf12cead3378cd2a231557177b98b82d-5187x3444-jpg','image-d9465569b1872643a0c941850ce3f127a08c2af9-600x519-png','image-897911309bb64814dad1bf5246ae8be7bfb8928a-3656x2039-jpg','image-30dcf91029d8c25f9b4bc0635decf3dc541fa2bc-2116x2580-jpg','image-4e7817f35d8987346d9fa17ff0047b0881c16b84-3000x3806-jpg']);

// 1) النسخ إلى الأرشيف على دفعات.
let copied = 0;
for (let i = 0; i < (TEST ? 0 : 200); i++) {
  const r = await fetch(`${SITE}/api/archive-run`).then((x) => x.json()).catch((e) => ({ error: String(e) }));
  if (r.error) { console.log('archive-run:', r.error); break; }
  copied += r.archived || 0;
  for (const f of r.failed || []) console.log('تعذّر نسخ', f.slug, f.error);
  if (!r.more) break;
}
console.log(`نُسخ إلى الأرشيف: ${copied}`);

// 2) التحقّق ثم الحذف.
const cut = new Date(Date.now() - DAYS * 86400e3).toISOString();
const cands = await query(
  `*[_type == "article" && kind == "news" && section != "asrar" && featured != true && defined(slug.current) && (workflow == "published" || !defined(workflow)) && !(_id in path("drafts.**")) && coalesce(publishedAt, _createdAt) < $cut] | order(${TEST ? '_id' : 'publishedAt'} asc)[0...${TEST ? 3 : MAX}]{ _id, title, "slug": slug.current }`,
  { cut }
);
const ok = async (u) => (await fetch(u, { method: 'HEAD' }).catch(() => null))?.ok;
const verified = [], assets = new Set();
for (const c of cands) {
  const r = await fetch(`${SITE}/api/archived?slug=${encodeURIComponent(c.slug)}`).catch(() => null);
  const j = r?.ok ? await r.json() : null;
  if (!j?.ok || j._id !== c._id || j.title !== c.title) { console.log('لم يُتحقَّق منه، يبقى في Sanity:', c.slug); continue; }
  let good = true;
  for (const u of j.imgs) if (!(await ok(u))) { good = false; break; }
  if (!good) { console.log('صورة مؤرشفة لا تُفتح، يبقى في Sanity:', c.slug); continue; }
  verified.push(c);
  for (const a of j.assets) assets.add(a);
}
console.log(`مرشّح: ${cands.length}، تحقّق: ${verified.length}`);

let deleted = 0;
for (const c of verified) {
  if (DRY) { deleted++; continue; }
  // تُحذف مسوّدته أيضاً إن وُجدت. إن كانت وثيقة أخرى تشير إليه رفض Sanity الحذف فيبقى.
  try { await mutate([{ delete: { id: c._id } }, { delete: { id: 'drafts.' + c._id } }]); deleted++; }
  catch (e) { console.log('رفض Sanity حذف', c.slug, String(e.message).slice(0, 120)); }
}
console.log(`${DRY ? '(تجربة) كان سيُحذف' : 'حُذف'} من Sanity: ${deleted}`);

// 3) الصور التي لم تعد مستعملة.
const ids = [...assets];
let freed = 0;
for (let i = 0; i < ids.length; i += 50) {
  const rows = await query(
    `*[_id in $ids]{ _id, originalFilename, "refs": count(*[references(^._id)]) }`,
    { ids: ids.slice(i, i + 50) }
  );
  const drop = rows.filter((x) => x.refs === 0 && !KEEP.has(x._id) && !/^[أا]رشيف/.test((x.originalFilename || '').trim()));
  if (DRY) { freed += drop.length; continue; }
  for (const x of drop) {
    try { await mutate([{ delete: { id: x._id } }]); freed++; } catch { /* مستعملة في مكان آخر */ }
  }
}
console.log(`${DRY ? '(تجربة) كانت ستُحذف' : 'حُذفت'} صور غير مستعملة: ${freed}`);

// 4) فحص لاحق: صفحة أوّل خبر محذوف تُفتح من الأرشيف.
if (!DRY && verified[0]) {
  const r = await fetch(`${SITE}/news/${encodeURIComponent(verified[0].slug)}/`);
  console.log('فحص صفحة مؤرشفة:', r.status, verified[0].slug);
}
