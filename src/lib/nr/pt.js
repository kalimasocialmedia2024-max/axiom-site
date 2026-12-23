// تحويل نصّ المادّة بين Portable Text (صيغة التخزين) وHTML (صيغة المحرّر)، في الاتّجاهين.
// يُستعمل على الخادم (عرض المحرّر) وفي المتصفّح (الحفظ)، فلا يعتمد على DOM خادمياً.

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// علامات تُعرض وسوماً span بصنف pt-<اسم>، كما في قوالب الموقع
export const MARK_SPANS = ['big', 'small', 'c-red', 'c-blue', 'c-green', 'c-gray'];
export const key = () => Math.random().toString(36).slice(2, 14);

function spansHtml(block) {
  const defs = new Map((block.markDefs || []).map((d) => [d._key, d]));
  return (block.children || []).map((c) => {
    let t = esc(c.text || '').replace(/\n/g, '<br>');
    for (const m of c.marks || []) {
      if (m === 'strong') t = `<strong>${t}</strong>`;
      else if (m === 'em') t = `<em>${t}</em>`;
      else if (m === 'underline') t = `<u>${t}</u>`;
      else if (m === 'strike-through') t = `<s>${t}</s>`;
      else if (m === 'mark') t = `<mark class="pt-mark">${t}</mark>`;
      else if (MARK_SPANS.includes(m)) t = `<span class="pt-${m}">${t}</span>`;
      else if (defs.get(m)?._type === 'link') t = `<a href="${esc(defs.get(m).href)}">${t}</a>`;
      else if (defs.get(m)?._type === 'footnote') t = `<span class="pt-fn" data-note="${esc(defs.get(m).text || '')}">${t}</span>`;
    }
    return t;
  }).join('');
}

export function ptToHtml(body, imgUrl = () => '') {
  const out = [];
  let list = null;
  for (const b of body || []) {
    if (b?._type === 'block' && b.listItem) {
      const tag = b.listItem === 'number' ? 'ol' : 'ul';
      if (list !== tag) { if (list) out.push(`</${list}>`); out.push(`<${tag}>`); list = tag; }
      out.push(`<li>${spansHtml(b)}</li>`);
      continue;
    }
    if (list) { out.push(`</${list}>`); list = null; }
    if (b?._type === 'block') {
      const tag = /^h[2-4]$/.test(b.style) ? b.style : b.style === 'blockquote' ? 'blockquote' : 'p';
      const cls = b.style === 'lead' || b.style === 'small' ? ` class="${b.style}"` : '';
      out.push(`<${tag}${cls}>${spansHtml(b) || '<br>'}</${tag}>`);
    } else if (b?._type === 'image') {
      const ref = b.asset?._ref || '';
      out.push(`<figure contenteditable="false" data-ref="${esc(ref)}" data-caption="${esc(b.caption || '')}" data-credit="${esc(b.credit || '')}" data-alt="${esc(b.alt || '')}"><img src="${esc(imgUrl(ref))}" alt=""><figcaption>${esc([b.caption, b.credit].filter(Boolean).join(' · '))}</figcaption></figure>`);
    } else if (b?._type) {
      // كتل خاصّة (رسوم، أدلّة...) تُحفظ كما هي ولا تُعدَّل في المحرّر
      out.push(`<div class="nr-raw" contenteditable="false" data-raw="${esc(JSON.stringify(b))}">[${esc(b._type)}]</div>`);
    }
  }
  if (list) out.push(`</${list}>`);
  return out.join('\n');
}

// HTML ← DOM (في المتصفّح): يعيد Portable Text
export function domToPt(root) {
  const blocks = [];
  const inline = (node, marks, defs, children) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.nodeValue) children.push({ _type: 'span', _key: key(), text: n.nodeValue.replace(/\u00a0/g, ' '), marks: [...marks] }); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') { children.push({ _type: 'span', _key: key(), text: '\n', marks: [...marks] }); continue; }
      let m = marks;
      const cl = n.classList || { contains: () => false };
      if (tag === 'strong' || tag === 'b') m = [...marks, 'strong'];
      else if (tag === 'em' || tag === 'i') m = [...marks, 'em'];
      else if (tag === 'u') m = [...marks, 'underline'];
      else if (tag === 's' || tag === 'strike' || tag === 'del') m = [...marks, 'strike-through'];
      else if (tag === 'mark') m = [...marks, 'mark'];
      else if (tag === 'a' && n.getAttribute('href')) { const k = key(); defs.push({ _type: 'link', _key: k, href: n.getAttribute('href') }); m = [...marks, k]; }
      else if (tag === 'span' && cl.contains('pt-fn')) { const k = key(); defs.push({ _type: 'footnote', _key: k, text: n.dataset.note || '' }); m = [...marks, k]; }
      else if (tag === 'span' || tag === 'font') {
        const c = MARK_SPANS.find((x) => cl.contains('pt-' + x));
        if (c) m = [...marks.filter((x) => !(c.startsWith('c-') && x.startsWith('c-'))), c];
      }
      inline(n, m, defs, children);
    }
  };
  const block = (el, style = 'normal', extra = {}) => {
    const defs = [], children = [];
    inline(el, [], defs, children);
    // دمج المقاطع المتجاورة بالعلامات نفسها، وحذف الأسطر الفارغة في الطرفين
    const merged = [];
    for (const c of children) {
      const last = merged[merged.length - 1];
      if (last && last.marks.join() === c.marks.join()) last.text += c.text; else merged.push(c);
    }
    if (merged.length) { merged[0].text = merged[0].text.replace(/^\n+/, ''); merged[merged.length - 1].text = merged[merged.length - 1].text.replace(/\n+$/, ''); }
    const real = merged.filter((c) => c.text !== '');
    if (!real.length) return;
    blocks.push({ _type: 'block', _key: key(), style, markDefs: defs.filter((d) => real.some((c) => c.marks.includes(d._key))), children: real, ...extra });
  };
  for (const el of root.children) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'figure' && el.dataset.ref) blocks.push({ _type: 'image', _key: key(), asset: { _type: 'reference', _ref: el.dataset.ref }, ...(el.dataset.caption ? { caption: el.dataset.caption } : {}), ...(el.dataset.credit ? { credit: el.dataset.credit } : {}), ...(el.dataset.alt ? { alt: el.dataset.alt } : {}) });
    else if (el.dataset?.raw) { try { blocks.push(JSON.parse(el.dataset.raw)); } catch {} }
    else if (tag === 'ul' || tag === 'ol') for (const li of el.querySelectorAll(':scope > li')) block(li, 'normal', { listItem: tag === 'ol' ? 'number' : 'bullet', level: 1 });
    else if (/^h[2-4]$/.test(tag)) block(el, tag);
    else if (tag === 'blockquote') block(el, 'blockquote');
    else block(el, el.classList?.contains('lead') ? 'lead' : el.classList?.contains('small') ? 'small' : 'normal');
  }
  return blocks;
}
