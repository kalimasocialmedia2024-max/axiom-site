// غرفة تحرير AXIOM+: قراءة الموادّ من قاعدة D1 (النسخة المستقلّة).
import { SECTIONS, KINDS } from '../config.js';

export const STATES = {
  draft: { label: 'مسوّدة', tone: 'grey' },
  incoming: { label: 'الوارد', tone: 'grey' },
  review: { label: 'بانتظار البوّابة', tone: 'amber' },
  held: { label: 'محجوز', tone: 'red' },
  published: { label: 'منشور', tone: 'green' },
};
export const sectionLabel = (s) => SECTIONS.find((x) => x.slug === s)?.title || s || '—';
export const kindLabel = (k) => KINDS[k]?.label || (k === 'news' ? 'خبر' : k || '—');
export const DESKS = {
  'lebanon-1': 'لبنان 1', 'lebanon-2': 'لبنان 2', regional: 'العربي والدولي', world: 'العالم والمغرب', economy: 'الاقتصاد',
  sports: 'الرياضة', health: 'الصحّة', variety: 'المنوّعات', night: 'الليل', 'world-press': 'الصحافة العالمية', managing: 'مدير التحرير',
};
export const deskLabel = (d) => DESKS[d] || d || 'هيئة التحرير';

const J = (f) => `json_extract(data,'$.${f}')`;
const COLS = `id, kind, section, workflow, published_at, updated_at, slug,
  ${J('title')} AS title, ${J('excerpt')} AS excerpt, ${J('publishedBy')} AS desk, ${J('source')} AS source,
  ${J('featured')} AS featured, ${J('breaking')} AS breaking, ${J('mainImage.asset._ref')} AS img, ${J('gate.reasons')} AS reasons`;

export function imgUrl(ref, w = 400) {
  const r2 = /^r2img-([a-f0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '');
  if (r2) return `/media/${r2[1]}-${r2[2]}.${r2[3]}`;
  const m = /^image-([a-f0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '');
  return m ? `https://cdn.sanity.io/images/9rw3viyf/production/${m[1]}-${m[2]}.${m[3]}?w=${w}&auto=format` : '';
}

export async function counts(db) {
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const r = await db.prepare(`SELECT
    SUM(workflow='review') review, SUM(workflow='held') held,
    SUM(workflow='published' AND published_at > ?) pub24,
    SUM(workflow='published' AND published_at > ? AND kind='news') news24,
    SUM(workflow='published' AND published_at > ? AND kind!='news') views24,
    SUM(workflow='published') pub_all
    FROM docs WHERE type='article' AND is_draft=0`).bind(since, since, since).first();
  return r || {};
}

export async function list(db, { state = 'published', q = '', section = '', kind = '', desk = '', limit = 50, offset = 0 } = {}) {
  const where = [`type='article'`, `is_draft=0`];
  const args = [];
  if (state && state !== 'all') { where.push('workflow=?'); args.push(state); }
  if (section) { where.push('section=?'); args.push(section); }
  if (kind) { where.push(kind === 'views' ? `kind!='news'` : 'kind=?'); if (kind !== 'views') args.push(kind); }
  if (desk) { where.push(`${J('publishedBy')}=?`); args.push(desk); }
  if (q) { where.push(`(${J('title')} LIKE ? OR ${J('excerpt')} LIKE ?)`); args.push(`%${q}%`, `%${q}%`); }
  const order = state === 'published' ? 'published_at DESC' : 'updated_at DESC';
  const rows = await db.prepare(`SELECT ${COLS} FROM docs WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all();
  return rows.results || [];
}

export async function getDoc(db, id) {
  const row = await db.prepare(`SELECT id, data, workflow, updated_at FROM docs WHERE id=?`).bind(id).first();
  return row ? { ...JSON.parse(row.data), _workflow: row.workflow } : null;
}

export async function revisions(db, id) {
  return (await db.prepare(`SELECT at, by, rev, json_extract(data,'$.title') AS title, json_extract(data,'$.workflow') AS workflow
    FROM revisions WHERE doc_id=? ORDER BY at DESC LIMIT 30`).bind(id).all()).results || [];
}

export async function deskActivity(db) {
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  return (await db.prepare(`SELECT ${J('publishedBy')} AS desk, COUNT(*) n, MAX(published_at) last
    FROM docs WHERE type='article' AND is_draft=0 AND workflow='published' AND published_at > ? GROUP BY desk ORDER BY n DESC`).bind(since).all()).results || [];
}

export async function syncInfo(db) {
  const r = (await db.prepare(`SELECT key, value FROM sync_state WHERE key IN ('lastRun','pub_since')`).all()).results || [];
  return Object.fromEntries(r.map((x) => [x.key, x.value]));
}

// نصّ الجسم من Portable Text إلى فقرات بسيطة للعرض
export function bodyBlocks(body = []) {
  return (body || []).map((b) => {
    if (b._type === 'block') return { t: b.listItem ? 'li' : (/^h[2-4]$/.test(b.style) ? b.style : (b.style === 'blockquote' ? 'quote' : 'p')), text: (b.children || []).map((c) => c.text || '').join('') };
    if (b._type === 'image' || b.asset) return { t: 'img', ref: b.asset?._ref, caption: b.caption || '' };
    return { t: 'other', text: b._type };
  });
}

export const ago = (iso) => {
  if (!iso) return '—';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} د`;
  const h = Math.round(m / 60);
  if (h < 24) return `قبل ${h} س`;
  return new Date(iso).toLocaleDateString('ar-LB-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'Asia/Beirut' });
};
export const time = (iso) => iso ? new Date(iso).toLocaleString('ar-LB-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Beirut' }) : '—';
