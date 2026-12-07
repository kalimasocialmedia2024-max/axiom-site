// النشرة الصوتية الصباحية: أبرز أخبار آخر 24 ساعة بصوتَي حامد وزارية (Azure).
// تُوضع الحلقة مسوّدةً في لوحة التحرير، ولا تُنشر إلا بقرار المحرّر.
// ويعيد السكربت توليد صوت أيّ نشرة فعّل المحرّر فيها "أعد توليد الصوت".
import { query, mutate, uploadFile } from './lib.mjs';

const EL_KEY = process.env.ELEVENLABS_API_KEY; // إن وُجد يُستعمل ElevenLabs، وإلا يُستعمل Azure
const EL_MODEL = process.env.ELEVEN_MODEL || 'eleven_multilingual_v2';
const AZ_KEY = process.env.AZURE_SPEECH_KEY;
const AZ_REGION = process.env.AZURE_SPEECH_REGION || 'eastus';
const VOICES = ['ar-SA-HamedNeural', 'ar-SA-ZariyahNeural'];
const ITEMS = Number(process.env.BULLETIN_ITEMS || 5);
const HOUR_UTC = Number(process.env.BULLETIN_HOUR_UTC || 5); // 7 صباحاً بتوقيت بيروت شتاءً

if (!EL_KEY && !AZ_KEY) {
  console.log('لا ELEVENLABS_API_KEY ولا AZURE_SPEECH_KEY: لا نشرة.');
  process.exit(0);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const paragraphs = (t) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

// ElevenLabs: صوتان يتناوبان على الفقرات (ELEVEN_VOICE_1 وELEVEN_VOICE_2، وإلا أوّل صوتين في الحساب).
async function elVoices() {
  const a = process.env.ELEVEN_VOICE_1, b = process.env.ELEVEN_VOICE_2;
  if (a && b) return [a, b];
  const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': EL_KEY } });
  if (!r.ok) throw new Error(`ElevenLabs voices ${r.status}: ${await r.text()}`);
  const v = (await r.json()).voices || [];
  if (!v.length) throw new Error('لا أصوات في حساب ElevenLabs.');
  const find = (n) => {
    const hit = v.filter((x) => (x.name || '').trim().toLowerCase() === n);
    return hit.find((x) => x.category && x.category !== 'premade') || hit[0];
  };
  const adam = find('adam'), nada = find('nada');
  if (adam && nada) {
    console.log(`الأصوات: آدم=${adam.voice_id} (${adam.category}) ، ندى=${nada.voice_id} (${nada.category})`);
    return [adam.voice_id, nada.voice_id];
  }
  console.log('تنبيه: صوت آدم أو ندى غير موجود في الحساب، أضفهما من مكتبة الأصوات؛ يُستعمل غيرهما مؤقتاً.');
  return [a || v[0].voice_id, b || (v[1] || v[0]).voice_id];
}

// تشكيل النص قبل القراءة (تنوين وحركات) بواسطة Gemini؛ عند الفشل يُقرأ النص كما هو.
async function tashkeel(text) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return text;
  const prompt = 'شكّل النص العربي التالي تشكيلاً كاملاً صحيحاً نحوياً (الحركات والتنوين والشدّة) ليقرأه قارئ نشرات أخبار بالفصحى. لا تغيّر أي كلمة ولا ترتيبها ولا تحذف أو تضف شيئاً، وأبقِ الفقرات مفصولة بسطر فارغ كما هي، وأبقِ الأسماء الأجنبية والأرقام كما هي. أعد النص المشكَّل فقط بلا شرح.\n\n' + text;
  try {
    let out = '', last = '';
    for (const model of ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite']) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0 } }),
      });
      if (!r.ok) { last = `Gemini ${model} ${r.status}`; continue; }
      out = ((await r.json()).candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      if (out) break;
    }
    if (!out) throw new Error(last || 'رد فارغ');
    const strip = (t) => t.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
    const words = (t) => t.replace(/[\u064B-\u0652\u0670\u0640]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const a = words(text), b = new Set(words(out));
    const kept = a.filter((w) => b.has(w)).length / a.length;
    if (kept < 0.92) throw new Error(`تغيّر النص بعد التشكيل (${Math.round(kept * 100)}%)`);
    console.log('شُكّل النص قبل القراءة.');
    return out;
  } catch (e) {
    console.log(`تعذّر التشكيل، يُقرأ النص بلا تشكيل: ${e.message}`);
    return text;
  }
}

async function synthEleven(text0) {
  const text = await tashkeel(text0);
  const voices = await elVoices();
  const chunks = [];
  for (const [i, p] of paragraphs(text).entries()) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voices[i % 2]}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': EL_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: p, model_id: EL_MODEL, language_code: 'ar', voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
    });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${await r.text()}`);
    chunks.push(Buffer.from(await r.arrayBuffer()));
  }
  return Buffer.concat(chunks);
}

async function synth(text) {
  if (EL_KEY) return synthEleven(text);
  const parts = paragraphs(text)
    .map((p, i) => `<voice name="${VOICES[i % 2]}"><prosody rate="-3%">${esc(p)}</prosody><break time="600ms"/></voice>`)
    .join('');
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ar-SA">${parts}</speak>`;
  const r = await fetch(`https://${AZ_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': AZ_KEY,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3',
      'User-Agent': 'axiomplus-bulletin',
    },
    body: ssml,
  });
  if (!r.ok) throw new Error(`Azure ${r.status}: ${await r.text()}`);
  return Buffer.from(await r.arrayBuffer());
}

const mmss = (bytes) => {
  const s = Math.round((bytes * 8) / (EL_KEY ? 128000 : 96000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

async function attach(id, text, slugDate) {
  const audio = await synth(text);
  const assetId = await uploadFile(audio, `axiomplus-bulletin-${slugDate}.mp3`, 'audio/mpeg');
  await mutate([{ patch: { id, set: { audio: { _type: 'file', asset: { _type: 'reference', _ref: assetId } }, duration: mmss(audio.length), regenerate: false } } }]);
}

// 1) إعادة التوليد بطلب المحرّر
const redo = await query(`*[_type == "episode" && mediaType == "audio" && regenerate == true]{_id, transcript, "slug": slug.current}`);
for (const e of redo) {
  try {
    await attach(e._id, e.transcript || '', (e.slug || e._id).replace(/^drafts\./, ''));
    console.log(`أُعيد توليد ${e._id}`);
  } catch (err) {
    console.log(`تعذّر إعادة توليد ${e._id}: ${err.message}`);
  }
}

// 2) نشرة اليوم
const now = new Date();
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(now); // YYYY-MM-DD
const id = `drafts.bulletin-${day}`;
const exists = await query(`count(*[_id in [$a, $b]])`, { a: id, b: `bulletin-${day}` });
if (exists || now.getUTCHours() < HOUR_UTC) {
  console.log(exists ? 'نشرة اليوم موجودة.' : 'لم يحن موعد النشرة بعد.');
  process.exit(0);
}

const since = new Date(now.getTime() - 24 * 3600e3).toISOString();
const pool = await query(
  `*[_type == "article" && kind == "news" && !(_id in path("drafts.**")) && publishedAt > $since] | order(breaking desc, featured desc, publishedAt desc)[0...60]{title, excerpt, section, publishedAt}`,
  { since },
);
// لا أخبار سورية في النشرة؛ وتتقدّم أحدث مواقف حزب الله والسلطة (الرئاسات والحكومة والجيش).
const isSyria = (n) => /سوري|دمشق|الشرع/.test(`${n.title} ${n.excerpt || ''}`);
const isPolitics = (n) => /حزب الله|الحكومة|عون|سلام|بري|رئيس مجلس|المجلس العدلي|الجيش اللبناني|الأمين العام/.test(`${n.title} ${n.excerpt || ''}`);
const clean = pool.filter((n) => !isSyria(n) && !/موجز الصحافة/.test(n.title));
const lead = clean.filter(isPolitics).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 4);
const rest = clean.filter((n) => !lead.includes(n));
const news = [...lead, ...rest].slice(0, ITEMS);
if (news.length < 3) {
  console.log(`أخبار منشورة غير كافية (${news.length}): لا نشرة اليوم.`);
  process.exit(0);
}

const dateAr = new Intl.DateTimeFormat('ar', { timeZone: 'Asia/Beirut', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
const firstSentence = (s = '') => (s.split(/(?<=[.!؟?])\s/)[0] || '').trim();
const text = [
  `صباح الخير. هذه نشرة أكسيوم بلس ليوم ${dateAr}.`,
  ...news.map((n) => [n.title.trim().replace(/[.،]?$/, '.'), firstSentence(n.excerpt)].filter(Boolean).join(' ')),
  'تفاصيل هذه الأخبار وغيرها على موقع أكسيوم بلس. إلى اللقاء.',
].join('\n\n');

await mutate([
  {
    createIfNotExists: {
      _id: id,
      _type: 'episode',
      mediaType: 'audio',
      title: `النشرة الصباحية: ${dateAr}`,
      slug: { _type: 'slug', current: `bulletin-${day}` },
      description: 'أبرز أخبار الساعات الأربع والعشرين الماضية في دقيقتين.',
      transcript: text,
      publishedAt: now.toISOString(),
      regenerate: false,
    },
  },
]);
await attach(id, text, day);
console.log(`أُنشئت نشرة ${day} مسوّدةً بانتظار المحرّر.`);
