// AXIOM+ cron: triggers GitHub workflows on a reliable schedule. GH_TOKEN is a secret (Actions only).
// GitHub's own schedule runs only every 1 to 2.5 hours, so Cloudflare triggers the workflows instead:
// news.yml at :22 and :52, telegram.yml (Telegram, Facebook, Instagram, IndexNow) every 15 minutes.
//
// Email: every message to any @axiomplusmedia.com address (catch-all rule -> this worker) is
// 1) forwarded to axiomplusmedia@gmail.com (first, so mail is never lost),
// 2) logged in D1 (binding MAILDB, database axiom-mail) for the daily monitor report,
// 3) announced privately on Telegram if TG_TOKEN (secret) and TG_ADMIN (chat id) are set.
const BASE = 'https://api.github.com/repos/kalimasocialmedia2024-max/axiom-site/actions/workflows/';
const INBOX = 'axiomplusmedia@gmail.com';

async function dispatch(env, wf) {
const r = await fetch(BASE + wf + '/dispatches', { method: 'POST', headers: { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'axiom-news-cron' }, body: JSON.stringify({ ref: 'main' }) });
return wf + ' ' + r.status;
}

// Decodes MIME encoded-words (=?UTF-8?B?...?= / =?UTF-8?Q?...?=) used for Arabic subjects.
function decodeMime(s) {
if (!s) return '';
return s.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, cs, enc, txt) => {
try {
let bytes;
if (enc.toUpperCase() === 'B') bytes = Uint8Array.from(atob(txt), (c) => c.charCodeAt(0));
else {
const t = txt.replace(/_/g, ' ');
const out = [];
for (let i = 0; i < t.length; i++) {
if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) { out.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; }
else out.push(t.charCodeAt(i));
}
bytes = new Uint8Array(out);
}
return new TextDecoder(cs.toLowerCase()).decode(bytes);
} catch { return txt; }
});
}

const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export default {
async scheduled(event, env, ctx) {
const jobs = [dispatch(env, 'telegram.yml')];
if (event.cron === '22,52 * * * *') jobs.push(dispatch(env, 'news.yml'));
ctx.waitUntil(Promise.all(jobs).then((s) => console.log('dispatch', s.join(', '))));
},

async email(message, env, ctx) {
const at = new Date().toISOString();
const subject = decodeMime(message.headers.get('subject') || '').slice(0, 300);
const fromHdr = decodeMime(message.headers.get('from') || message.from).slice(0, 200);
let forwarded = 0, error = '';
try { await message.forward(INBOX); forwarded = 1; } catch (e) { error = 'forward: ' + (e.message || e); }

let notified = 0;
if (env.TG_TOKEN && env.TG_ADMIN) {
const text = `📩 <b>رسالة جديدة إلى ${esc(message.to)}</b>\nمن: ${esc(fromHdr)}\nالموضوع: ${esc(subject || '(بلا موضوع)')}\n\nتجدها في ${INBOX}`;
try {
const r = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TG_ADMIN, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
notified = r.ok ? 1 : 0;
if (!r.ok) error += ' telegram ' + r.status;
} catch (e) { error += ' telegram: ' + (e.message || e); }
}

if (env.MAILDB) {
ctx.waitUntil(env.MAILDB.prepare('INSERT INTO mails (received_at, mail_from, mail_to, subject, size, forwarded, notified, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
.bind(at, fromHdr, message.to, subject, message.rawSize || 0, forwarded, notified, error || null).run().catch((e) => console.log('d1', e.message)));
}
// If forwarding failed, reject so the sender gets a bounce instead of silent loss.
if (!forwarded) message.setReject('Temporary delivery problem, please retry later.');
},

async fetch() { return new Response('AXIOM+ cron'); },
};
