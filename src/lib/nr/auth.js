// غرفة تحرير AXIOM+ (23/12/2026): الحسابات والجلسات والصلاحيات.
// كلمات المرور تُحفظ مُجزّأة (PBKDF2-SHA256)، والجلسة رمز عشوائي يُحفظ مُجزّأً في D1، والكوكي HttpOnly وSecure.
// لا حساب إلّا بدعوة من المالك أو رئيس التحرير؛ صاحب الدعوة يضع كلمة مروره بنفسه.

export const ROLES = {
  owner: { label: 'المالك', rank: 100 },
  chief: { label: 'رئيس التحرير', rank: 80 },
  editor: { label: 'محرّر', rank: 60 },
  proofreader: { label: 'مدقّق لغوي', rank: 50 },
  writer: { label: 'كاتب', rank: 40 },
  viewer: { label: 'مشاهد', rank: 10 },
};
// ما يحقّ لكلّ دور فعله
export const CAN = {
  publish: ['owner', 'chief'],
  edit_any: ['owner', 'chief', 'editor', 'proofreader'],
  edit_own: ['owner', 'chief', 'editor', 'proofreader', 'writer'],
  hold: ['owner', 'chief', 'editor'],
  team: ['owner', 'chief'],
  team_owner: ['owner'],
  comment: ['owner', 'chief', 'editor', 'proofreader', 'writer'],
};
export const can = (user, what) => !!user && user.active && (CAN[what] || []).includes(user.role);

const COOKIE = 'nr_s';
const DAYS = 14;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomToken = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export async function hashPassword(password, saltHex = randomToken(16)) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return { hash: hex(bits), salt: saltHex };
}
// مقارنة ثابتة الزمن
const same = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
export const passwordOk = (pw) => typeof pw === 'string' && pw.length >= 10 && /\D/.test(pw) && /\d/.test(pw);

export async function verifyPassword(user, password) {
  if (!user?.pass_hash || !user?.pass_salt) return false;
  const { hash } = await hashPassword(password, user.pass_salt);
  return same(hash, user.pass_hash);
}

export function readCookie(request, name = COOKIE) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([a-f0-9]{64})'));
  return m ? m[1] : null;
}
export const sessionCookie = (token) => `${COOKIE}=${token}; Path=/newsroom; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
export const clearCookie = () => `${COOKIE}=; Path=/newsroom; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function createSession(db, userId, ua = '') {
  const token = randomToken(32);
  const now = new Date();
  await db.batch([
    db.prepare('INSERT INTO sessions(token_hash,user_id,created_at,expires_at,ua) VALUES(?,?,?,?,?)')
      .bind(await sha256(token), userId, now.toISOString(), new Date(+now + DAYS * 86400e3).toISOString(), String(ua).slice(0, 200)),
    db.prepare('UPDATE users SET last_login=? WHERE id=?').bind(now.toISOString(), userId),
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now.toISOString()),
  ]);
  return token;
}

export async function currentUser(db, request) {
  const token = readCookie(request);
  if (!db || !token) return null;
  const row = await db.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
  ).bind(await sha256(token), new Date().toISOString()).first();
  return row || null;
}

export async function endSession(db, request) {
  const token = readCookie(request);
  if (db && token) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(token)).run();
}

export async function log(db, userId, action, docId = null, detail = null) {
  await db.prepare('INSERT INTO activity(at,user_id,action,doc_id,detail) VALUES(?,?,?,?,?)')
    .bind(new Date().toISOString(), userId, action, docId, detail ? String(detail).slice(0, 500) : null).run();
}

// دعوة: رابط لمرّة واحدة صالح 7 أيّام، يضع به صاحبه كلمة مروره (أو يستعيدها)
export async function createInvite(db, userId, purpose = 'invite') {
  const token = randomToken(32);
  const now = new Date();
  await db.prepare('INSERT INTO invites(token_hash,user_id,purpose,created_at,expires_at) VALUES(?,?,?,?,?)')
    .bind(await sha256(token), userId, purpose, now.toISOString(), new Date(+now + 7 * 86400e3).toISOString()).run();
  return token;
}
export async function findInvite(db, token) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return null;
  return db.prepare(`SELECT i.*, u.name, u.email, u.role FROM invites i JOIN users u ON u.id = i.user_id
    WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > ?`).bind(await sha256(token), new Date().toISOString()).first();
}

// حدّ محاولات الدخول: 8 محاولات فاشلة في 15 دقيقة لكلّ بريد
export async function tooManyAttempts(db, email) {
  const since = new Date(Date.now() - 15 * 60e3).toISOString();
  const r = await db.prepare(`SELECT COUNT(*) n FROM activity WHERE action='login_failed' AND detail=? AND at > ?`).bind(email, since).first();
  return (r?.n || 0) >= 8;
}

// رفض طلبات الكتابة الآتية من موقع آخر
export function sameOrigin(request) {
  const o = request.headers.get('origin');
  if (!o) return true;
  try { return new URL(o).host === new URL(request.url).host; } catch { return false; }
}
