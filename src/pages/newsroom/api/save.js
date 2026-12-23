import { currentUser, sameOrigin } from '../../../lib/nr/auth.js';
import { saveArticle } from '../../../lib/nr/write.js';
export async function POST({ locals, request }) {
  const db = locals?.runtime?.env?.NEWSROOM;
  const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (!db) return j({ error: 'القاعدة غير متاحة.' }, 503);
  if (!sameOrigin(request)) return j({ error: 'forbidden' }, 403);
  const user = await currentUser(db, request);
  if (!user) return j({ error: 'انتهت الجلسة، ادخل من جديد.' }, 401);
  let input; try { input = await request.json(); } catch { return j({ error: 'طلب غير صالح.' }, 400); }
  try { const r = await saveArticle(db, user, input); return j(r, r.error ? 400 : 200); }
  catch (e) { return j({ error: 'تعذّر الحفظ: ' + String(e?.message || e).slice(0, 120) }, 500); }
}
