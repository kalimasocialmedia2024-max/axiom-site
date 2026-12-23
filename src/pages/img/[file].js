// صور غرفة التحرير المستقلّة من مخزن R2 (media/)، على /img/ (لا /media/: ذاك مسار صفحات الحلقات). أسماء الملفّات مشتقّة من بصمة المحتوى، فتُحفظ سنة كاملة.
export async function GET({ params, locals }) {
  const f = String(params.file || '');
  if (!/^[a-f0-9]{8,64}-\d+x\d+\.(jpg|jpeg|png|webp|gif)$/i.test(f)) return new Response('not found', { status: 404 });
  const o = await locals?.runtime?.env?.ARCHIVE?.get('media/' + f);
  if (!o) return new Response('not found', { status: 404 });
  return new Response(o.body, { headers: { 'Content-Type': o.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
