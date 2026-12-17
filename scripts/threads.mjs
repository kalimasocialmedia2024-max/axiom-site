// ينشر على ثريدز (حساب axiom_plus_media) ما نشره scripts/meta.mjs على فيسبوك للتوّ.
// 17/12/2026: الأخبار نفسها، بالتسلسل نفسه، فيمرّ ثريدز بقواعد الجاهزية والصور ذاتها.
// المنشور نصّ (العنوان + سطران) مع بطاقة رابط الخبر، فثريدز لا يخفّض الروابط كما يفعل فيسبوك.
// يحتاج سرّاً واحداً: THREADS_TOKEN (رمز طويل الأمد، 60 يوماً). يُجدَّد يومياً، ويُسجَّل تاريخ انتهائه في "threads-log".
import { query, mutate } from './lib.mjs';
import { KIND_LABEL, SECTION_LABEL } from './social-label.mjs';

const TOKEN = (process.env.THREADS_TOKEN || '').replace(/^\s*THREADS_TOKEN\s*=/, '').replace(/[\s"']/g, '');
if (!TOKEN) { console.log('لا يوجد THREADS_TOKEN بعد؛ لا شيء يُنشر على ثريدز.'); process.exit(0); }

const T = 'https://graph.threads.net/v1.0';
const SITE = 'https://axiomplusmedia.com';
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };
const RUN = 3, DAY = 40, MAX_AGE = 3 * 3600e3;

async function api(path, params = {}, method = 'GET', token = TOKEN) {
  const body = new URLSearchParams({ ...params, access_token: token });
  const r = method === 'GET' ? await fetch(`${T}/${path}?${body}`) : await fetch(`${T}/${path}`, { method, body });
  const j = await r.json();
  if (j.error) throw new Error(`${path}: ${j.error.message}`);
  return j;
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

let me;
try { me = await api('me', { fields: 'id,username' }); }
catch (e) { console.log(`رمز ثريدز غير صالح: ${e.message}`); process.exit(0); }
console.log(`ثريدز: @${me.username}`);

const log = (await query(`*[_id == "threads-log"][0]{ ids, day, n, refreshedAt, expiresAt }`)) || null;
const meta = await query(`*[_id == "meta-log"][0]{ ids }`);
const set = {};

// تجديد الرمز مرّة في اليوم (ثريدز يسمح به بعد 24 ساعة من إصداره). الرمز نفسه لا يُكتب في أيّ مكان؛
// يُسجَّل فقط تاريخ انتهائه، وهل بقي الرمز هو نفسه بعد التجديد.
if (!log?.refreshedAt || Date.now() - Date.parse(log.refreshedAt) > 24 * 3600e3) {
  try {
    const r = await api('../refresh_access_token', { grant_type: 'th_refresh_token' });
    set.refreshedAt = new Date().toISOString();
    set.expiresAt = new Date(Date.now() + (r.expires_in || 0) * 1000).toISOString();
    set.sameToken = r.access_token === TOKEN;
    console.log(`جُدّد رمز ثريدز حتى ${set.expiresAt.slice(0, 10)}${set.sameToken ? '' : ' (رمز جديد: يجب تحديث السرّ THREADS_TOKEN)'}.`);
  } catch (e) { console.log(`تجديد رمز ثريدز لم يتمّ الآن: ${e.message}`); }
}

const items = await query(
  `*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current)] | order(coalesce(publishedAt, _createdAt) desc)[0...60]{
    _id, title, excerpt, kind, section, breaking, "slug": slug.current, "pub": coalesce(publishedAt, _createdAt)
  }`
);

if (!log) {
  await mutate([{ createIfNotExists: { _id: 'threads-log', _type: 'automationLog', ids: items.map((a) => a._id), ...set } }]);
  console.log(`أوّل تشغيل لثريدز: سُجّلت ${items.length} مادّة قائمة دون نشر.`);
  process.exit(0);
}

const seen = new Set(log.ids || []);
const posted = new Set(meta?.ids || []);
const today = new Date().toISOString().slice(0, 10);
let n = log.day === today ? log.n || 0 : 0;
const queue = items
  .filter((a) => posted.has(a._id) && !seen.has(a._id) && Date.now() - Date.parse(a.pub) < MAX_AGE)
  .sort((x, y) => (y.breaking ? 1 : 0) - (x.breaking ? 1 : 0) || Date.parse(x.pub) - Date.parse(y.pub));
// ما فات وقته يُسجَّل حتى لا يُنتظر.
const done = items.filter((a) => posted.has(a._id) && !seen.has(a._id) && !queue.includes(a)).map((a) => a._id);

let k = 0;
for (const a of queue) {
  if (!a.breaking && (k >= RUN || n >= DAY)) break;
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  const head = a.breaking ? `🔴 عاجل | ${a.title}` : a.title;
  const label = KIND_LABEL[a.kind] || SECTION_LABEL[a.section] || '';
  let text = head;
  if (a.excerpt) text += `\n\n${a.excerpt}`;
  if (text.length > 440) text = text.slice(0, 440).replace(/\s+\S*$/, '') + '…';
  if (label) text += `\n\n#${label.replace(/\s+/g, '_')}`;
  try {
    const c = await api(`${me.id}/threads`, { media_type: 'TEXT', text, link_attachment: url }, 'POST');
    for (let i = 0; i < 6; i++) {
      const st = await api(c.id, { fields: 'status' }).catch(() => ({}));
      if (st.status === 'FINISHED' || st.status === 'PUBLISHED') break;
      if (st.status === 'ERROR') throw new Error('رفض ثريدز المنشور');
      await sleep(5000);
    }
    // لا يُعاد نشر الحاوية أبداً: عند الخطأ نسأل عن حالتها، فإن كانت PUBLISHED فالنشر تمّ.
    try { await api(`${me.id}/threads_publish`, { creation_id: c.id }, 'POST'); }
    catch (e) {
      await sleep(8000);
      const st = await api(c.id, { fields: 'status' }).catch(() => ({}));
      if (st.status !== 'PUBLISHED') throw e;
    }
    n++; k++;
    console.log(`ثريدز: ${a.title}`);
  } catch (e) { console.error(`ثريدز ${a._id}: ${e.message}`); }
  done.push(a._id);
  await sleep(10000);
}

await mutate([{ patch: { id: 'threads-log', set: { ids: [...done, ...(log.ids || [])].slice(0, 600), day: today, n, lastRun: new Date().toISOString(), ...set } } }]);
console.log(`نُشرت ${k} مادّة على ثريدز.`);
