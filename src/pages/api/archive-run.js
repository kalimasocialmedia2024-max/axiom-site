// ينسخ دفعة من الأخبار المنقولة الأقدم من 60 يوماً إلى أرشيف R2. تستدعيه مهمّة الأرشفة اليومية (archive.yml) مرّات متتالية
// ما دام الردّ يحمل "more": true. لا يحذف شيئاً، وتكراره آمن.
import { runArchive } from '../../lib/archive.js';

export async function GET({ locals, url }) {
  // ?days= و ?limit= للاختبار فقط (نسخ بلا حذف)؛ الحدّ الأدنى 7 أيام.
  const days = Math.max(7, Number(url.searchParams.get('days')) || 60);
  const limit = Number(url.searchParams.get('limit')) || 10;
  const res = await runArchive(locals?.runtime?.env, { days, limit });
  return new Response(JSON.stringify(res), { status: res.error ? 503 : 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
