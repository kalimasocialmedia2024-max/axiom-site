// يجلب الأخبار من مصادر RSS المسجّلة في لوحة التحرير ("مصادر الأخبار الآلية")
// ويضعها مسوّدات في طابور "أخبار واردة من المصادر". لا يُنشر شيء آلياً.
import { deskFor } from './desk.mjs';
// صور مصغّرة في الخلاصات: نطلب الأصل (نهارنت: /w140.jpeg → /original.jpeg؛ ووردبريس: -150x150.jpg → .jpg).
const bigImage = (u) => String(u)
  .replace(/^http:\/\//, 'https://')
  .replace(/(naharnet\.com\/images\/\d+\/)w\d+(\.\w+)/i, '$1original$2')
  .replace(/-\d{2,4}x\d{2,4}(\.(jpe?g|png|webp))(\?|$)/i, '$1$3');
import { query, mutate, hash, key, plain, decode } from './lib.mjs';
import { articleText, realLink } from './article-text.mjs';

const UA = 'Mozilla/5.0 (compatible; AXIOMPlusNewsBot/1.0; +https://axiomplusmedia.com)';
const MAX_AGE_H = 3;

function tag(block, names) {
  for (const n of names) {
    const m = block.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i'));
    if (m && m[1].trim()) return m[1].trim();
  }
  return '';
}

function image(b) {
  const m =
    b.match(/<media:content[^>]*url=["']([^"']+)["'][^>]*>/i) ||
    b.match(/<media:thumbnail[^>]*url=["']([^"']+)/i) ||
    b.match(/<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image/i) ||
    b.match(/<enclosure[^>]*type=["']image[^>]*url=["']([^"']+)/i) ||
    decode(b).match(/<img[^>]*src=["'](https?:[^"']+)/i);
  return m ? decode(m[1]).trim() : '';
}

function parse(xml) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map((b) => {
    let link = decode(tag(b, ['link'])).trim();
    if (!link) {
      const alt = b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/i) || b.match(/<link[^>]*href=["']([^"']+)/i);
      link = alt ? decode(alt[1]) : '';
    }
    if (!link) link = decode(tag(b, ['guid', 'id']));
    const date = tag(b, ['pubDate', 'published', 'updated', 'dc:date']);
    return {
      title: plain(tag(b, ['title']), 300),
      link: link.trim(),
      summary: plain(tag(b, ['description', 'summary', 'content:encoded', 'content']), 900),
      date: date ? new Date(decode(date)) : null,
      image: image(b),
    };
  }).filter((i) => i.title && i.link);
}

// تشغيل مهامّ بالتوازي بعدد محدود.
async function pool(list, n, fn) {
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
    while (k < list.length) await fn(list[k++]);
  }));
}

// استخراج نصّ الخبر من صفحته: فقرات <p> داخل <article> أو جسم المقال، مع إسقاط القوائم والتذييل والإعلانات.
// نصّ الخبر من بيانات JSON-LD (articleBody) التي تضعها مواقع كثيرة، منها الوكالة الوطنية والمؤسّسة اللبنانية للإرسال.



async function get(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }, signal: ctl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

// فكّ روابط Google News المشفّرة إلى رابط المقال الأصلي، بالطريقة التي تستعملها صفحة Google News نفسها:
// نقرأ توقيع الرابط وختمه الزمني من صفحة المقال، ثمّ نطلب الرابط الأصلي من خدمة batchexecute.

const feeds = await query(`*[_type == "feedSource" && active != false && !(_id in path("drafts.**"))]{_id, name, url, section, lang, limit, seen}`);
console.log(`المصادر المفعّلة: ${feeds.length}`);
let total = 0;

for (const f of feeds) {
  const now = new Date().toISOString();
  try {
    const items = parse(await get(f.url));
    const seen = new Set(f.seen || []);
    const fresh = items
      .filter((i) => !seen.has(hash(i.link)))
      .filter((i) => !i.date || isNaN(i.date) || Date.now() - i.date.getTime() < MAX_AGE_H * 3600e3)
      .slice(0, f.limit || 6);

    // نجلب صفحة كلّ خبر (عدا روابط Google News) لاستخراج نصّه الكامل وصورته، مرجعاً للمحرّر:
    // يُحفظ في feedText ولا يُنشر كما هو. بلا أيّ نموذج ذكاء اصطناعي.
    // روابط Google News تُفكّ أوّلاً إلى رابط المقال الأصلي (بتوازٍ محدود كي لا يحظرنا Google).
    await pool(fresh.filter((i) => /news\.google\./.test(i.link)), 2, async (i) => {
      i.real = await realLink(i.link);
      await new Promise((r) => setTimeout(r, 400));
    });

    await pool(fresh.filter((i) => !/news\.google\./.test(i.link) || i.real), 6, async (i) => {
      try {
        const h = await get(i.real || i.link);
        // صورة الصفحة (og:image) هي عادةً النسخة الكبيرة من صورة الخبر، وصورة الخلاصة مصغّرة باهتة:
        // نفضّل صورة الصفحة دائماً، ونستبعد الشعارات والصور الافتراضية.
        const m = h.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)/i) || h.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
        if (m && !/logo|default|placeholder|no-?image|share-image|social-share|banner/i.test(m[1])) i.image = decode(m[1]).trim();
        const text = articleText(h);
        if (text && text.length > (i.summary || '').length + 80) i.text = text;
      } catch {}
    });

    const muts = fresh.map((i) => {
      const id = `feed-${hash(i.link)}`;
      return {
        createIfNotExists: {
          _id: `drafts.${id}`,
          _type: 'article',
          kind: 'news',
          section: f.section,
          desk: deskFor({ title: i.title, feedSummary: i.summary, section: f.section }),
          // عناوين Google News تنتهي باسم الوسيلة (" - الميادين"): يُحذف.
          title: (/news\.google\./.test(i.link) ? i.title.replace(/\s+[-–]\s+[^-–]{2,60}$/, '') : i.title).slice(0, 160),
          feedSummary: i.summary || i.title,
          ...(i.text ? { feedText: i.text } : {}),
          source: f.name,
          sourceUrl: i.real || i.link,
          // صور LBCI لقطات من البثّ عليها شعار القناة وشريطها: لا تُمرَّر إلى المحرّرين (يلجؤون إلى المكتبة أو ويكيميديا).
          ...(i.image && !/lbc/i.test(f.name) && !/lbcgroup\.tv/i.test(i.image) ? { feedImage: bigImage(i.image) } : {}),
          feedLang: f.lang || 'ar',
          breaking: false,
          featured: false,
          workflow: 'incoming',
          history: [{ _key: key(), _type: 'object', status: 'incoming', by: `المصادر الآلية: ${f.name}`, at: now }],
        },
      };
    });
    // لا يُعاد إنشاء خبر نُشر أو حُذف: نحفظ بصمات الروابط في المصدر نفسه.
    const stale = items.filter((i) => i.date && !isNaN(i.date) && Date.now() - i.date.getTime() >= MAX_AGE_H * 3600e3);
    const newSeen = [...fresh, ...stale].map((i) => hash(i.link)).concat(f.seen || []);
    const uniq = [...new Set(newSeen)].slice(0, 400);
    await mutate([...muts, { patch: { id: f._id, set: { lastRun: now, lastStatus: `تمّ: ${items.length} في الخلاصة، ${fresh.length} جديدة`, lastCount: fresh.length, seen: uniq } } }]);
    total += fresh.length;
    console.log(`✓ ${f.name}: ${fresh.length} جديدة من ${items.length}`);
  } catch (e) {
    console.log(`✗ ${f.name}: ${e.message}`);
    await mutate([{ patch: { id: f._id, set: { lastRun: now, lastStatus: `خطأ: ${String(e.message).slice(0, 120)}`, lastCount: 0 } } }]).catch(() => {});
  }
}
console.log(`المجموع: ${total} خبراً جديداً`);

// تصنيف ما سبق وروده بلا مكتب (مرّة واحدة لكلّ خبر).
const untagged = await query(`*[_type == "article" && workflow == "incoming" && !defined(desk)][0...1500]{_id, title, feedSummary, section}`);
for (let i = 0; i < untagged.length; i += 100) {
  await mutate(untagged.slice(i, i + 100).map((a) => ({ patch: { id: a._id, set: { desk: deskFor(a) } } })));
}
if (untagged.length) console.log(`صُنّف ${untagged.length} خبراً وارداً على المكاتب.`);

// تنظيف: حذف الأخبار الواردة التي لم يعالجها أحد بعد 6 ساعات (يبقى عدد المستندات ضمن الخطّة المجانية).
// الاستثناء: الصحافة الإسرائيلية تبقى 30 ساعة لأن الموجز اليومي يُكتب منها (محرّر الصحافة العالمية، 12:07).
// لا يمسّ أيّ خبر منشور أو محرَّر أو محجوز: الحالة "incoming" فقط، وفي المسوّدات فقط.
const cutoff = new Date(Date.now() - 6 * 3600e3).toISOString();
const cutoffIl = new Date(Date.now() - 30 * 3600e3).toISOString();
// 22/12/2026: وموادّ موجز الصحافة العالمية (قسم world-press والصحف الأجنبية الكبرى) تبقى 30 ساعة كذلك، فالموجز يُكتب ظهراً من صحف الليلة.
const IL = ['هآرتس', 'هآرتس (رأي)', 'جيروزاليم بوست', 'معاريف', 'يسرائيل هيوم', 'يديعوت أحرونوت (واي نت)', 'تايمز أوف إسرائيل',
  'نيويورك تايمز', 'الغارديان', 'لوموند', 'المونيتور', 'ساوث تشاينا مورنينغ بوست', 'ذا هندو', 'إنديان إكسبرس', 'CGTN', 'غلوبال تايمز', 'تشاينا ديلي', 'تاس'];
const old = await query(`*[_type == "article" && workflow == "incoming" && _id in path("drafts.**") && ((!(source in $il) && section != "world-press" && _createdAt < $c) || ((source in $il || section == "world-press") && _createdAt < $ci))][0...1000]._id`, { c: cutoff, ci: cutoffIl, il: IL });
for (let i = 0; i < old.length; i += 100) {
  await mutate(old.slice(i, i + 100).map((id) => ({ delete: { id } })));
}
if (old.length) console.log(`حُذف ${old.length} خبراً وارداً تجاوز مهلته دون معالجة.`);
