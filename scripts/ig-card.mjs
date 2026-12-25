// بطاقة منشور إنستغرام بقالب الناشر المعتمد (16/12/2026): 1080×1350 (4:5).
// صورة الخبر في الأعلى بزاوية مدوّرة، شريط أحمر عليه لسان أبيض بظلّ أسود، دائرة الشعار المعتمد،
// لوحة سوداء بحافّة حمراء، العنوان، الفقرة الأولى بخطّ أحمر جانبيّ.
// 25/12/2026 (الناشر: "البطاقات يجب أن يكون عليها أيقونات السوشيال ميديا مع تابعوا"): سطر أخير فيه "تابعونا"
// وأيقونات فيسبوك وإنستغرام وX ويوتيوب وتيليغرام وواتساب، واسم الموقع.
// القالب ثابت بقرار الناشر: "لا تغيير في القالب". يُرسم بكروم بلا واجهة ويُحفظ JPEG (إنستغرام لا يقبل غيره).
import { execFile } from 'node:child_process';
import { existsSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { socialIconsSvg } from './social-icons.mjs';
const run = promisify(execFile);

const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const LOGO = 'file://' + join(ROOT, 'public/brand/logo-stack.png');

// الفقرة الأولى: جمل كاملة حتى نحو 230 حرفاً (أربعة أسطر)، ولا تُقطع جملة في منتصفها إلّا إن كانت الأولى وحدها أطول.
export function leadText(t, max = 230) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const parts = s.match(/[^.!؟?]+[.!؟?]+["»”]?\s*/g) || [s];
  let out = '';
  for (const p of parts) { if ((out + p).length > max) break; out += p; }
  return out.trim() || s.slice(0, max).replace(/\s+\S*$/, '') + '…';
}
// العنوان الطويل يصغر خطّه حتى لا يتجاوز ثلاثة أسطر.
export const titleSize = (t) => { const n = String(t || '').length; return n > 70 ? 23 : n > 45 ? 26 : 30; };
const leadLines = (t) => (String(t || '').length > 70 ? 3 : 4);

function fontsCss() {
  const fs = (p) => join(ROOT, 'node_modules', p);
  const kufi = fs('@fontsource/noto-kufi-arabic/files');
  const plex = fs('@fontsource/ibm-plex-sans-arabic/files');
  // خطوط غوغل أوّلاً، والنسخ المحلّية (من npm في سير العمل) احتياط إن تعذّر الاتصال.
  const g = "@import url('https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@700;800;900&family=IBM+Plex+Sans+Arabic:wght@400&display=block');";
  const f = (fam, dir, file, w) => existsSync(join(dir, file)) ? `@font-face{font-family:'${fam}';font-weight:${w};src:url('file://${join(dir, file)}') format('woff2')}` : '';
  return g + [700, 800, 900].map((w) => f('Noto Kufi Arabic', kufi, `noto-kufi-arabic-arabic-${w}-normal.woff2`, w)).join('') + f('IBM Plex Sans Arabic', plex, 'ibm-plex-sans-arabic-arabic-400-normal.woff2', 400);
}

export function cardHtml({ img, label, title, lead }) {
  // تحت العنوان الطويل (ثلاثة أسطر) تبقى للفقرة ثلاثة أسطر، فتُقصَّر عند جملة كاملة أو كلمة كاملة.
  lead = leadText(lead, leadLines(title) === 3 ? 160 : 230);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fontsCss()}
html,body{margin:0;width:560px;height:700px;overflow:hidden;background:#000}
.post{width:560px;height:700px;position:relative;overflow:hidden;background:#000;direction:rtl;font-family:'Noto Kufi Arabic',sans-serif}
.band{position:absolute;top:330px;left:0;right:0;height:116px;background:#CC0000}
.ph{position:absolute;inset:0 0 auto 0;height:380px;background:#222 url('${esc(img)}') center 30%/cover;border-bottom-right-radius:34px}
.tabw{position:absolute;top:342px;right:36px}
.shadow{position:absolute;top:10px;right:-10px;left:10px;bottom:-10px;background:#000;border-radius:3px}
.tab{position:relative;background:#fff;color:#CC0000;font-weight:800;font-size:21px;padding:6px 22px 5px;border-radius:3px;white-space:nowrap}
.rail{position:absolute;top:414px;right:0;width:20px;bottom:0;background:#CC0000}
.panel{position:absolute;top:414px;left:0;right:20px;bottom:0;background:#000;border-top-right-radius:18px}
.logo{position:absolute;top:324px;left:22px;width:80px;height:80px;border-radius:50%;background:#000;z-index:3}
.logo img{position:absolute;width:54px;left:13px;top:calc(50% - 19px - 4px)}
/* العنوان والفقرة في عمود واحد: الفقرة تبدأ تحت العنوان مهما كان طوله، بلا حساب بعد تحميل الخطوط */
.txt{position:absolute;top:432px;right:44px;left:26px;bottom:56px;display:flex;flex-direction:column;gap:16px;overflow:hidden}
h1{margin:0;color:#fff;font-weight:900;font-size:${titleSize(title)}px;line-height:1.45}
.lead{margin-left:4px;color:#fff;font-weight:700;font-size:16px;line-height:1.85;border-right:5px solid #CC0000;padding-right:14px;display:-webkit-box;-webkit-line-clamp:${leadLines(title)};-webkit-box-orient:vertical;overflow:hidden}
.follow{position:absolute;bottom:14px;right:44px;left:22px;display:flex;align-items:center;justify-content:space-between;direction:rtl}
.fl{display:flex;align-items:center;gap:11px}
.fl b{color:#fff;font-weight:800;font-size:15px;margin-left:3px}
.si{display:block}
.site{color:#9a9aa2;font-family:'IBM Plex Sans Arabic',sans-serif;font-size:12px;direction:ltr}
</style></head><body><div class="post"><div class="band"></div><div class="ph"></div>
<div class="tabw"><div class="shadow"></div><div class="tab">${esc(label)}</div></div><div class="rail"></div><div class="panel"></div>
<div class="logo"><img src="${LOGO}"></div>
<div class="txt"><h1>${esc(title)}</h1><div class="lead">${esc(lead)}</div></div>
<div class="follow"><div class="fl"><b>تابعونا</b>${socialIconsSvg(15)}</div><div class="site">axiomplusmedia.com</div></div></div>
</body></html>`;
}

// يرسم البطاقة ويعيد مسار ملفّ JPEG بمقاس 1080×1350.
export async function renderCard(data) {
  const dir = mkdtempSync(join(tmpdir(), 'igcard-'));
  const html = join(dir, 'card.html'), out = join(dir, 'card.jpg');
  writeFileSync(html, cardHtml(data));
  const chrome = process.env.CHROME_BIN || 'google-chrome';
  await run(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    '--force-device-scale-factor=1.9286', '--window-size=560,700', '--virtual-time-budget=8000', `--screenshot=${out}`, `file://${html}`], { timeout: 60000 });
  if (!existsSync(out)) throw new Error('لم تُرسم البطاقة');
  return out;
}
