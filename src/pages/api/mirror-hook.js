// تنبيه فوري من Sanity (webhook) عند كلّ نشر أو تعديل: يسحب ما تغيّر إلى D1 خلال ثوانٍ.
// لا يقبل أيّ بيانات من الطالب: يقرأ من Sanity بنفسه، فلا خطر من طلب مزيّف. حدّ: مرّة كلّ 5 ثوانٍ.
import { runMirror } from '../../lib/mirror.js';
async function handle({ locals }) {
  const env = locals?.runtime?.env, db = env?.NEWSROOM;
  if (!db) return new Response('{"error":"no-binding"}', { status: 503 });
  const last = (await db.prepare(`SELECT value FROM sync_state WHERE key='lastHook'`).first())?.value;
  if (last && Date.now() - Date.parse(last) < 5000) return new Response('{"skipped":true}', { headers: { 'Content-Type': 'application/json' } });
  await db.prepare(`INSERT INTO sync_state(key,value) VALUES('lastHook',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(new Date().toISOString()).run();
  // انتظار قصير: شبكة Sanity العامّة تتأخّر ثانيتين أو ثلاثاً عن النشر
  await new Promise((r) => setTimeout(r, 3000));
  let r = {}, n = 0;
  do { r = await runMirror(env); n++; } while (r.more && n < 3);
  return new Response(JSON.stringify({ ...r, rounds: n }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
export const POST = handle;
export const GET = handle;
