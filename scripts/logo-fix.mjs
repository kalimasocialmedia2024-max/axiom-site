// فحص الشعارات المطبوعة على صور الأخبار وإزالتها بالقصّ (22/12/2026، الناشر: "الشعارات واللوغوات تعود").
// الفحص بنموذج رؤية في axiom-studio (/api/logo-check). القصّ يجرّب حذف شريط من الأسفل أو الأعلى أو كليهما،
// ثمّ يُعاد الفحص على الصورة المقصوصة، ولا تُقبل إلّا نظيفة وبعرض 500 بكسل على الأقلّ.
import { assetUrl } from './gate-rules.mjs';
import { imageFixer } from './image-fix.mjs';
import { words, GENERIC } from './image-hunt-rules.mjs';

const STUDIO = 'https://axiom-studio.kalimasocialmedia2024.workers.dev/api/logo-check?u=';
const PICK = 'https://axiom-studio.kalimasocialmedia2024.workers.dev/api/pick-image';

export async function logoCheck(ref) {
  const u = assetUrl(ref); if (!u) return null;
  try { const r = await fetch(STUDIO + encodeURIComponent(u), { signal: AbortSignal.timeout(25000) }); return r.ok ? await r.json() : null; } catch { return null; }
}

// شرائط القصّ بالترتيب: توقيع الوكالة وشريط الأخبار في الأسفل غالباً، وشعار القناة في الأعلى أحياناً.
export function cropRects(w, h) {
  const b = Math.round(h * 0.12), t = Math.round(h * 0.14);
  return [
    { side: 'الأسفل', rect: [0, 0, w, h - b] },
    { side: 'الأعلى', rect: [0, t, w, h - t] },
    { side: 'الأعلى والأسفل', rect: [0, t, w, h - t - b] },
  ];
}

export async function tryCrop(ref, env) {
  const u = assetUrl(ref), m = /-(\d+)x(\d+)-\w+$/.exec(String(ref || ''));
  if (!u || !m) return null;
  const w = +m[1], h = +m[2];
  if (w < 500) return null;
  for (const c of cropRects(w, h)) {
    try {
      const img = await fetch(`${u}?rect=${c.rect.join(',')}&fm=jpg&q=92`);
      if (!img.ok) continue;
      const up = await fetch(`https://${env.P}.api.sanity.io/v2023-10-01/assets/images/${env.D}?filename=nologo-${Date.now()}.jpg`, { method: 'POST', headers: { Authorization: `Bearer ${env.TOK}`, 'Content-Type': 'image/jpeg' }, body: Buffer.from(await img.arrayBuffer()) });
      const doc = (await up.json()).document;
      if (!doc?._id) continue;
      const v = await logoCheck(doc._id);
      if (v && !v.overlay) return { ref: doc._id, w: doc.metadata?.dimensions?.width || w, side: c.side };
    } catch { /* نجرّب القصّ التالي */ }
  }
  return null;
}

// 22/12/2026 (الناشر: "قصّ فوري وتبديل فوري، لا يوجد خبر لا نستطيع إيجاد صورة له"): ما لا يُزال بالقصّ تُستبدل صورته فوراً:
// (1) صورة الفريق للشخص، أو صورة الحدث نفسه من منفذ آخر (imageFixer)؛ (2) صورة سابقة على الموقع لموضوع الخبر نفسه
// (كلمتان خاصّتان مشتركتان على الأقلّ في العنوان، أو كلمة واحدة طويلة في القسم نفسه). وكلّ بديل يُفحص بدوره.
export async function replaceImage(a, { query, env, badHosts = [], noHotlink = [], skip = [] }) {
  const bad = new Set([a.ref, ...skip].filter(Boolean));
  try {
    const fix = await imageFixer({ query, env, badHosts, noHotlink, rejected: [] });
    const f = await fix({ ...a, ref: null });
    if (f?.ref && !bad.has(f.ref)) { const v = await logoCheck(f.ref); if (v && !v.overlay) return f; if (v?.overlay) { const c = await tryCrop(f.ref, env); if (c) return { ...f, ref: c.ref, mainImage: { ...f.mainImage, asset: { _type: 'reference', _ref: c.ref } }, note: f.note + '، مقصوصة' }; } }
  } catch (e) { console.error('  بديل imageFixer:', e.message); }
  const mine = words(a.title).filter((w) => !GENERIC.has(w));
  if (!mine.length) return null;
  const since = new Date(Date.now() - 120 * 864e5).toISOString();
  const pool = (await query(`*[_type=="article" && !(_id in path("drafts.**")) && workflow=="published" && _id != $id && defined(mainImage.asset) && coalesce(publishedAt,_createdAt) > $since] | order(publishedAt desc)[0...600]{title, section, "ref": mainImage.asset._ref, "w": mainImage.asset->metadata.dimensions.width}`, { id: a._id, since })) || [];
  // مرشّحون بالكلمات المشتركة، ثمّ يختار نموذج لغوي ما يناسب فعلاً (الشخص نفسه أو المكان نفسه أو الحدث نفسه)، أو لا شيء.
  // 22/12/2026: المطابقة بالكلمات وحدها وضعت صورة مورينيو على خبر شركة سعودية بسبب كلمة "ريال".
  const cands = pool.filter((p) => !bad.has(p.ref) && (p.w || 0) >= 500).map((p) => { const B = new Set(words(p.title)); return { ...p, n: mine.filter((w) => B.has(w)).length }; })
    .filter((p) => p.n >= 1).sort((x, y) => y.n - x.n || (x.section === a.section ? -1 : 1)).slice(0, 12);
  if (!cands.length) return null;
  let pick = -1;
  try { const r = await fetch(PICK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: a.title, candidates: cands.map((c) => c.title) }), signal: AbortSignal.timeout(30000) }); pick = r.ok ? (await r.json()).pick : -1; } catch { pick = -1; }
  const p = cands[pick];
  if (p) {
    const v = await logoCheck(p.ref);
    if (v && !v.overlay) return { mainImage: { _type: 'image', asset: { _type: 'reference', _ref: p.ref }, credit: 'صورة أرشيفية' }, ref: p.ref, w: p.w, credit: 'صورة أرشيفية', note: `صورة أرشيفية لموضوع الخبر: ${p.title.slice(0, 60)}` };
  }
  return null;
}
