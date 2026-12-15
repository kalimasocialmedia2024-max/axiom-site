// حارس الصور: قواعد ثابتة تُطبَّق برمجياً قبل النشر على المنصّات (لا تحتاج إلى رؤية الصورة).
// 1) صورة المصدر أوّلاً: إن كان للخبر صورة من مصدره (feedImage) ووضع المحرّر مكانها صورة بديلة
//    (تعبيرية أو توضيحية أو أرشيفية عامّة)، تُزال البديلة فيعود الموقع والمنصّات إلى صورة المصدر.
// 2) لا تكرار: الصورة البديلة نفسها لا تظهر على أكثر من خبر واحد في 72 ساعة. التكرار الذي لا بديل له
//    يُسجَّل في التقرير ليعالجه المحرّر.
// لا يمسّ: صور فريق التحرير البشري، وصور "ارشيف - الاسم"، والمواد غير الإخبارية، وغلاف الموجز.
// DRY_RUN=1 يطبع ما كان سيفعله فقط.
import { query, mutate } from './lib.mjs';

const DRY = process.env.DRY_RUN === '1';
const DAYS = Number(process.env.GUARD_DAYS || 14);
const GAP_H = 72;
const STANDIN = ['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'];
const BAD_URL = /(logo|default|placeholder|no-?image|share-?image|social-?share|banner|watermark|breaking)/i;

const since = new Date(Date.now() - DAYS * 86400e3).toISOString();
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains}`)) || {};
const badDomains = (lib.excludedImageDomains || []).map((d) => String(d).toLowerCase());
const okFeed = (u) => {
  if (!u || BAD_URL.test(u)) return false;
  try { const h = new URL(u).hostname.toLowerCase(); return !badDomains.some((d) => h === d || h.endsWith('.' + d)); } catch { return false; }
};

const items = await query(
  `*[_type=="article" && kind=="news" && !(_id in path("drafts.**")) && defined(mainImage.asset) && coalesce(publishedAt,_createdAt) > $since && !(slug.current match "israeli-press-*")] | order(coalesce(publishedAt,_createdAt) asc){
    _id, title, feedImage, "pub": coalesce(publishedAt,_createdAt), "credit": mainImage.credit, "ref": mainImage.asset._ref,
    "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0 }`,
  { since }
);

const restore = [], dupNoAlt = [];
const lastUse = new Map(); // asset -> time of the last kept use
for (const a of items) {
  const standin = STANDIN.includes((a.credit || '').trim());
  if (a.team || !standin) continue;
  const t = Date.parse(a.pub);
  if (okFeed(a.feedImage)) { restore.push(a); continue; }
  const prev = lastUse.get(a.ref);
  if (prev && t - prev < GAP_H * 3600e3) dupNoAlt.push(a);
  else lastUse.set(a.ref, t);
}

const now = new Date().toISOString();
const key = () => Math.random().toString(36).slice(2, 14);
const muts = restore.map((a) => ({
  patch: {
    id: a._id,
    unset: ['mainImage'],
    setIfMissing: { history: [] },
    insert: { after: 'history[-1]', items: [{ _key: key(), _type: 'object', status: 'image-guard', by: 'هيئة التحرير', at: now, note: 'أُعيدت صورة المصدر بدل الصورة البديلة' }] },
  },
}));
if (!DRY) for (let i = 0; i < muts.length; i += 50) await mutate(muts.slice(i, i + 50));

console.log(`${DRY ? '(تجربة) ' : ''}أخبار مفحوصة: ${items.length}، أُعيدت صورة المصدر: ${restore.length}، تكرار بلا بديل: ${dupNoAlt.length}`);
for (const a of restore.slice(0, 40)) console.log('  صورة المصدر:', a.title);
for (const a of dupNoAlt.slice(0, 40)) console.log('  تكرار:', a.ref.slice(6, 14), a.title);
