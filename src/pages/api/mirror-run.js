// غرفة التحرير المستقلّة: دفعة من مزامنة Sanity إلى D1 وR2. تستدعيه مهمّة mirror.yml مرّات متتالية ما دام الردّ "more".
// ?reconcile=1 مرّة يومياً لحذف ما حُذف من Sanity. لا يكتب في Sanity، وتكراره آمن.
import { runMirror } from '../../lib/mirror.js';

export async function GET({ locals, url }) {
  let res;
  try { res = await runMirror(locals?.runtime?.env, { reconcile: url.searchParams.get('reconcile') === '1' }); }
  catch (e) { res = { error: String(e?.message || e).slice(0, 200) }; }
  return new Response(JSON.stringify(res), { status: res.error ? 503 : 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
