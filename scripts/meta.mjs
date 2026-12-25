// ينشر كلّ مادّة جديدة على صفحة فيسبوك وحساب إنستغرام المربوط بها.
// يحتاج سرّاً واحداً: META_PAGE_TOKEN (رمز الصفحة الدائم). معرّف الصفحة وحساب إنستغرام يُستخرجان منه.
// يحفظ ما نُشر في مستند "meta-log"؛ في أوّل تشغيل يسجّل الموجود دون نشر.
const bigImage = (u) => String(u).replace(/^http:\/\//, 'https://').replace(/(naharnet\.com\/images\/\d+\/)w\d+(\.\w+)/i, '$1original$2').replace(/-\d{2,4}x\d{2,4}(\.(jpe?g|png|webp))(\?|$)/i, '$1$3');
import { query, mutate } from './lib.mjs';
import { readFileSync } from 'node:fs';
import { renderCard, leadText } from './ig-card.mjs';
import { SECTION_LABEL, KIND_LABEL, cardLabel } from './social-label.mjs';

// تنظيف الرمز: يزيل المسافات وأسطر النهاية وعلامات الاقتباس وبادئة "META_PAGE_TOKEN=" إن لُصقت خطأً.
const TOKEN = (process.env.META_PAGE_TOKEN || '').replace(/^\s*META_PAGE_TOKEN\s*=/, '').replace(/[\s"']/g, '');
const G = 'https://graph.facebook.com/v25.0';
const SITE = 'https://axiomplusmedia.com';
const PATHS = { news: 'news', analysis: 'analysis', opinion: 'opinion', investigation: 'investigations', special: 'special', study: 'studies' };

if (!TOKEN) {
  console.log('لا يوجد META_PAGE_TOKEN بعد؛ لا شيء يُنشر.');
  process.exit(0);
}

async function api(path, params = {}, method = 'GET') {
  const u = new URL(`${G}/${path}`);
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const r = method === 'GET' ? await fetch(`${u}?${body}`) : await fetch(u, { method, body });
  const j = await r.json();
  if (j.error) { const e = new Error(`${path}: ${j.error.message}`); e.sub = j.error.error_subcode; throw e; }
  return j;
}

let page;
try {
  page = await api('me', { fields: 'id,name,instagram_business_account' });
} catch (e) {
  console.log(`رمز فيسبوك غير صالح، تُتخطّى خطوة فيسبوك: ${e.message}`);
  process.exit(0);
}
const igId = page.instagram_business_account?.id;
console.log(`الصفحة: ${page.name}${igId ? ' + إنستغرام' : ' (بلا إنستغرام مربوط)'}`);

const log = await query(`*[_id == "meta-log"][0]{ ids, lastRun, igDay, igN, igBlockedUntil }`);
const items = await query(
  `*[_type == "article" && !(_id in path("drafts.**")) && defined(slug.current) && (workflow == "published" || !defined(workflow))] | order(coalesce(publishedAt, _createdAt) desc)[0...80]{
    _id, title, excerpt, kind, section, breaking, featured, tags, "slug": slug.current,
    "lead": array::join(body[_type == "block"][0].children[].text, ""),
    "pub": coalesce(publishedAt, _createdAt), "credit": mainImage.credit, "hasImg": defined(mainImage.asset),
    "checked": count(history[status == "image-checked"]) > 0,
    "team": count(history[defined(by) && by != "هيئة التحرير" && !(by match "المصادر الآلية*")]) > 0,
    "ref": mainImage.asset._ref, "img": mainImage.asset->url
  }`
);

if (!log) {
  await mutate([{ createIfNotExists: { _id: 'meta-log', _type: 'automationLog', ids: items.map((a) => a._id) } }]);
  console.log(`أوّل تشغيل: سُجّلت ${items.length} مادّة قائمة دون نشر.`);
  process.exit(0);
}

// 17/12/2026: صورة المصدر من نطاق مستبعد (علامة مائية أو شعار) لا تُنشر على المنصّات؛ يُنشر الخبر بلا صورة.
const lib = (await query(`*[_id=="image-library"][0]{excludedImageDomains}`)) || {};
const badHosts = (lib.excludedImageDomains || []).map((d) => String(d).toLowerCase());
const hostBad = (u) => { try { const h = new URL(u).hostname.toLowerCase(); return badHosts.some((d) => h === d || h.endsWith('.' + d)); } catch { return true; } };
for (const a of items) if (a.img && !a.img.includes('cdn.sanity.io') && hostBad(a.img)) a.img = null;
const seen = new Set(log.ids || []);
// قرار المالك (13 ديسمبر 2026): السرعة أوّلاً. يُنشر فوراً كلّ خبر صورته من المصدر نفسه (صورة الخبر الحقيقية).
// وحده الخبر الذي يحمل صورة بديلة (تعبيرية أو توضيحية أو أرشيفية) أو بلا صورة ينتظر مراجعة محرّر الصور،
// لأنّ فيسبوك وتيليغرام يحتفظان بالصورة الأولى. وأقصى انتظار 100 دقيقة.
const STANDIN = ['صورة تعبيرية', 'صورة توضيحية', 'صورة أرشيفية'];
// 17/12/2026: لا محرّر صور بعد اليوم (قرار الناشر)؛ الخبر الذي له صورة يُنشر فوراً، والذي بلا صورة ينتظر 30 دقيقة ليجد له صيّاد الصور صورة.
// 22/12/2026 (الناشر حذف منشور إنستغرام للزيدي عليه شعار): لا تُنشر صورة خبر على المنصّات قبل أن يفحصها كاشف الشعارات
// (البوّابة أو كنّاس الشعارات يسجّلانها في logo-sweep-state.checked). وصورة المصدر المربوطة (feedImage) لا تُستعمل على المنصّات أبداً.
// الخبر الذي لم تُفحص صورته بعد 45 دقيقة يُنشر بلا صورة (منشور رابط).
const LS = (await query(`*[_id=="logo-sweep-state"][0]{checked, "bad": unresolved[].id}`)) || {};
const cleared = new Set(LS.checked || []), badLogo = new Set(LS.bad || []);
const digest = (a) => /^(israeli|world)-press-/.test(a.slug || '');
const logoOk = (a) => a.kind !== 'news' || a.team || digest(a) || (a.ref && cleared.has(a._id + ':' + a.ref) && !badLogo.has(a._id));
for (const a of items) if (a.img && !logoOk(a)) a.imgWait = true;
const ready = (a) => {
  const old = Date.now() - Date.parse(a.pub) > 45 * 60 * 1000;
  if (a.imgWait) { if (!old) return false; a.img = null; }
  return a.checked || a.team || (a.kind && a.kind !== 'news') || a.hasImg || Date.now() - Date.parse(a.pub) > 30 * 60 * 1000;
};
const unseen = items.filter((a) => !seen.has(a._id) && ready(a)).reverse();
// أسلوب النشر (14 ديسمبر 2026، بحسب بيانات ناشري الأخبار):
// - منشور الصورة مع الرابط في النصّ يجلب نقرات أكثر بكثير من منشور الرابط، فيُنشر كلّ ما له صورة كمنشور صورة،
//   وما لا صورة له كمنشور رابط.
// - الدفعات المتلاحقة تخفض وصول الصفحة: منشوران في الدورة (كلّ ربع ساعة)، الأهمّ أوّلاً، والعاجل فوراً خارج الحصّة.
// - الخبر العادي الذي فاته النشر 3 ساعات لا يُنشر متأخّراً (يُسجَّل كأنّه نُشر).
// وسوم المنصّات من وسوم الخبر (قائمة الوسوم الثابتة): مسافات تتحوّل إلى _ وتُحذف الرموز.
const toHash = (t) => '#' + String(t).trim().replace(/[\s\-–]+/g, '_').replace(/[^\p{L}\p{N}_]/gu, '');
const tagHashes = (a, n) => [...new Set((a.tags || []).filter(Boolean).map(toHash))].filter((h) => h.length > 2).slice(0, n);
// "أسرار AXIOM+" مادّة خاصّة بالفريق، تُعامل كالمحتوى الأصلي في الأولوية والتنبيه.
const original = (a) => (a.kind && a.kind !== 'news') || a.section === 'asrar';
const worth = (a) => a.breaking || a.featured || original(a);
const rank = (a) => (a.breaking ? 0 : original(a) || a.featured ? 1 : 2);
const STALE = 3 * 60 * 60 * 1000;
const stale = unseen.filter((a) => !a.breaking && !original(a) && Date.now() - Date.parse(a.pub) > STALE);
const queue = unseen.filter((a) => !stale.includes(a)).sort((x, y) => rank(x) - rank(y) || Date.parse(x.pub) - Date.parse(y.pub));
const breaking = queue.filter((a) => a.breaking);
// GitHub يشغّل الدورة المجدولة كلّ ساعة إلى ساعتين ونصف فعلياً لا كلّ ربع ساعة، فتُحسب الحصّة من الوقت
// المنقضي منذ الدورة السابقة: نحو 8 موادّ لكلّ ساعة انقضت (بين 2 و16).
const sinceMin = log.lastRun ? (Date.now() - Date.parse(log.lastRun)) / 60000 : 15;
const CAP = Math.min(16, Math.max(2, Math.round(sinceMin / 7.5)));
const fresh = [...breaking, ...queue.filter((a) => !a.breaking).slice(0, CAP)];
// إنستغرام له حدّ يوميّ في Meta: المهمّ كلّه، وخبر عاديّ واحد في الدورة.
// Meta ردّت بـ"Application request limit reached" على النشر في إنستغرام، فيقتصر إنستغرام على العاجل والأصلي والمميّز.
// 16/12/2026: أوقف الناشر الربط الآلي بين فيسبوك وإنستغرام في ميتا، فصار إنستغرام لا يتلقّى إلّا ما ينشره هذا البرنامج.
// يُفتح إنستغرام لكلّ الأخبار ذات الصورة، الأهمّ أوّلاً، ضمن حدّين: 4 في الدورة، و45 في اليوم
// (ميتا تحدّد نشر إنستغرام عبر الواجهة البرمجية بعدد يوميّ، وردّت سابقاً بتجاوز حدّ الطلبات).
const today = new Date().toISOString().slice(0, 10);
let igN = log.igDay === today ? log.igN || 0 : 0, igCycle = 0;
// 16/12/2026: إنستغرام حجب النشر الآلي ("action is blocked"، الرمز 2207051) بعد أسبوع من 200 منشور منقول آلياً عن فيسبوك.
// البداية بعدد صغير (12 في اليوم) يرتفع لاحقاً. 17/12: الحجب كان غالباً ردّاً كاذباً (المنشور يُنشر)، فالتوقّف ساعتان فقط وبعد التحقّق.
const IG_CYCLE = 2, IG_DAY = 12;
let igBlockedUntil = log.igBlockedUntil || null;
const igBlocked = () => igBlockedUntil && Date.now() < Date.parse(igBlockedUntil);
const toIg = (a) => !igBlocked() && (a.breaking || (igCycle < IG_CYCLE && igN < IG_DAY));
const done = stale.map((a) => a._id);
const fbN = { photo: 0, card: 0, link: 0 }; // منشورات هذه الدورة بحسب النوع، تُجمع يومياً في fb-stats
// 25/12/2026 (الناشر: "نفذ"، مرحلة القياس): روابط فيسبوك تحمل علامة تتبّع تفرّق نوع المنشور (صورة، بطاقة، رابط)،
// والموقع يعدّ النقرات القادمة منها (src/lib/fbclicks.js). لا تغيير في عدد المنشورات في هذه المرحلة.
export const fbUrl = (url, type) => `${url}?utm_source=fb&utm_medium=social&utm_content=${type}`;
// البطاقة على فيسبوك للمحتوى الأصلي (رأي، تحليل، تحقيق، خاصّ، دراسة) وللخبر المميّز؛ الخبر العادي بصورته.
export const fbWantsCard = (a) => Boolean(a.img) && (a.featured || (a.kind && a.kind !== 'news') || a.section === 'asrar');
// نصّ منشور الصورة على فيسبوك: العنوان والموجز، ثمّ رابط الخبر، ثمّ الوسوم.
export const fbCaption = (text, url, tags = '') => `${text}\n\n🔗 الخبر كاملاً على AXIOM+:\n${url}${tags ? '\n\n' + tags : ''}`;
const photoUrl = (img) => (img.includes('cdn.sanity.io') ? `${img}?w=1200&fm=jpg&q=85` : img);

for (const a of fresh) {
  const url = `${SITE}/${PATHS[a.kind] || 'news'}/${a.slug}/`;
  // السطر الأوّل هو ما يظهر قبل "المزيد" في فيسبوك: عنوان الخبر نفسه (مسبوقاً بـ"عاجل" إن كان عاجلاً)،
  // والقسم أو النوع يصير وسماً في آخر المنشور (#إقليمي_ودولي، #رأي...) لا سطراً أوّل.
  const label = KIND_LABEL[a.kind] || SECTION_LABEL[a.section] || '';
  const head = a.breaking ? `🔴 عاجل | ${a.title}` : a.title;
  const short = a.excerpt ? (a.excerpt.length > 220 ? a.excerpt.slice(0, 220).replace(/\s+\S*$/, '') + '…' : a.excerpt) : '';
  const text = [head, short].filter(Boolean).join('\n\n');
  // فيسبوك: وسم القسم ثم وسم أو وسمان من موضوع الخبر؛ إنستغرام: وسم القسم وحتى 5 وسوم.
  const secTag = label ? [toHash(label)] : [];
  const fbTags = [...new Set([...secTag, ...tagHashes(a, 2)])].join(' ');
  const igTags = [...new Set([...secTag, ...tagHashes(a, 5)])].join(' ');
  try {
    if (a.img && !a.img.includes('cdn.sanity.io')) a.img = bigImage(a.img);
    // 25/12/2026 (الناشر: "لماذا هبطت الزيارات؟"): الرابط في أوّل تعليق (16/12) فشل في كلّ منشور منذ 18/12
    // ("(#200) You do not have sufficient permissions")، وكان تعديل النصّ بعده يُنقذ الرابط، حتى صار فيسبوك يرفض
    // التعديل أيضاً منذ 22/12 لكثرة الطلبات ("We limit how often you can post")، فنُشرت الأخبار بلا رابط وهبطت الزيارات
    // نحو الثلثين. صار الرابط في نصّ منشور الصورة من البداية: طلب واحد، والرابط حاضر دائماً.
    let type = a.img ? 'photo' : 'link';
    if (a.img && fbWantsCard(a)) {
      try {
        const file = await renderCard({ img: photoUrl(a.img), label: cardLabel(a), title: a.title, lead: leadText(a.lead || a.excerpt) });
        const fd = new FormData();
        fd.append('source', new Blob([readFileSync(file)], { type: 'image/jpeg' }), 'card.jpg');
        fd.append('caption', fbCaption(text, fbUrl(url, 'card'), fbTags));
        fd.append('access_token', TOKEN);
        const up = await (await fetch(`${G}/${page.id}/photos`, { method: 'POST', body: fd })).json();
        if (up.error) throw new Error(up.error.message);
        type = 'card';
      } catch (e) { console.error(`بطاقة فيسبوك ${a._id}: ${e.message}`); }
    }
    if (type === 'photo') await api(`${page.id}/photos`, { url: photoUrl(a.img), caption: fbCaption(text, fbUrl(url, 'photo'), fbTags) }, 'POST');
    else if (type === 'link') await api(`${page.id}/feed`, { message: fbTags ? `${text}\n\n${fbTags}` : text, link: fbUrl(url, 'link') }, 'POST');
    fbN[type]++;
  } catch (e) {
    console.error(`فيسبوك ${a._id}: ${e.message}`);
    // إن رُفضت الصورة، نعود إلى منشور الرابط حتى لا يضيع الخبر.
    if (a.img) {
      try { await api(`${page.id}/feed`, { message: text, link: fbUrl(url, 'link') }, 'POST'); fbN.link++; } catch (e2) { console.error(`فيسبوك (رابط) ${a._id}: ${e2.message}`); }
    }
  }
  if (igId && a.img && toIg(a)) {
    try {
      const caption = `${text}\n\nالخبر كاملاً على axiomplusmedia.com (الرابط في الصفحة)${igTags ? '\n\n' + igTags : ''}`.slice(0, 2100);
      // 16/12/2026: بطاقة بقالب الناشر المعتمد (scripts/ig-card.mjs). إنستغرام يحتاج رابطاً عامّاً للصورة،
      // فتُرفع البطاقة صورةً غير منشورة إلى صفحة فيسبوك، ويُؤخذ رابطها، ثمّ تُحذف بعد النشر.
      // إن تعذّر رسم البطاقة يُنشر الخبر بصورته كما كان، حتى لا يتوقّف إنستغرام.
      let imageUrl = a.img.includes('cdn.sanity.io') ? `${a.img}?w=1080&h=1350&fit=crop&fm=jpg` : a.img, tmpPhoto = null;
      try {
        const file = await renderCard({ img: photoUrl(a.img), label: cardLabel(a), title: a.title, lead: leadText(a.lead || a.excerpt) });
        const fd = new FormData();
        fd.append('source', new Blob([readFileSync(file)], { type: 'image/jpeg' }), 'card.jpg');
        fd.append('published', 'false');
        fd.append('access_token', TOKEN);
        const up = await (await fetch(`${G}/${page.id}/photos`, { method: 'POST', body: fd })).json();
        if (up.error) throw new Error(up.error.message);
        tmpPhoto = up.id;
        const info = await api(up.id, { fields: 'images' });
        imageUrl = (info.images || []).sort((x, y) => y.width - x.width)[0]?.source || imageUrl;
      } catch (e) { console.error(`بطاقة إنستغرام ${a._id}: ${e.message}`); }
      try {
        const c = await api(`${igId}/media`, { image_url: imageUrl, caption }, 'POST');
        // ننتظر جاهزية الحاوية (حتى دقيقة) بدل انتظار ثابت.
        for (let i = 0; i < 10; i++) {
          const st = await api(c.id, { fields: 'status_code' });
          if (st.status_code === 'FINISHED') break;
          if (st.status_code === 'ERROR') throw new Error('رفض إنستغرام الصورة');
          await new Promise((res) => setTimeout(res, 6000));
        }
        // 17/12/2026: إنستغرام ردّ بـ"action is blocked" مع أنّ المنشور نُشر فعلاً، فتكرّر خبر عند إعادة المحاولة.
        // لا يُعاد نشر الحاوية نفسها أبداً، وعند الخطأ تُسأل الحاوية عن حالتها: PUBLISHED يعني أنّ النشر تمّ.
        try { await api(`${igId}/media_publish`, { creation_id: c.id }, 'POST'); }
        catch (e) {
          // 17/12: حالة الحاوية تتأخّر في التحوّل إلى PUBLISHED، فنسأل حتى 40 ثانية، ثمّ نتحقّق من آخر منشورات الحساب نفسها.
          let ok = false;
          for (let i = 0; i < 5 && !ok; i++) {
            await new Promise((res) => setTimeout(res, 8000));
            const st = await api(c.id, { fields: 'status_code' }).catch(() => ({}));
            if (st.status_code === 'PUBLISHED') ok = true;
          }
          if (!ok) {
            const recent = await api(`${igId}/media`, { fields: 'caption,timestamp', limit: '5' }).catch(() => ({ data: [] }));
            ok = (recent.data || []).some((m) => (m.caption || '').includes(a.title.slice(0, 40)) && Date.now() - Date.parse(m.timestamp) < 15 * 60000);
          }
          if (!ok) throw e;
          console.log(`إنستغرام ${a._id}: ردّ بخطأ لكنّ المنشور نُشر فعلاً.`);
        }
        igN++; igCycle++;
      } finally {
        if (tmpPhoto) { try { await api(tmpPhoto, {}, 'DELETE'); } catch {} }
      }
    } catch (e) {
      console.error(`إنستغرام ${a._id}: ${e.message}`);
      if (e.sub === 2207051) { igBlockedUntil = new Date(Date.now() + 2 * 3600e3).toISOString(); console.error('إنستغرام ردّ بالحجب ولم يُنشر المنشور: يتوقّف ساعتين.'); }
    }
  }
  done.push(a._id);
  // تباعد بين المنشورات داخل الدورة حتى لا تظهر دفعة واحدة متلاصقة في صفحة المتابعين.
  await new Promise((res) => setTimeout(res, 12000));
}

await mutate([{ patch: { id: 'meta-log', set: { ids: [...done, ...(log.ids || [])].slice(0, 600), lastRun: new Date().toISOString(), igDay: today, igN, igBlockedUntil } } }]);
// عدد منشورات فيسبوك في اليوم بحسب النوع (UTC)، لمقارنتها بالنقرات التي يعدّها الموقع.
{
  const k = 'd' + today.replace(/-/g, '');
  const m = [{ createIfNotExists: { _id: 'fb-stats', _type: 'automationLog' } }, { patch: { id: 'fb-stats', setIfMissing: { [k]: { photo: 0, card: 0, link: 0 } } } }];
  for (const t of ['photo', 'card', 'link']) if (fbN[t]) m.push({ patch: { id: 'fb-stats', inc: { [`${k}.${t}`]: fbN[t] } } });
  await mutate(m);
}
console.log(`نُشرت ${done.length} مادّة على فيسبوك/إنستغرام (صورة ${fbN.photo}، بطاقة ${fbN.card}، رابط ${fbN.link}).`);
