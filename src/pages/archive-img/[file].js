// صور الأخبار المؤرشفة، تُقرأ من مخزن R2.
export async function GET({ params, locals }) {
  const bucket = locals?.runtime?.env?.ARCHIVE;
  const name = String(params.file || '');
  if (!bucket || !/^[\w-]+\.jpg$/.test(name)) return new Response('Not found', { status: 404 });
  const o = await bucket.get('img/' + name);
  if (!o) return new Response('Not found', { status: 404 });
  return new Response(o.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
