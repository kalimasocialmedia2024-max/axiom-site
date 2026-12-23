// حارس صفحات غرفة التحرير: لا صفحة بلا جلسة صالحة.
import { currentUser } from './auth.js';
export async function guard(Astro) {
  const db = Astro.locals?.runtime?.env?.NEWSROOM;
  if (!db) return { db: null, user: null, redirect: null, down: true };
  const user = await currentUser(db, Astro.request);
  if (!user) {
    const next = encodeURIComponent(new URL(Astro.request.url).pathname + new URL(Astro.request.url).search);
    return { db, user: null, redirect: Astro.redirect(`/newsroom/login/?next=${next}`) };
  }
  return { db, user, redirect: null };
}
