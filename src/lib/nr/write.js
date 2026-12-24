import { autoTags } from '../autotag.js';
// غرفة تحرير AXIOM+: حفظ الموادّ في D1 مع السجلّ والصلاحيات. كلّ حفظ يترك نسخة في revisions وسطراً في activity.
import { can, log } from './auth.js';
import { key } from './pt.js';
import { SECTIONS, KINDS } from '../config.js';

const KIND_KEYS = ['news', ...Object.keys(KINDS).filter((k) => k !== 'news')];
const lines = (v) => { const a = (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => String(x).trim().slice(0, 400)).filter(Boolean).slice(0, 20); return a.length ? a : undefined; };
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function slugify(title, id) {
  const base = String(title || '').normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).slice(0, 9).join('-').toLowerCase();
  return `${base || 'mada'}-${String(id).replace(/[^a-z0-9]/gi, '').slice(-6)}`;
}

// ما يحقّ للمستخدم من انتقالات بين المراحل
export function allowedActions(user, doc) {
  const wf = doc?.workflow || 'draft';
  const own = !doc?._id || doc.createdBy === user?.id;
  const edit = can(user, 'edit_any') || (own && can(user, 'edit_own') && !['published'].includes(wf));
  const a = [];
  if (edit) a.push('save');
  if (edit && wf !== 'review' && wf !== 'published') a.push('submit');
  if (can(user, 'publish')) a.push('publish');
  if (can(user, 'hold') && wf !== 'held') a.push('hold');
  if (can(user, 'publish') && wf === 'published') a.push('unpublish');
  return a;
}

export async function tagVocab(db) {
  try { const r = await db.prepare(`SELECT json_extract(data,'$.tagList') v FROM docs WHERE id='image-library'`).first(); return r?.v ? JSON.parse(r.v) : {}; } catch { return {}; }
}
async function tagsFor(db, d) {
  const text = (d.body || []).filter((b) => b?._type === 'block').map((b) => (b.children || []).map((c) => c.text || '').join('')).join(' ');
  return autoTags({ title: d.title, excerpt: d.excerpt, text }, await tagVocab(db));
}
export async function saveArticle(db, user, input) {
  const now = new Date().toISOString();
  const isNew = !input.id;
  const id = input.id || crypto.randomUUID();
  const row = isNew ? null : await db.prepare('SELECT data FROM docs WHERE id=?').bind(id).first();
  if (!isNew && !row) return { error: 'المادّة غير موجودة.' };
  const prev = row ? JSON.parse(row.data) : { _id: id, _type: 'article', _createdAt: now, createdBy: user.id, workflow: 'draft', history: [] };
  const action = String(input.action || 'save');
  if (!allowedActions(user, prev).includes(action)) return { error: 'لا يحقّ لك هذا الإجراء على هذه المادّة.' };

  const f = input.fields || {};
  const title = clean(f.title, 200);
  if (!title) return { error: 'العنوان مطلوب.' };
  const kind = KIND_KEYS.includes(f.kind) ? f.kind : (prev.kind || 'news');
  const section = SECTIONS.some((s) => s.slug === f.section) ? f.section : (kind === 'news' ? (prev.section || 'local') : prev.section);
  const doc = {
    ...prev,
    title, kind, section,
    subtitle: clean(f.subtitle, 300) || undefined,
    excerpt: clean(f.excerpt, 400) || undefined,
    tags: (Array.isArray(f.tags) ? f.tags : String(f.tags || '').split(/[,،]/)).map((t) => clean(t, 40)).filter(Boolean).slice(0, 12),
    body: Array.isArray(f.body) ? f.body : prev.body || [],
    breaking: !!f.breaking, featured: !!f.featured,
    source: clean(f.source, 80) || prev.source || 'AXIOM+',
    authors: Array.isArray(f.authors) ? f.authors.filter((x) => /^[\w.-]+$/.test(String(x))).slice(0, 6).map((r) => ({ _type: 'reference', _ref: String(r), _key: key() })) : prev.authors,
    context: f.context !== undefined ? (String(f.context || '').trim().slice(0, 2000) || undefined) : prev.context,
    researchTeam: f.researchTeam !== undefined ? (clean(f.researchTeam, 300) || undefined) : prev.researchTeam,
    methodology: f.methodology !== undefined ? (String(f.methodology || '').trim().slice(0, 4000) || undefined) : prev.methodology,
    summary: f.summary !== undefined ? lines(f.summary) : prev.summary,
    keyFindings: f.keyFindings !== undefined ? lines(f.keyFindings) : prev.keyFindings,
    recommendations: f.recommendations !== undefined ? lines(f.recommendations) : prev.recommendations,
    editorNote: f.editorNote !== undefined ? (String(f.editorNote || '').trim().slice(0, 2000) || undefined) : prev.editorNote,
    sourceUrl: clean(f.sourceUrl, 500) || undefined,
    _updatedAt: now, _rev: key(),
    nrEdited: true, // عُدّلت في غرفة التحرير المستقلّة: المزامنة من Sanity لا تكتب فوقها
  };
  // 24/12/2026 (الناشر): مادّة بلا وسوم تأخذ وسومها تلقائياً من نصّها وقائمة الوسوم المعتمدة.
  if (!doc.tags.length) doc.tags = await tagsFor(db, doc);
  if (f.image?.ref) doc.mainImage = { _type: 'image', asset: { _type: 'reference', _ref: String(f.image.ref) }, ...(f.image.credit ? { credit: clean(f.image.credit, 120) } : {}), ...(f.image.caption ? { caption: clean(f.image.caption, 200) } : {}), ...(f.image.alt ? { alt: clean(f.image.alt, 200) } : {}) };
  else if (f.image === null) delete doc.mainImage;
  if (!doc.slug?.current) doc.slug = { _type: 'slug', current: slugify(title, id) };
  for (const k of Object.keys(doc)) if (doc[k] === undefined) delete doc[k];

  const to = { save: doc.workflow || 'draft', submit: 'review', publish: 'published', hold: 'held', unpublish: 'draft' }[action];
  if (action === 'hold') doc.gate = { ...(doc.gate || {}), reasons: [clean(input.reason, 200) || `حجزه ${user.name}`] };
  if (action === 'publish') { doc.publishedAt = doc.publishedAt || now; if (doc.gate) doc.gate.reasons = []; }
  if (to !== doc.workflow || action !== 'save') doc.history = [...(doc.history || []), { _key: key(), _type: 'object', status: to, by: user.name, at: now }];
  doc.workflow = to;

  const data = JSON.stringify(doc);
  await db.batch([
    db.prepare(`INSERT INTO docs(id,type,is_draft,slug,kind,section,workflow,published_at,created_at,updated_at,rev,data) VALUES(?,?,0,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,kind=excluded.kind,section=excluded.section,workflow=excluded.workflow,published_at=excluded.published_at,updated_at=excluded.updated_at,rev=excluded.rev,data=excluded.data`)
      .bind(id, 'article', doc.slug.current, kind, section || null, to, doc.publishedAt || null, doc._createdAt, now, doc._rev, data),
    db.prepare('INSERT INTO revisions(doc_id,at,by,rev,data) VALUES(?,?,?,?,?)').bind(id, now, user.name, doc._rev, data),
  ]);
  await log(db, user.id, isNew ? 'created' : action === 'save' ? 'edited' : action, id, title);
  return { ok: true, id, workflow: to };
}
