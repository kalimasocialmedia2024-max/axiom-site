// صفحات HTML تُحفظ دقيقة واحدة على حافّة Cloudflare ولا تُحفظ في المتصفّح،
// كي يرى القرّاء كلّ خبر وتعديل خلال دقيقة بدل ساعات.
// غرفة التحرير: لا تُحفظ صفحاتها في أيّ مكان (خاصّة بكلّ مستخدم).
export const onRequest = async (ctx, next) => {
  // قاعدة غرفة التحرير المستقلّة متاحة لطبقة القراءة (sanity.js) من دون تمرير env في كلّ دالّة
  if (ctx.locals?.runtime?.env?.NEWSROOM) globalThis.__axNewsroom = ctx.locals.runtime.env.NEWSROOM;
  const res = await next();
  if (new URL(ctx.request.url).pathname.startsWith('/newsroom')) {
    const h = new Headers(res.headers);
    h.set('Cache-Control', 'private, no-store');
    h.set('X-Frame-Options', 'DENY');
    h.set('Referrer-Policy', 'same-origin');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  }
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, must-revalidate');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
