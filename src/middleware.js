// صفحات HTML تُحفظ دقيقة واحدة على حافّة Cloudflare ولا تُحفظ في المتصفّح،
// كي يرى القرّاء كلّ خبر وتعديل خلال دقيقة بدل ساعات.
export const onRequest = async (_ctx, next) => {
  const res = await next();
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, must-revalidate');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
