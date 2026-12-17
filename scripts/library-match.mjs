// مطابقة "مكتبة الصور" (archivePhoto) مع عنوان الخبر. مشتركة بين حارس الصور والبوّابة.
export function libraryMatcher(library) {
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // الاسم الذي يبدأ بـ@ في "أسماء أخرى" يُطابَق في أخبار القسم المحلّي فقط (مثل @سلام، @بري، @عون: كلمات عامّة خارج لبنان).
  // "@*" في "أسماء أخرى" تجعل المدخل كلّه للأخبار المحلّية فقط (مثل قوى الأمن الداخلي، المنخفضات الجوية في لبنان).
  // "!local" أو "!sports" (وأيّ قسم) في "أسماء أخرى": لا يُستعمل المدخل في أخبار ذلك القسم (صور الدول لا تصلح لخبر لبناني أو رياضي).
  const terms = library.flatMap((e) => { const allLocal = (e.aliases || []).some((x) => x.trim() === '@*'); const notIn = (e.aliases || []).filter((x) => x.trim().startsWith('!')).map((x) => x.trim().slice(1)); return [e.name, ...(e.aliases || [])].filter((x) => x && x.trim() !== '@*' && !x.trim().startsWith('!')).map((raw) => {
    const localOnly = allLocal || raw.trim().startsWith('@');
    const t = raw.trim().replace(/^@/, '');
    return { e, localOnly, notIn, len: t.length, re: new RegExp(`(^|[\\s"«(:،-])${t.length > 2 ? '[وفبل]?' : ''}${esc(t)}(?=$|[\\s:"»)،.؛!?-])`) };
  }); });
  const findLib = (title, section) => {
    let best = null;
    for (const t of terms) {
      if (t.localOnly && section !== 'local') continue;
      if (t.notIn.includes(section)) continue;
      const m = t.re.exec(title || '');
      if (m && (!best || m.index < best.i || (m.index === best.i && t.len > best.len))) best = { e: t.e, i: m.index, len: t.len };
    }
    return best?.e || null;
  };
  return findLib;
}
