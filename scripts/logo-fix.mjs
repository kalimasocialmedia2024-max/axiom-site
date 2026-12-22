// فحص الشعارات المطبوعة على صور الأخبار وإزالتها بالقصّ (22/12/2026، الناشر: "الشعارات واللوغوات تعود").
// الفحص بنموذج رؤية في axiom-studio (/api/logo-check). القصّ يجرّب حذف شريط من الأسفل أو الأعلى أو كليهما،
// ثمّ يُعاد الفحص على الصورة المقصوصة، ولا تُقبل إلّا نظيفة وبعرض 500 بكسل على الأقلّ.
import { assetUrl } from './gate-rules.mjs';

const STUDIO = 'https://axiom-studio.kalimasocialmedia2024.workers.dev/api/logo-check?u=';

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
