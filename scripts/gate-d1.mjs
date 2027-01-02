// البوّابة الموازية على D1 (02/01/2027، الناشر: "نعم" للنسخة الموازية قبل نقل البوّابة).
// تسجيل فقط: لا تكتب في Sanity ولا تنشر ولا تحجز. كلّ ساعة تقرأ من D1 الأخبار التي قرّرت فيها البوّابة
// الفعلية خلال الساعات الثلاث الأخيرة، وتعيد حساب القرار من نسخة D1 وحدها، وتسجّل المقارنة في جدول gate_shadow.
// بعد يومين أو ثلاثة من التطابق تنتقل البوّابة إلى D1 في ساعة هادئة.
// (غير scripts/gate-shadow.mjs القديم، وضع المراقبة الأوّل على Sanity قبل البوّابة، ولم يعد يعمل.)
import { lastGateEntry, shadowInput, shadowVerdict, compareDecision, afterFix } from './gate-d1-rules.mjs';

const CF = process.env.CLOUDFLARE_API_TOKEN;
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID || '0ee99e840843cdcc991991acf45a6179';
const DB = process.env.NEWSROOM_DB || 'fdc85ae2-ac91-4125-8ae5-f4c451b5773e';
const HOURS = Number(process.env.SHADOW_HOURS || 3);
if (!CF) { console.log('البوّابة الموازية متوقّفة: رمز D1 غير موضوع.'); process.exit(0); }

async function sql(statements) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${DB}/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${CF}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ batch: statements }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error('D1: ' + JSON.stringify(j.errors || j).slice(0, 300));
  return j.result;
}
const one = async (s, params = []) => (await sql([{ sql: s, params }]))[0]?.results || [];
const parse = (row) => { try { return JSON.parse(row.data); } catch { return null; } };
const ago = (iso, h) => new Date(Date.parse(iso) - h * 3600e3).toISOString();

await one(`CREATE TABLE IF NOT EXISTS gate_shadow (id TEXT NOT NULL, decided_at TEXT NOT NULL, actual TEXT, shadow TEXT, match INTEGER,
  known_gap INTEGER, actual_note TEXT, shadow_reasons TEXT, title TEXT, checked_at TEXT, PRIMARY KEY (id, decided_at))`);

const nowIso = new Date().toISOString();
const since = ago(nowIso, HOURS);
const [lib, watchDoc] = await Promise.all([
  one(`SELECT data FROM docs WHERE id='image-library'`), one(`SELECT data FROM docs WHERE id='breaking-watch'`),
]);
const L = lib[0] ? parse(lib[0]) || {} : {};
const watch = ((watchDoc[0] && parse(watchDoc[0])?.items) || []).map((i) => i?.title).filter(Boolean);
const badHosts = (L.excludedImageDomains || []).map(String), noHotlink = (L.noHotlinkDomains || []).map(String);

// المرشّحون: أخبار تغيّرت في النافذة، وآخر قرار بوّابة فيها داخل النافذة.
const rows = await one(`SELECT data FROM docs WHERE type='article' AND is_draft=0 AND kind='news' AND updated_at > ? AND data LIKE '%"gate-%'`, [since]);
const cands = rows.map(parse).filter(Boolean).map((d) => ({ d, g: lastGateEntry(d) })).filter((x) => x.g && x.g.at > since);
const recentRows = await one(`SELECT id, json_extract(data,'$.title') title, published_at FROM docs WHERE type='article' AND is_draft=0 AND kind='news' AND workflow='published' AND published_at > ?`, [ago(since, 72)]);
const incoming = await one(`SELECT json_extract(data,'$.title') title, json_extract(data,'$.source') source, created_at FROM docs WHERE type='article' AND created_at > ?`, [ago(since, 6)]);
const refs = [...new Set(cands.map((x) => x.d.mainImage?.asset?._ref).filter(Boolean))];
const assets = refs.length ? await one(`SELECT id, w, data FROM assets WHERE id IN (${refs.map(() => '?').join(',')})`, refs) : [];
const byRef = new Map(assets.map((a) => [a.id, a]));

const ins = [], diffs = [];
let match = 0, gap = 0;
for (const { d, g } of cands) {
  const at = g.at;
  // ما كان أمام البوّابة لحظة قرارها: المنشور قبلها خلال 72 ساعة، والوارد قبلها خلال 6 ساعات.
  const recent = recentRows.filter((p) => p.id !== d._id && p.published_at < at && p.published_at > ago(at, 72));
  const inc = incoming.filter((i) => i.created_at < at && i.created_at > ago(at, 6));
  const a = afterFix(shadowInput(d, byRef.get(d.mainImage?.asset?._ref)), g);
  const s = shadowVerdict(a, { recent, watch, incoming: inc, badHosts, noHotlink });
  const c = compareDecision(g, s, d);
  if (c.match) match++; else if (c.knownGap) gap++;
  else diffs.push(`${a.title.slice(0, 70)} | الفعلية: ${c.actual}${g.note ? ' (' + String(g.note).slice(0, 80) + ')' : ''} | الموازية: ${c.shadow}${s.reasons.length ? ' (' + s.reasons.join('، ').slice(0, 80) + ')' : ''}`);
  ins.push({ sql: `INSERT OR REPLACE INTO gate_shadow VALUES (?,?,?,?,?,?,?,?,?,?)`, params: [d._id, at, c.actual, c.shadow, c.match ? 1 : 0, c.knownGap ? 1 : 0, String(g.note || ''), s.reasons.join('، '), a.title, nowIso] });
}
for (let i = 0; i < ins.length; i += 50) await sql(ins.slice(i, i + 50));
console.log(`SHADOW قرارات: ${cands.length} | تطابق: ${match} | فجوة معروفة: ${gap} | اختلاف: ${diffs.length}`);
for (const x of diffs) console.log('  اختلاف: ' + x);
