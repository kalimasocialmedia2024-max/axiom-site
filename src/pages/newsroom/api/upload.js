// رفع صورة إلى مخزن R2 (media/) وتسجيلها في القاعدة. الاسم بصمة المحتوى فلا تتكرّر الصورة نفسها.
import { currentUser, sameOrigin, can } from '../../../lib/nr/auth.js';
import { imageSize } from '../../../lib/nr/imgsize.js';
export async function POST({ locals, request }) {
  const env = locals?.runtime?.env;
  const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (!env?.NEWSROOM || !env?.ARCHIVE) return j({ error: 'التخزين غير متاح.' }, 503);
  if (!sameOrigin(request)) return j({ error: 'forbidden' }, 403);
  const user = await currentUser(env.NEWSROOM, request);
  if (!user || !can(user, 'edit_own')) return j({ error: 'غير مسموح.' }, 401);
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') return j({ error: 'لا ملفّ.' }, 400);
  if (file.size > 10 * 1024 * 1024) return j({ error: 'الصورة أكبر من 10 ميغابايت.' }, 400);
  const buf = new Uint8Array(await file.arrayBuffer());
  const dim = imageSize(buf);
  if (!dim) return j({ error: 'الصيغ المقبولة: JPG وPNG وWebP وGIF.' }, 400);
  if (dim.w < 500) return j({ error: `عرض الصورة ${dim.w} بكسل، والحدّ الأدنى 500.` }, 400);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const name = `${hash}-${dim.w}x${dim.h}.${dim.ext}`;
  const ref = `r2img-${hash}-${dim.w}x${dim.h}-${dim.ext}`;
  if (!(await env.ARCHIVE.head('media/' + name))) await env.ARCHIVE.put('media/' + name, buf, { httpMetadata: { contentType: dim.mime, cacheControl: 'public, max-age=31536000, immutable' } });
  await env.NEWSROOM.prepare(`INSERT INTO assets(id,kind,url,r2_key,mime,w,h,size,created_at,data) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`)
    .bind(ref, 'image', `/media/${name}`, 'media/' + name, dim.mime, dim.w, dim.h, buf.length, new Date().toISOString(), JSON.stringify({ originalFilename: String(file.name || '').slice(0, 120), by: user.id })).run();
  return j({ ok: true, ref, url: `/media/${name}`, w: dim.w, h: dim.h });
}
