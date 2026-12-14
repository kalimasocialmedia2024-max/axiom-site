// يعيد نسخة الخبر المؤرشفة (للتحقّق قبل الحذف من Sanity): /api/archived?slug=...
import { getArchived } from '../../lib/archive.js';

export async function GET({ url, locals }) {
  const a = await getArchived(locals?.runtime?.env, url.searchParams.get('slug') || '');
  return new Response(JSON.stringify(a ? { ok: true, _id: a._id, title: a.title, imgs: a.imgs || [], assets: a.assets || [] } : { ok: false }), {
    status: a ? 200 : 404, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
