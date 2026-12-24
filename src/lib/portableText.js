import { sanityImg } from './imgurl.js';
// تحويل نصّ Sanity (Portable Text) إلى HTML بقواعد القوالب المعتمدة.
// يعيد أيضاً عناوين المحاور (لجداول المحتويات) والهوامش (للدراسات).

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const safeHref = (h = '') => (/^(https?:|mailto:|\/|#)/i.test(h) ? h : '#');

export function renderBody(blocks = [], opts = {}) {
  // narrative: قالب المقال (الرأي) سرد لا محاور مرقّمة. العناوين بخطّ العناوين وأحمر الهوية،
  // ويُكتشف العنوان برمجياً: سطر قصير قائم وحده بلا علامة ترقيم في آخره يليه نصّ أطول؛
  // والسطر القصير الأوّل يصير افتتاحية، والبيت أو الاقتباس القائم وحده اقتباساً بارزاً،
  // والأسطر الفارغة تُحذف. نصّ الكاتب لا يُمسّ.
  const { numberH2 = false, inlineAdAfter = 0, adHtml = '', narrative = false } = opts;
  const quoteLine = (t) => t.length <= 140 && /^[«"“].+[»"”][.،:]?$/.test(t);
  const txt = (b) => (b && b._type === 'block' && !b.listItem ? (b.children || []).map((c) => c.text || '').join('').trim() : '');
  const realBlocks = narrative ? blocks.filter((b) => b._type !== 'block' || b.listItem || txt(b)) : blocks;
  const autoHead = (t, i) => t.length <= 55 && !/[.،:؛!?؟…»"”)]$/.test(t) && txt(realBlocks[i + 1]).length > 0 && txt(realBlocks[i + 1]).length + txt(realBlocks[i + 2]).length > t.length * 2;
  const out = [];
  const headings = [];
  const footnotes = [];
  let list = null;
  let paraCount = 0;
  let adDone = !inlineAdAfter || !adHtml;
  let axis = 0;

  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };

  const spans = (block) => {
    const defs = Object.fromEntries((block.markDefs || []).map((d) => [d._key, d]));
    return (block.children || [])
      .map((child) => {
        let html = esc(child.text || '').replace(/\n/g, '<br>');
        let note = '';
        for (const m of child.marks || []) {
          if (m === 'strong') html = `<strong>${html}</strong>`;
          else if (m === 'em') html = `<em>${html}</em>`;
          else if (m === 'underline') html = `<u>${html}</u>`;
          else if (m === 'strike-through') html = `<s>${html}</s>`;
          else if (m === 'mark') html = `<mark class="pt-mark">${html}</mark>`;
          else if (m === 'big' || m === 'small' || /^c-(red|blue|green|gray)$/.test(m)) html = `<span class="pt-${m}">${html}</span>`;
          else if (defs[m]?._type === 'link') {
            const ext = /^https?:/i.test(defs[m].href || '');
            html = `<a href="${esc(safeHref(defs[m].href))}"${ext ? ' target="_blank" rel="noopener"' : ''}>${html}</a>`;
          } else if (defs[m]?._type === 'footnote') {
            footnotes.push(defs[m].text || '');
            const n = footnotes.length;
            note = `<sup class="fn"><a href="#fn-${n}" id="fnref-${n}">${n}</a></sup>`;
          }
        }
        return html + note;
      })
      .join('');
  };

  for (let bi = 0; bi < realBlocks.length; bi++) {
    const b = realBlocks[bi];
    if (b._type === 'block') {
      const style = b.style || 'normal';
      if (b.listItem) {
        const tag = b.listItem === 'number' ? 'ol' : 'ul';
        if (list !== tag) {
          closeList();
          out.push(`<${tag} class="prose-list">`);
          list = tag;
        }
        out.push(`<li>${spans(b)}</li>`);
        continue;
      }
      closeList();
      const inner = spans(b);
      const plain = (b.children || []).map((c) => c.text || '').join('').trim();
      if (!plain) continue;
      // فقرة كاملة وُضعت خطأً بنمط "عنوان": تُعرض فقرةً عادية (مع إبقاء ما لُوِّن أو غُمِّق داخلها).
      if (/^h[234]$/.test(style) && plain.length > 140) {
        out.push(`<p class="prose-p">${inner}</p>`);
        paraCount++;
        continue;
      }
      if (narrative && style === 'normal') {
        const next = realBlocks[bi + 1];
        if (bi === 0 && plain.length <= 70 && txt(next).length > plain.length * 2) {
          out.push(`<p class="prose-p prose-lead op-lead">${inner}</p>`);
          continue;
        }
        if (autoHead(plain, bi)) {
          out.push(`<h2 class="prose-h2 op-h">${inner}</h2>`);
          continue;
        }
      }
      if (narrative && (style === 'h2' || style === 'h3' || style === 'h4')) {
        out.push(`<h2 class="prose-h2 op-h">${inner}</h2>`);
        continue;
      }
      if (narrative && style === 'normal' && quoteLine(plain)) {
        out.push(`<blockquote class="pull">${inner}</blockquote>`);
        continue;
      }
      if (style === 'h2') {
        const id = `s${headings.length + 1}`;
        const text = (b.children || []).map((c) => c.text).join('');
        headings.push({ id, text });
        const isIntro = /^مقدّ?مة/.test(text.trim());
        if (!isIntro) axis++;
        headings[headings.length - 1].n = isIntro ? null : axis;
        const num = numberH2 && !isIntro ? `<span class="axis-n">${axis}</span>` : '';
        out.push(`<h2 id="${id}" class="prose-h2">${num}${inner}</h2>`);
      } else if (style === 'h3') {
        out.push(`<h3 class="prose-h3">${inner}</h3>`);
      } else if (style === 'h4') {
        out.push(`<h4 class="prose-h4">${inner}</h4>`);
      } else if ((style === 'lead' || style === 'small') && inner.trim()) {
        out.push(`<p class="prose-p prose-${style}">${inner}</p>`);
        paraCount++;
      } else if (style === 'blockquote') {
        out.push(`<blockquote class="pull">${inner}</blockquote>`);
      } else if (inner.trim()) {
        out.push(`<p class="prose-p">${inner}</p>`);
        paraCount++;
        if (!adDone && paraCount === inlineAdAfter) {
          out.push(adHtml);
          adDone = true;
        }
      }
    } else if (b._type === 'image' && b.url) {
      closeList();
      out.push(
        `<figure class="fig"><img src="${esc(sanityImg(b.url, 1200))}" alt="${esc(b.alt || '')}" loading="lazy">` +
          (b.caption || b.credit ? `<figcaption>${esc(b.caption || '')}${b.credit ? ` · ${esc(b.credit)}` : ''}</figcaption>` : '') +
          `</figure>`
      );
    } else if (b._type === 'evidence') {
      closeList();
      out.push(
        `<figure class="doc-fig"><span class="doc-label">${esc(b.label || 'وثيقة')}</span>` +
          (b.url ? `<img src="${esc(sanityImg(b.url, 1200))}" alt="${esc(b.alt || '')}" loading="lazy">` : '') +
          `<figcaption>${esc(b.caption || '')}</figcaption></figure>`
      );
    } else if (b._type === 'chart') {
      closeList();
      out.push(
        `<figure class="chart-fig"><span class="chart-title">${esc(b.title || '')}</span>` +
          (b.url ? `<img src="${esc(b.url || '')}" alt="${esc(b.title || '')}" loading="lazy">` : '') +
          (b.source ? `<figcaption>المصدر: ${esc(b.source)}</figcaption>` : '') +
          `</figure>`
      );
    } else if (b._type === 'stats' && Array.isArray(b.items) && b.items.length) {
      // 24/12/2026 (الناشر: "نشره مع جداول ومؤشرات، والمصادر تُذكر كتابةً لا رابطاً"): بطاقات مؤشّرات.
      closeList();
      out.push(
        `<figure class="stats-fig">` + (b.title ? `<span class="chart-title">${esc(b.title)}</span>` : '') +
          `<div class="stats-grid">` + b.items.map((it) => `<div class="stat"><b>${esc(it.value || '')}</b><span>${esc(it.label || '')}</span>${it.note ? `<small>${esc(it.note)}</small>` : ''}</div>`).join('') + `</div>` +
          (b.source ? `<figcaption>المصدر: ${esc(b.source)}</figcaption>` : '') + `</figure>`
      );
    } else if (b._type === 'dataTable' && Array.isArray(b.rows) && b.rows.length) {
      // جدول بيانات حقيقي (لا صورة): يُقرأ ويُنسخ ويتمرّر أفقياً على الهاتف.
      closeList();
      const cols = Array.isArray(b.columns) ? b.columns : [];
      out.push(
        `<figure class="table-fig">` + (b.title ? `<span class="chart-title">${esc(b.title)}</span>` : '') +
          `<div class="table-wrap"><table>` + (cols.length ? `<thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>` : '') +
          `<tbody>` + b.rows.map((r) => `<tr>${(r.cells || []).map((c, i) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('') + `</tbody></table></div>` +
          (b.note ? `<p class="table-note">${esc(b.note)}</p>` : '') +
          (b.source ? `<figcaption>المصدر: ${esc(b.source)}</figcaption>` : '') + `</figure>`
      );
    } else if (b._type === 'embed' && b.url) {
      closeList();
      const yt = youtubeId(b.url);
      if (yt) out.push(`<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(b.title || 'فيديو')}" allowfullscreen loading="lazy"></iframe></div>`);
    }
  }
  closeList();
  return { html: out.join('\n'), headings, footnotes: footnotes.map(esc) };
}

export function youtubeId(url = '') {
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}
