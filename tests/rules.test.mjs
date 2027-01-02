// اختبارات القواعد التي طلبها الناشر بعد أخطاء وقعت فعلاً، كي لا تعود. كلّ اختبار يذكر الخطأ الذي يمنعه.
// تعمل تلقائياً مع كلّ تعديل على الشيفرة (workflow: rules-tests.yml)، وأيّ فشل يظهر علامةً حمراء على التعديل في GitHub.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fix } from '../src/lib/sanity.js';
import { renderBody } from '../src/lib/portableText.js';

let n = 0;
const t = (name, f) => { f(); n++; console.log('✓', name); };
const sanityImg = { url: 'https://cdn.sanity.io/images/x/production/abc-1280x720.jpg', credit: 'صورة تعبيرية' };

t('16/12: صورة وكالة فرانس برس عبر النهار تتقدّم على صورة المكتبة (قاعة الشعب على خبر الرقائق)', () => {
  const a = fix({ kind: 'news', image: sanityImg, feedImg: { url: 'https://www.annahar.com/Assets/ContentPhotos/Photos/AFP__20261215__E2MB6RP__v1.webp', credit: 'النهار' } });
  assert.match(a.image.url, /AFP__/);
  assert.equal(a.image.fb, sanityImg.url);
});
t('16/12: صور مقالات النهار والعربي الجديد تتقدّم على الصورة البديلة (بنك المغرب، البرازيل وكندا والمكسيك)', () => {
  const a = fix({ kind: 'news', image: sanityImg, feedImg: { url: 'https://www.annahar.com/Assets/ContentPhotos/Photos/morocco_102933.webp', credit: 'النهار' } });
  assert.match(a.image.url, /morocco_102933/);
  const b = fix({ kind: 'news', image: sanityImg, feedImg: { url: 'https://www.alaraby.co.uk/sites/default/files/styles/meduim_16_9/public/2026-12/LULA_fullhd.jpg', credit: 'العربي الجديد' } });
  assert.match(b.image.url, /LULA/);
});
t('صور الشعارات والبطاقات المصمّمة تبقى مرفوضة', () => {
  const a = fix({ kind: 'news', image: sanityImg, feedImg: { url: 'https://www.annahar.com/Assets/annahar-logo-share.png', credit: 'النهار' } });
  assert.equal(a.image.url, sanityImg.url);
});
t('الأناضول (يمنع العرض خارج موقعه) لا يُعرض، فتبقى صورة المكتبة', () => {
  const a = fix({ kind: 'news', image: sanityImg, feedImg: { url: 'https://web-cdnprod.aa.com.tr/uploads/Contents/x.jpg', credit: 'الأناضول' } });
  assert.equal(a.image.url, sanityImg.url);
});
t('15/12: صورة نهارنت المصغّرة (140 بكسل) تُطلب بأصلها', () => {
  const a = fix({ kind: 'news', image: { url: 'http://images3.naharnet.com/images/273429/w140.jpeg?1', credit: 'نهارنت' } });
  assert.match(a.image.url, /^https:\/\/images3\.naharnet\.com\/images\/273429\/original\.jpeg/);
});
t('15/12: "ارشيف" تُعرض للقارئ "أرشيف" (الهمزة)', () => {
  const a = fix({ kind: 'news', image: { url: sanityImg.url, credit: 'ارشيف - نواف سلام' } });
  assert.equal(a.image.credit, 'أرشيف - نواف سلام');
});
t('15/12: ما يعدّله الفريق يدوياً لا يُستبدل (لا feedImg من الاستعلام)', () => {
  const a = fix({ kind: 'news', image: { url: sanityImg.url, credit: 'ارشيف - نواف سلام' } });
  assert.equal(a.image.url, sanityImg.url);
});
t('16/12: فقرة طويلة بنمط "عنوان صغير" تُعرض فقرة عادية مع لونها (مقال الميلاد السوري)', () => {
  const { html } = renderBody([{ _type: 'block', _key: 'a', style: 'h4', markDefs: [], children: [{ _type: 'span', _key: 's1', text: 'أمّا الشجرة التي رُدّت على الحدود فتكشف الوجه الأهدأ والأخطر.', marks: ['c-red', 'strong'] }, { _type: 'span', _key: 's2', text: ' لا نصّ قانونياً يمنع إدخالها، بل موظّف يقدّر وحده، فتُفرض معايير اجتماعية مختلف عليها بالإجراء الإداري لا بالقانون وهكذا.', marks: [] }] }], { narrative: true });
  assert.doesNotMatch(html, /<h[234]/);
  assert.match(html, /<p class="prose-p">/);
});

t('16/12: غلاف موجز الصحافة الإسرائيلية هو الغلاف الذي اختاره الفريق في غرفة التحرير لا الملفّ القديم', () => {
  const cover = 'https://cdn.sanity.io/images/9rw3viyf/production/301cadc074c8eb84d436f36f14a43f93c4d5493c-2560x1570.jpg';
  const a = fix({ kind: 'news', title: 'موجز الصحافة الإسرائيلية: الثلاثاء', tags: ['الصحافة الإسرائيلية'], image: { url: cover } });
  assert.equal(a.image.url, cover);
});
const base = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
t('16/12: صورة المشاركة (og:image) رابط كامل دائماً حتى يظهرها فيسبوك وواتساب', () => assert.match(base, /new URL\(image, SITE\.url\)\.href/));

// قواعد في الشيفرة نفسها (حارس الصور وغرفة التحرير):
const guard = readFileSync(new URL('../scripts/image-guard.mjs', import.meta.url), 'utf8');
t('17/12: الحارس لا يضع من المكتبة إلّا صور الفريق، ويزيل الشعارات وصور ويكيميديا', () => { assert.match(guard, /const pool = lib\.team;/); assert.match(guard, /ويكيميديا\|wikimedia/); assert.doesNotMatch(guard, /\(شعار\|/); assert.doesNotMatch(guard, /lib\.wide\?\.length \?/); });
t('16/12: الحارس يفحص اسم ملفّ صورة المصدر لا مسارها (العربي الجديد)', () => assert.match(guard, /BAD_URL\.test\(decodeURIComponent\(String\(u\)\.split/));
t('15/12: الحارس لا يحذف الصورة التعبيرية (تبقى احتياطاً)؛ 17/12: يحذف الشعار وصور ويكيميديا وحدها', () => { assert.match(guard, /const muts = generic\.flatMap/); assert.doesNotMatch(guard, /restore\.(map|flatMap)/); });
t('15/12: الحارس لا يقترب من أخبار عدّلها الفريق', () => assert.match(guard, /if \(a\.team \|\| !standin\) continue;/));
const art = readFileSync(new URL('../studio/schemaTypes/article.js', import.meta.url), 'utf8');
t('15/12: غرفة التحرير ترفض صورة رئيسية أقلّ من 500 بكسل', () => assert.match(art, /w >= 500 \? true : `الصورة صغيرة/));
const lib = readFileSync(new URL('../studio/structure.js', import.meta.url), 'utf8');
t('15/12: مدخل المكتبة يبقى "بانتظار صورة" حتى النشر', () => assert.match(lib, /!\(_id in path\("drafts\.\*\*"\)\)/));

const { decideExclusions, mergeHosts } = await import('../scripts/audit-rules.mjs');
t('16/12: صورة واحدة فاشلة تتكرّر في الدورات لا تستثني نطاقاً (استُثني النهار خطأً)', () => {
  let h = {}; for (let i = 0; i < 10; i++) h = mergeHosts(h, { 'x.com': { bad: ['https://x.com/a.jpg'], ok: [] } });
  assert.deepEqual(decideExclusions(h), []);
});
t('16/12: النهار والعربي الجديد لا يُستثنيان آلياً أبداً (قرار الناشر)', () => {
  const bad = Array.from({ length: 9 }, (_, i) => `https://www.annahar.com/${i}.jpg`);
  assert.deepEqual(decideExclusions({ 'annahar.com': { bad, ok: 0 }, 'alaraby.co.uk': { bad, ok: 0 } }), []);
});
t('نطاق تفشل أغلب صوره المختلفة يُستثنى', () => {
  const bad = Array.from({ length: 6 }, (_, i) => `https://y.com/${i}.jpg`);
  assert.deepEqual(decideExclusions({ 'y.com': { bad, ok: 1 } }), ['y.com']);
});
const { checkDesk, checkSite, DESKS: DESKS_ } = await import('../scripts/compliance-rules.mjs');
const now = Date.parse('2026-12-16T17:40:00Z'), run = { at: '2026-12-16T17:25:00Z', report: 'الرتبة 4 ... QUALITY: 1' };
t('16/12: محرّر الخليج ومصر لا ينشر خبراً لبنانياً (نفايات بيروت)', () => {
  const r = checkDesk('lebanon-2', [run], [{ title: 'تكدّس النفايات في شوارع بيروت', section: 'local', url: '/news/x' }], now);
  assert.ok(r.violations.some((v) => v.kind === 'out-of-scope'));
});
t('تقرير بلا سطر QUALITY مخالفة', () => assert.ok(checkDesk('other', [{ at: run.at, report: 'الرتبة 3' }], [], now).violations.some((v) => v.kind === 'no-quality-line')));
t('حدث واحد في خبرين مخالفة', () => assert.ok(checkSite([{ title: 'الذهب يتراجع مع قوة الدولار وتوقعات الفائدة', url: 'a' }, { title: 'تراجع الذهب مع قوة الدولار وتوقعات الفائدة الأميركية', url: 'b' }]).some((v) => v.kind === 'duplicate')));

const { badOpening } = await import('../scripts/compliance-rules.mjs');
t('16/12: الخبر يبدأ بالواقعة لا بالسياق ولا باسم الوكالة', () => {
  assert.ok(badOpening('في ظلّ التوتّر المتصاعد، أعلن مجلس الوزراء...'));
  assert.ok(badOpening('أفادت وكالة رويترز بأنّ...'));
  assert.ok(badOpening('وفقاً لمصادر مطّلعة، ...'));
  assert.ok(!badOpening('أعلن مجلس الوزراء اللبنانيّ اليوم تكليف الجيش...'));
});

const cfg = await import('../src/lib/config.js');
t('16/12: "محلّي" صار "لبنان" والرابط القديم يُحوَّل، ولا يظهر "محلّي" للقارئ', () => {
  assert.equal(cfg.sectionUrl('local'), '/section/lebanon/');
  assert.equal(cfg.sectionByPath('lebanon').slug, 'local');
  assert.ok(!JSON.stringify([cfg.MAIN_NAV, cfg.SECTIONS]).includes('محلّي'));
  assert.ok(cfg.MAIN_NAV.some((n) => n.label === 'عربي ودولي'));
  assert.ok(cfg.MAIN_NAV.some((n) => n.label === 'النشرة الصوتية'), 'النشرة الصوتية تبقى في القائمة بقرار الناشر');
  assert.deepEqual(cfg.AXES.map((x) => x.title), ['لبنان', 'اليمن والسعودية', 'الخليج وإيران', 'واشنطن', 'الصين']);
});

const { cardLabel } = await import('../scripts/social-label.mjs');
const { leadText, titleSize } = await import('../scripts/ig-card.mjs');
t('16/12: لسان بطاقة إنستغرام: لبنان ثمّ المحور ثمّ القسم، والرياضة لا تدخل المحاور', () => {
  assert.equal(cardLabel({ kind: 'news', section: 'local', tags: ['لبنان'] }), 'أخبار لبنان');
  assert.equal(cardLabel({ kind: 'news', section: 'regional', tags: ['اليمن'] }), 'اليمن والسعودية');
  assert.equal(cardLabel({ kind: 'news', section: 'sports', tags: ['السعودية'] }), 'رياضة');
  assert.equal(cardLabel({ kind: 'opinion', section: 'local' }), 'رأي');
});
t('16/12: فقرة البطاقة تُقطع عند آخر جملة كاملة، والعنوان الطويل يصغر', () => {
  const t1 = 'جملة أولى قصيرة. ' + 'كلمة '.repeat(60) + 'نهاية.';
  assert.equal(leadText(t1), 'جملة أولى قصيرة.');
  assert.ok(titleSize('ع'.repeat(90)) < titleSize('عنوان قصير'));
});

console.log(`\nنجحت ${n} قاعدة.`);

t('17/12: مدقّق الالتزام يسجّل الشعار وصورة ويكيميديا العامّة على خبر المحرّر', () => {
  const r = checkDesk('regional', [run], [{ title: 'الصين تحتجّ', section: 'regional', credit: 'ويكيميديا كومنز / X', url: '/news/x/' }, { title: 'وكالة الطاقة', section: 'economy', file: 'iea-logo.svg', credit: 'شعار وكالة الطاقة الدولية', url: '/news/y/' }]);
  assert.equal(r.violations.filter((v) => v.kind === 'generic-image').length, 2);
});
t('17/12: لا شيء يضع صورة القسم العامّة على خبر بلا صورة', () => { const c = readFileSync(new URL('../scripts/cleanup-incoming.mjs', import.meta.url), 'utf8'); assert.doesNotMatch(c, /FALLBACK\[a\.section\]/); assert.match(guard, /FALLBACK_REFS\.includes\(a\.ref\)/); });

const hunt = await import('../scripts/image-hunt-rules.mjs');
t('17/12: صيّاد الصور يطابق الحدث نفسه من منفذ آخر، ولا يطابق خبراً آخر عن البلد نفسه', () => {
  const t1 = 'الصين تقدّم احتجاجاً رسمياً إلى اليابان بشأن اتفاقها الاقتصادي مع تايوان';
  assert.ok(hunt.sameStory(t1, 'الصين تحتج بشدة على اتفاق اقتصادي بين اليابان وتايوان'));
  assert.ok(!hunt.sameStory(t1, 'اليابان تدرس إصدار سندات جديدة بـ40 تريليون ين'));
  assert.ok(!hunt.sameStory('النفط يرتفع مع تراجع المخزونات الأميركية.. والأسعار قرب أدنى مستوى في 4 أشهر', 'الأسهم الآسيوية ترتد من أدنى مستوى في 8 أشهر بدعم من أسهم الرقائق'));
  assert.ok(!hunt.sameStory('تعيين قائدي الركيزتين المدنية والعسكرية في بعثة الاتحاد الأوروبي لدعم لبنان', 'لبنان يستأنف الحوار الجمركي والضريبي مع الاتحاد الأوروبي بعد 12 عاماً'));
  assert.ok(hunt.sameStory('برقية دبلوماسية أميركية تكشف تهريب رقائق «إنفيديا» إلى الصين على نطاق صناعي', 'رقائق Blackwell Ultra في الصين رغم الحظر.. برقية أمريكية تكشف شبكة تهريب عبر تايوان'));
  assert.ok(!hunt.photoOk('https://web-cdnprod.aa.com.tr/uploads/x/thumbs_b_c_1.jpg', ['aa.com.tr']));
  assert.ok(!hunt.photoOk('https://x.com/logo.png'));
  assert.ok(hunt.photoOk('https://www.alaraby.co.uk/sites/default/files/2026-12/GettyImages-1.jpg'));
});
t('17/12: صورة الصيّاد تُنسب إلى المنفذ لا إلى خلاصة التجميع', () => { assert.equal(hunt.creditFor('الصين في الصحافة العربية', 'https://media.elbalad.news/2026/x.jpg'), 'صدى البلد'); assert.equal(hunt.creditFor('النهار', 'https://www.annahar.com/x.webp'), 'النهار'); });

const brk = await import('../scripts/breaking-rules.mjs');
t('17/12: راصد العواجل يحتاج 3 مصادر موثوقة للحدث الكبير نفسه، ولا يعدّ خلاصات التجميع', () => {
  const it = [{ _id: 1, title: 'عاجل: مقتل قائد عسكري في غارة إسرائيلية على جنوب لبنان', source: 'الأناضول' }, { _id: 2, title: 'مقتل قائد عسكري بغارة إسرائيلية في جنوب لبنان', source: 'النهار' }, { _id: 3, title: 'غارة إسرائيلية تؤدي إلى مقتل قائد عسكري جنوب لبنان', source: 'سكاي نيوز عربية' }, { _id: 4, title: 'مقتل قائد عسكري في جنوب لبنان بغارة إسرائيلية', source: 'الصين في الصحافة العربية' }];
  const c = brk.clusters(it); assert.equal(c.length, 1); assert.equal(c[0].sources.length, 3); assert.ok(!c[0].title.startsWith('عاجل'));
  assert.equal(brk.clusters(it.slice(0, 2)).length, 0);
  assert.ok(!brk.isBig('علبي: الاعتداءات الإسرائيلية على سوريا سياسة ممنهجة تهدد قوات حفظ السلام'));
  assert.ok(!brk.isBig('وقفة دبلوماسية أمام مجلس الأمن تنديداً بالهجوم الإسرائيلي على قوة (الأندوف) في سوريا'));
  assert.ok(!brk.isBig('العراق.. اكتمال انسحاب مقاتلي ألوية ملغاة من ثلاث مناطق'));
  assert.equal(brk.clusters([{ _id: 1, title: 'سهم إنفيديا يقفز 10%', source: 'أ' }, { _id: 2, title: 'سهم إنفيديا يقفز 10% اليوم', source: 'ب' }, { _id: 3, title: 'سهم إنفيديا يقفز 10% في التداول', source: 'ج' }]).length, 0);
});
const tri = await import('../scripts/triage-rules.mjs');
const gate = await import('../scripts/gate-rules.mjs');
t('17/12: الطابور المفروز يجمع الحدث الواحد في بطاقة، ويحذف المنشور، ويوزّع على المكاتب', () => {
  const now = Date.now(), at = new Date(now - 20 * 60e3).toISOString();
  const inc = [{ _id: 'a', title: 'غارة إسرائيلية على جنوب لبنان تقتل شخصين', source: 'النهار', _createdAt: at, hasText: true }, { _id: 'b', title: 'مقتل شخصين في غارة إسرائيلية على جنوب لبنان', source: 'الأناضول', _createdAt: at }, { _id: 'c', title: 'الحوثيون يطلقون مسيّرتين باتجاه الرياض', source: 'عكاظ', _createdAt: at }, { _id: 'd', title: 'سهم إنفيديا يقفز', source: 'CNBC عربية', section: 'economy', _createdAt: at }];
  const q = tri.buildQueues(inc, [], now);
  assert.equal(q['lebanon-1'].length, 1); assert.deepEqual(q['lebanon-1'][0].ids, ['a', 'b']); assert.equal(q['lebanon-2'].length, 1); assert.equal(q.other.length, 1);
  assert.equal(tri.buildQueues(inc, [{ title: 'غارة إسرائيلية تقتل شخصين في جنوب لبنان' }], now)['lebanon-1'].length, 0);
});
t('17/12: البوّابة تلتقط صورة القسم والافتتاحية الممنوعة والتكرار، وتمرّر الخبر السليم', () => {
  const ok = { _id: 'x', title: 'الجيش اللبناني ينتشر في بلدة حدودية بعد انسحاب إسرائيلي', desk: 'lebanon-1', section: 'local', ref: 'image-1', file: 'army.jpg', w: 1200, credit: 'النهار', lead: 'انتشر الجيش اللبناني صباح اليوم في بلدة حدودية بعد انسحاب القوّات الإسرائيلية منها، وفق بيان للجيش.', excerpt: 'م', tagsN: 2 };
  assert.deepEqual(gate.gateReasons(ok), []);
  assert.ok(gate.gateReasons({ ...ok, file: 'fallback-regional.jpg' }).includes('صورة القسم العامّة'));
  assert.ok(gate.gateReasons({ ...ok, lead: 'في ظلّ التوتّر المتصاعد على الحدود الجنوبية، انتشر الجيش اللبناني في بلدة حدودية.' }).includes('افتتاحية ممنوعة'));
  assert.ok(gate.gateReasons(ok, [{ _id: 'y', title: 'الجيش اللبناني ينتشر في بلدة حدودية بعد انسحاب إسرائيلي منها' }]).some((r) => r.startsWith('مكرّر')));
});
t('17/12: صور هسبريس ذات العلامة (مسار overlay) مرفوضة في الصيّاد والبوّابة', () => {
  assert.ok(!hunt.photoOk('https://i1.hespress.com/wp-content/overlay/2026/12/Mansouri-Sante-2-1.jpg'));
  const g = gate.gateReasons({ title: 'وزير الصحة المغربي يصدر دورية', ref: 'image-1', w: 1200, file: 'x.jpg', credit: 'هسبريس', feedImage: 'https://i1.hespress.com/wp-content/overlay/2026/12/a.jpg', lead: 'أصدر وزير الصحة المغربي دورية تتضمّن 47 إجراءً لإصلاح المنظومة الصحّية في المملكة اليوم.', excerpt: 'م', tagsN: 1 }, [], ['i1.hespress.com']);
  assert.ok(g.some((r) => r.includes('علامة')));
});
t('17/12: لقطات الفيديو المكتوب عليها (فرانس 24: AR-...-CS، capture، miniature) مرفوضة', () => {
  for (const u of ['https://s.france24.com/media/display/x/w:1280/p:16x9/miniature-Tebboune.jpg', 'https://s.france24.com/media/display/x/w:1024/p:16x9/AR-20261217-115830-121340-CS-01.jpg', 'https://s.france24.com/media/display/x/w:1280/p:16x9/capture-1da8532f.jpg']) assert.ok(!hunt.photoOk(u), u);
  assert.ok(hunt.photoOk('https://s.france24.com/media/display/x/w:1280/p:16x9/7ebec5634f325b288892cd05cf0100f49b68911e.jpg'));
});
t('17/12: أخبار المراجعة والمحجوزة لا تظهر للقرّاء ولا على المنصّات، والمحرّرون يرسلون للمراجعة', () => {
  for (const f of ['../src/lib/sanity.js', '../scripts/meta.mjs', '../scripts/telegram.mjs', '../scripts/threads.mjs']) assert.match(readFileSync(new URL(f, import.meta.url), 'utf8'), /workflow == "published" \|\| !defined\(workflow\)/, f); // 18/12: المنشور وحده (أشدّ من إخفاء review وheld)
  for (const d of ['lebanon-1', 'lebanon-2', 'regional', 'other']) { const s = readFileSync(new URL(`../editors/${d}.md`, import.meta.url), 'utf8'); assert.ok(!s.includes('workflow:"published"'), d); assert.ok(s.includes('workflow:"review"'), d); }
  const g = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8'); assert.match(g, /kind=="news" && defined\(publishedBy\) && workflow=="review"/);
});
t('17/12: لا تعارض في تعليمات المحرّرين: لا "انشر" ولا workflow published', () => {
  for (const d of ['lebanon-1', 'lebanon-2', 'regional', 'other']) { const s = readFileSync(new URL(`../editors/${d}.md`, import.meta.url), 'utf8'); assert.ok(!s.includes('no review queue'), d); assert.ok(!s.includes('is not set to "published"'), d); }
});
t('17/12: فحص السلامة يترك review وheld ويعيد الإرسال للبوّابة، والليلي يرسل ولا ينشر', () => {
  for (const d of ['lebanon-1', 'lebanon-2', 'regional', 'other']) { const s = readFileSync(new URL(`../editors/${d}.md`, import.meta.url), 'utf8'); assert.ok(s.includes('!(workflow in ["published","review","held"])'), d); assert.ok(!s.includes('workflow != "published" ||'), d); }
  const n = readFileSync(new URL('../editors/night.md', import.meta.url), 'utf8'); assert.ok(n.includes('SEND, never publish')); assert.ok(n.includes('workflow:"review"'));
});
t('17/12: سجلّ الخبر عند الإرسال يقول "review" لا "published"', () => {
  for (const d of ['lebanon-1', 'lebanon-2', 'regional', 'other', 'night']) { const s = readFileSync(new URL(`../editors/${d}.md`, import.meta.url), 'utf8'); assert.ok(!s.includes('status:"published"') && !s.includes('sent-for-review'), d); assert.ok(s.includes('status:"review",by:"هيئة التحرير"'), d); }
});
t('17/12: لا بقايا قوالب تظهر نصّاً في شريط العاجل (الأقواس فوق الصورة الرئيسية)', () => {
  const b = readFileSync(new URL('../src/components/Breaking.astro', import.meta.url), 'utf8');
  const markup = b.split('---')[2].split('<script>')[0];
  assert.ok(!/\n\)\)\}\s*$/.test(markup) && !/<\/div>\s*\n\)\}\s*\n\s+<\/span>/.test(markup));
  const opens = (markup.match(/\{/g) || []).length, closes = (markup.match(/\}/g) || []).length;
  assert.equal(opens, closes);
});

t('17/12: لا خبر دون صورة تطابق مضمونه: لا "نشر بلا صورة" في أيّ تعليمات', () => {
  const q = readFileSync(new URL('../editors/_quality.md', import.meta.url), 'utf8');
  assert.ok(!q.includes('leave mainImage empty and publish') && q.includes('NEVER published without an image'));
  const m = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  assert.ok(!/publish WITHOUT image/i.test(m) && m.includes('NO story is published without an image that matches it'));
  for (const d of ['lebanon-1', 'lebanon-2', 'regional', 'other']) assert.ok(readFileSync(new URL(`../editors/${d}.md`, import.meta.url), 'utf8').includes('never published without one'), d);
});
t('17/12: الخبر المنشور يُصلَح في مكانه ولا يُسحب بسبب الصورة', () => {
  const m = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  assert.ok(!m.includes('if it finds none, unpublish_documents') && m.includes('NEVER unpublish it'));
});
{
  // البوّابة تُصلح الصورة قبل القرار: صورة الفريق من المكتبة أوّلاً، ولا شيء عامّ.
  const { libraryMatcher } = await import('../scripts/library-match.mjs');
  const { imageFixer } = await import('../scripts/image-fix.mjs');
  const library = [{ _id: 'a1', name: 'نواف سلام', category: 'person', aliases: ['@سلام'], team: ['image-salam-800x600-jpg'], credits: [] }];
  const responses = [library, [], ['image-other']];
  const q = async () => responses.shift();
  const fixer = await imageFixer({ query: q, env: {}, badHosts: [] });
  const local = await fixer({ _id: 'x', title: 'سلام: لن نضحّي بأهالي بيروت', section: 'local' });
  const notLocal = await fixer({ _id: 'y', title: 'سلام في الشرق الأوسط بعيد', section: 'regional' });
  t('17/12: البوّابة تأخذ صورة الفريق للاسم قبل الحجز، وتحترم قيد @ للأخبار المحلّية', () => {
    assert.equal(local?.ref, 'image-salam-800x600-jpg');
    assert.equal(notLocal, null);
    assert.equal(typeof libraryMatcher(library), 'function');
    const g = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
    assert.match(g, /imageFixer/); assert.match(g, /if \(fixed\) muts\.push/);
  });
}
{
  // إصلاح صور المنشور في مكانه (17/12/2026، شرط الناشر: صورة تعبّر عن الخبر، بلا علامات مائية ولا شعارات).
  const { imageFixer } = await import('../scripts/image-fix.mjs');
  const { needsFix, START } = await import('../scripts/live-image-fix.mjs');
  const pool = [{ _id: 'p1', title: 'بطريرك القدس للاتين يزور غزة قبيل عيد الميلاد', source: 'العربي الجديد', feedImage: 'https://www.alaraby.co.uk/files/GettyImages-2309652101.jpg' }];
  // صورة مكان من المكتبة (غزة) لا تُستعمل: صورة الحدث نفسه أولى.
  const library = [{ _id: 'g', name: 'غزة', category: 'place', aliases: [], team: ['image-gaza-800x600-jpg'], credits: [] }];
  const mk = async (rejected = []) => { const r = [library, pool, []]; return imageFixer({ query: async () => r.shift(), env: {}, badHosts: ['aa.com.tr'], rejected, dry: true }); };
  const story = { _id: 'x', title: 'بطريرك القدس للاتين يزور مخيماً للنازحين في غزة: الاحتياجات هائلة', section: 'regional' };
  const got = await (await mk())(story);
  const none = await (await mk([pool[0].feedImage]))(story);
  t('17/12: المنشور بلا صورة يأخذ صورة الحدث نفسه لا صورة مكان، والمرفوض لا يُستعمل', () => {
    assert.equal(got?.dryUrl, pool[0].feedImage);
    assert.equal(none, null);
  });
  t('17/12: إصلاح المنشور: صورة المصدر الممنوعة تُلتقط، وخبر الفريق البشري لا يُمسّ، ولا شيء قبل 17/12', () => {
    const aa = 'https://web-cdnprod.aa.com.tr/uploads/thumbs_b_c_cbb0.jpg';
    assert.ok(needsFix({ feedImage: aa }, ['aa.com.tr']).length > 0);
    assert.equal(needsFix({ feedImage: aa, team: true }, ['aa.com.tr']).length, 0);
    assert.equal(needsFix({ feedImage: 'https://www.alquds.co.uk/wp-content/uploads/2026/12/10-12.jpg' }, []).length, 0);
    assert.ok(Date.parse(START) <= Date.parse('2026-12-17T00:00:00+02:00'));
    const lib = readFileSync(new URL('../scripts/image-fix.mjs', import.meta.url), 'utf8');
    assert.match(lib, /tried\.has/);
    assert.match(lib, /!defined\(logoOf\)/); assert.match(lib, /category === 'person'/);
    assert.match(readFileSync(new URL('../.github/workflows/gate.yml', import.meta.url), 'utf8'), /live-image-fix\.mjs/);
  });
}
{
  // كلّ المصادر مفتوحة (الناشر، 17/12/2026، 23:25): المحدّدات وحدها صورة تعبّر عن الخبر، بلا علامة مائية ولا شعار.
  const { photoOk } = await import('../scripts/image-hunt-rules.mjs');
  const { gateReasons } = await import('../scripts/gate-rules.mjs');
  const { imageFixer } = await import('../scripts/image-fix.mjs');
  const aa = 'https://web-cdnprod.aa.com.tr/uploads/Contents/2026/12/17/thumbs_b_c_cbb0e36f3d547730dd9a76020c459dd3.jpg';
  const banned = ['sana.sy', 'i1.hespress.com', 'cdn.sananews.sy'], nohot = ['aa.com.tr', 'lbcgroup.tv'];
  const r = [[], [], []];
  const fixer = await imageFixer({ query: async () => r.shift(), env: {}, badHosts: banned, noHotlink: nohot, dry: true });
  const own = await fixer({ _id: 'x', title: 'خبر', section: 'regional', source: 'الأناضول', feedImage: aa });
  t('17/12: كلّ المصادر مفتوحة: صورة الأناضول مقبولة وتُرفع نسخة منها؛ ما يطبع شعاره يبقى ممنوعاً', () => {
    assert.ok(photoOk(aa, banned));
    assert.ok(!photoOk('https://sana.sy/wp-content/uploads/2026/12/x.jpg', banned));
    assert.ok(!photoOk('https://i1.hespress.com/wp-content/overlay/2026/12/x.jpg', []));
    assert.ok(gateReasons({ feedImage: aa, lead: 'x'.repeat(80), excerpt: 'x', tagsN: 1 }, [], banned, nohot).includes('صورة مصدر تحتاج نسخة مرفوعة'));
    assert.equal(own?.dryUrl, aa);
    const q = readFileSync(new URL('../editors/_quality.md', import.meta.url), 'utf8');
    assert.ok(q.includes('every outlet and every source is open') && !q.includes('team photo only'));
    assert.ok(!readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8').includes('صور الأشخاص من أرشيف الفريق أو من صورة مصدر الخبر فقط'));
    const sa = readFileSync(new URL('../scripts/site-audit.mjs', import.meta.url), 'utf8');
    assert.ok(sa.includes("insert: { after: 'noHotlinkDomains[-1]'") && !sa.includes("insert: { after: 'excludedImageDomains[-1]'"));
  });
}
t('17/12: مدير التحرير يتابع الآلية: البوّابة حيّة، لا نشر دون البوّابة، وصور المنشور غير المصلَحة', () => {
  const m = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  assert.ok(m.includes('STEP 2b. THE MACHINE UNDER THE NEWSROOM') && m.includes('*[_id=="live-image-fix"][0]{at,unresolved}') && m.includes('GATE ALIVE') && m.includes('NO BYPASS'));
  const b = m.split('STEP 2b.')[1].split('STEP 3.')[0];
  assert.ok(!/unpublish_documents/.test(b) && b.includes('NEVER unpublish'));
});
t('18/12: الموقع والمنصّات يعرضون المنشور وحده: المرفوض (incoming) لا يظهر للقارئ', () => {
  for (const f of ['../src/lib/sanity.js', '../src/lib/archive.js', '../scripts/telegram.mjs', '../scripts/meta.mjs', '../scripts/threads.mjs']) {
    const s = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!s.includes('!(workflow in ["review", "held"])') && s.includes('workflow == "published" || !defined(workflow)'), f);
  }
});
t('18/12: الصورة المربوطة على الموقع تُفحص: لا هسبريس overlay ولا BBC branded ولا منفذ لا يظهر بالربط', () => {
  const s = readFileSync(new URL('../src/lib/sanity.js', import.meta.url), 'utf8');
  assert.ok(s.includes('tidyImg(safeImage(a.image, a.sourceUrl))') && s.includes('...(d.noHot || [])'));
  const LOGO = /\/(overlay|branded_[a-z]+)\//i;
  assert.ok(LOGO.test('https://ichef.bbci.co.uk/news/1200/branded_arabic/6f75/live/x.jpg') && LOGO.test('https://i1.hespress.com/wp-content/overlay/2026/12/x.jpg'));
});
{
  const { sameStory, photoOk } = await import('../scripts/image-hunt-rules.mjs');
  t('18/12: المبالغ والعملات لا تجعل خبرين حدثاً واحداً، وصور BBC المطبوع عليها شعارها مرفوضة', () => {
    assert.equal(sameStory('أوكرانيا تتلقى 3 مليارات يورو من الاتحاد الأوروبي ضمن الشريحة العاشرة', 'الاتحاد الأوروبي يفرض على تيك توك غرامة قياسية بقيمة 1.91 مليار يورو'), false);
    assert.equal(sameStory('بطريرك القدس للاتين يزور مخيماً للنازحين في غزة: الاحتياجات هائلة', 'بطريرك القدس للاتين يزور غزة قبيل عيد الميلاد'), true);
    assert.equal(photoOk('https://ichef.bbci.co.uk/news/1200/branded_arabic/6f75/live/x.jpg'), false);
    assert.ok(readFileSync(new URL('../editors/_quality.md', import.meta.url), 'utf8').includes('DESIGNED CARDS'));
  });
}
t('18/12: شريط العاجل لا يذكر المصدر', () => {
  const b = readFileSync(new URL('../src/components/Breaking.astro', import.meta.url), 'utf8');
  assert.ok(!b.includes('(${w.source})') && !/w\.source/.test(b));
  // 18/12: تعليق في منتصف سطر عطّل البناء: الكود يجب أن يُقرأ.
  const code = b.split('---')[1].replace(/^import .*$/mg, '').replace(/await /g, '');
  assert.doesNotThrow(() => new Function('getData', 'articleUrl', code));
});
{
  // صورة المشاركة على منصّات التواصل (18/12/2026).
  const { imageFixer } = await import('../scripts/image-fix.mjs');
  const r = [[], [], []];
  const fx = await imageFixer({ query: async () => r.shift(), env: {}, badHosts: ['sana.sy'], dry: true });
  const c1 = await fx.copy({ _id: 'x', source: 'العربي الجديد', feedImage: 'https://www.alaraby.co.uk/sites/default/files/2026-12/GettyImages-1.jpg' });
  const c2 = await fx.copy({ _id: 'y', ref: 'image-a', feedImage: 'https://www.alaraby.co.uk/x.jpg' });
  const c3 = await fx.copy({ _id: 'z', feedImage: 'https://sana.sy/wp-content/uploads/x.jpg' });
  t('18/12: صورة المشاركة: من Sanity أوّلاً بصيغة JPEG وأبعاد معلنة، وكلّ خبر يأخذ نسخة مرفوعة من صورة مصدره', () => {
    const base = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
    assert.ok(base.includes('fm=jpg') && !base.includes('auto=format') && base.includes('og:image:width') && base.includes('og:image:height'));
    const page = readFileSync(new URL('../src/pages/[kind]/[slug].astro', import.meta.url), 'utf8');
    assert.ok(page.includes('[a.image?.url, a.image?.fb].find') && page.includes('image={shareImage}'));
    assert.ok(c1?.dryUrl && c2 === null && c3 === null);
    const g = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
    assert.match(g, /fixed = await fix\.copy\(a\)/);
    assert.match(readFileSync(new URL('../scripts/live-image-fix.mjs', import.meta.url), 'utf8'), /toCopy/);
  });
}
t('18/12: الموقع يحدّث معاينات فيسبوك وحده: نافذة ساعة وإعادة قراءة شاملة لمرّة واحدة بعد إصلاح صورة المشاركة', () => {
  const s = readFileSync(new URL('../scripts/fb-refresh.mjs', import.meta.url), 'utf8');
  assert.ok(s.includes('60 * 60e3') && s.includes("BACKFILL = 'og-sanity-jpeg-2026-12-18'") && s.includes('scrape=true'));
  assert.match(readFileSync(new URL('../.github/workflows/telegram.yml', import.meta.url), 'utf8'), /fb-refresh\.mjs/);
});
t('18/12: عناوين الأخبار الخدمية اللبنانية بصيغة البحث، والمحلّي الأصلي أوّلاً (مكتبا لبنان)', () => {
  for (const d of ['lebanon-1', 'lebanon-2']) { const s = readFileSync(new URL(`../editors/${d}.md`, import.meta.url), 'utf8'); assert.ok(s.includes('SEARCH-STYLE TITLE'), d); assert.ok(s.includes('ORIGINAL FIRST'), d); assert.ok(s.includes('معبر العريضة'), d); }
});
t('18/12: محرّر المنوّعات والأخبار الغريبة: مكتب خاصّ يرسل للبوّابة، وطابور خاصّ، والأقسام تقدّم الرياضة المصرية', () => {
  const v = readFileSync(new URL('../editors/variety.md', import.meta.url), 'utf8');
  assert.ok(v.includes('desk-queue-variety') && v.includes('ODD NEWS IS OFTEN FAKE') && v.includes('workflow:"review"') && v.includes('status:"review",by:"هيئة التحرير"'));
  assert.ok(v.includes('!(workflow in ["published","review","held"])') && !v.includes('workflow:"published"') && !v.includes('economy first'));
  const o = readFileSync(new URL('../editors/other.md', import.meta.url), 'utf8');
  assert.ok(o.includes('EGYPTIAN FOOTBALL FIRST') && !o.includes('"sports","variety"') && o.includes('section: economy, health or sports.'));
  const tr = tri;
  assert.equal(tr.deskOf({ section: 'variety', title: 'لبنان' }), 'variety');
  assert.equal(tr.deskOf({ section: 'sports', title: 'الأهلي المصري' }), 'other');
  assert.ok('variety' in tr.buildQueues([], []));
  const cr = { DESKS: DESKS_ };
  assert.deepEqual(cr.DESKS.variety.sections, ['variety']); assert.ok(!cr.DESKS.other.sections.includes('variety'));
  assert.match(readFileSync(new URL('../scripts/editor-sync.mjs', import.meta.url), 'utf8'), /variety: 'محرّر المنوّعات/);
});
t('18/12: طابورا الأقسام والمنوّعات: لا يُستبعد كووورة وسيدتي، والسياسي من خلاصة المنوّعات يعود للأخبار، والكرة المصرية أوّلاً', () => {
  const now = Date.parse('2026-12-18T13:00:00Z'), at = '2026-12-18T12:50:00Z';
  const inc = [
    { _id: 'a', title: 'الأهلي يفوز على الزمالك في قمة الدوري المصري', section: 'sports', source: 'كووورة', _createdAt: at },
    { _id: 'b', title: 'برشلونة يتعادل مع إشبيلية في الدوري الإسباني', section: 'sports', source: 'الجزيرة', _createdAt: at },
    { _id: 'c', title: 'هاتف يغني للمحتفلين بالميلاد مجاناً منذ 66 عاماً', section: 'variety', source: 'الشرق الأوسط', _createdAt: at },
    { _id: 'd', title: 'قتيلان و10 مصابين في إطلاق نار قرب مسجد بإيران', section: 'variety', source: 'الشرق الأوسط', _createdAt: at },
    { _id: 'e', title: 'الشرق الأوسط: تغطية شاملة لأخبار اليوم العربية والعالمية', section: 'variety', source: 'الشرق الأوسط', _createdAt: at },
    { _id: 'f', title: 'أحلام تحيي حفلاً ضمن موسم الرياض', section: 'variety', source: 'سيدتي', _createdAt: at },
  ];
  const q = tri.buildQueues(inc, [], now);
  assert.equal(q.other[0].ids[0], 'a'); assert.equal(q.other.length, 2);
  assert.deepEqual(q.variety.map((c) => c.ids[0]).sort(), ['c', 'f']);
  assert.ok(q.regional.some((c) => c.ids[0] === 'd'));
});
t('18/12: سكربت الطابور: since وsince72 معرّفان في سطر واحد بلا تعليق يقطعه', () => {
  const s = readFileSync(new URL('../scripts/desk-queue.mjs', import.meta.url), 'utf8');
  assert.match(s, /^const since = new Date\(now - 6 \* 3600e3\)\.toISOString\(\), since72 = /m);
});

{
  const { deskOf } = await import('../scripts/triage-rules.mjs');
  t('18/12: طابور المنوّعات لا يحمل مباريات ولا أسعاراً (خلاصات "منوّعات" مختلطة)', () => {
    assert.equal(deskOf({ section: 'variety', title: 'بث مباشر لحظة بلحظة: مباراة بيراميدز والهلال في دوري أبطال أفريقيا' }), 'other');
    assert.equal(deskOf({ section: 'variety', title: 'سعر الذهب اليوم عيار 21 الآن في مصر' }), 'other');
    assert.equal(deskOf({ section: 'variety', title: '«الست لما»... مغامرة سينمائية جديدة ليسرا تجلب انتقادات بمصر' }), 'variety');
  });
}
t('19/12: البوّابة تعمل أيضاً من مهمّة تيليغرام، بقفل 4 دقائق، وجدولها بعيد عن الدقائق المزدحمة', () => {
  const tg = readFileSync(new URL('../.github/workflows/telegram.yml', import.meta.url), 'utf8');
  assert.ok(tg.includes('node scripts/gate.mjs') && tg.indexOf('scripts/gate.mjs') < tg.indexOf('scripts/telegram.mjs'));
  const g = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
  assert.ok(g.includes('gate-state') && g.includes('4 * 60e3'));
  assert.ok(readFileSync(new URL('../.github/workflows/gate.yml', import.meta.url), 'utf8').includes("'2-59/5 * * * *'"));
  assert.ok(readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8').includes('*[_id=="gate-state"][0]{at,by}'));
});
t('21/12: لا خبر يضيع: المكاتب تقرأ أوامر المدير والعاجل أوّلاً، والعاجل لأوّل مكتب مناوب، ومكتبا لبنان كلّ ساعة، ونصيب ثابت للأقسام، والمدير لا يحجب المؤكَّد', () => {
  const q = readFileSync(new URL('../editors/_quality.md', import.meta.url), 'utf8');
  assert.ok(q.indexOf('00. ORDERS AND BREAKING NEWS FIRST') < q.indexOf('0. BEFORE ANYTHING'));
  assert.ok(q.includes('newsroom-directives') && q.includes('breaking-watch') && q.includes('first desk on duty') && q.includes('AFP'));
  const l1 = readFileSync(new URL('../editors/lebanon-1.md', import.meta.url), 'utf8'), l2 = readFileSync(new URL('../editors/lebanon-2.md', import.meta.url), 'utf8');
  assert.ok(l1.includes('EVERY HOUR at :43') && l1.includes('at least 4 LEBANESE') && !l1.includes('every 2 hours'));
  assert.ok(l2.includes('EVERY HOUR at :13') && !l2.includes('every 2 hours'));
  const o = readFileSync(new URL('../editors/other.md', import.meta.url), 'utf8');
  assert.ok(o.includes('2 ECONOMY stories, 2 SPORTS stories'));
  const m = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  assert.ok(m.includes('STEP 2c. NOTHING LEFT BEHIND') && m.includes('STEP 2d. SHARE OF EACH SECTION') && m.includes('NEVER HOLD BACK CONFIRMED NEWS'));
  assert.equal(DESKS_['lebanon-1'].every, 1); assert.equal(DESKS_['lebanon-2'].every, 1);
});
t('21/12: مزامنة التعليمات تحذف التقارير القديمة بالمفاتيح لا بالمدى (توقّفت المزامنة بعد المكتب الأوّل)', () => {
  const s = readFileSync(new URL('../scripts/editor-sync.mjs', import.meta.url), 'utf8');
  assert.ok(!s.includes('runs[0...') && s.includes('runs[_key=='));
});
t('21/12: الالتزام: غياب المكتب الساعي، والدورة تحت الحدّ الأدنى، والعاجل المتأخّر، وتأخّر لبنان كلّها مخالفات يحاسب عليها المدير', () => {
  const now = Date.parse('2026-12-21T11:00:00Z');
  const r1 = checkDesk('lebanon-1', [{ at: '2026-12-21T07:47:00Z', published: 3, report: 'QUALITY: 1' }], [], now);
  assert.ok(r1.violations.some((x) => x.kind === 'missed-runs'));
  const r2 = checkDesk('lebanon-1', [{ at: '2026-12-21T10:45:00Z', published: 2, report: 'QUALITY: 1' }], [], now);
  assert.ok(r2.violations.some((x) => x.kind === 'under-quota') && !r2.violations.some((x) => x.kind === 'missed-runs'));
  const s = checkSite([], [{ title: 'توقيف قائد الجيش السابق', at: '2026-12-21T08:25:00Z' }, { title: 'منشور', at: '2026-12-21T08:25:00Z', storyId: 'x' }], now);
  assert.equal(s.filter((x) => x.kind === 'breaking-late').length, 1);
  assert.ok(s.some((x) => x.kind === 'lebanon-behind'));
  const m = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  assert.ok(m.includes('STEP 2e. DISCIPLINE'));
});
const GR_ = await import('../scripts/gate-rules.mjs');
const { confirmedBreaking, sameNamedEvent } = GR_;
t('21/12: البوّابة تنشر العاجل الذي رصده نظام العاجل ولا تحجزه لمدير التحرير ساعة', () => {
  const watch = ['مصر.. وفاة "الكينغ" محمد منير', 'توقيف قائد الجيش ومدير المخابرات السابقَين بملف انفجار بيروت'];
  assert.ok(confirmedBreaking('السيسي ينعى الفنان محمد منير', watch));
  assert.ok(confirmedBreaking('مذكرة توقيف بحق قائد الجيش الأسبق بملف انفجار مرفأ بيروت', watch));
  assert.ok(!confirmedBreaking('غارة إسرائيلية على جنوب لبنان', watch));
  assert.match(readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8'), /a\.breaking && !confirmedBreaking\(a\.title, d\.watch/);
});
t('21/12: العاجل مؤكَّد بثلاثة مصادر في الوارد بعد انتهاء رصده، والمكرّر بأسماء مشتركة يُحجز ولو في الدفعة نفسها', () => {
  const inc = [{ title: 'مذكرة توقيف بحق قهوجي في ملف انفجار مرفأ بيروت', source: 'القدس العربي' }, { title: 'مذكرات توقيف لقهوجي وضاهر وإبراهيم بملف انفجار بيروت', source: 'العربي الجديد' }, { title: 'البيطار يصدر مذكرات توقيف بحق قهوجي وضاهر في ملف المرفأ', source: 'النهار' }];
  assert.ok(confirmedBreaking('مذكرات توقيف بحق قهوجي وضاهر في ملف انفجار مرفأ بيروت', [], inc));
  assert.ok(!confirmedBreaking('غارة على جنوب لبنان', [], inc));
  assert.ok(sameNamedEvent('رحيل المغني المصري محمد منير عن 72 عاماً', 'وفاة الفنان المصري محمد منير عن 72 عاماً'));
  assert.ok(!sameNamedEvent('محمد منير أنهى تسجيل أغنية «دروس العمر» قبل دخوله المستشفى', 'وفاة الفنان المصري محمد منير عن 72 عاماً'));
  assert.match(readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8'), /\(d\.recent \|\|= \[\]\)\.push/);
});
t('21/12: موجز الصحافة الإسرائيلية: يُكتب في أوّل دورة بعد 12:03 إن غاب، ويُرسل review لا incoming، والبوّابة لا تعدّه مكرّراً', () => {
  // 22/12: الموجز انتقل إلى محرّر الصحافة العالمية (دورتان 12:07 و15:07، والثانية احتياطية)، والإقليمي احتياط ثالث بعد 16:03.
  const r = readFileSync(new URL('../editors/world-press.md', import.meta.url), 'utf8');
  assert.ok(r.includes('12:07 and 15:07') && r.includes('Never leave a digest in "incoming"') && r.includes('workflow "review"'));
  const { gateReasons } = GR_;
  const a = { _id: 'n', kind: 'news', slug: 'israeli-press-2026-12-21', title: 'موجز الصحافة الإسرائيلية: الاثنين 21 كانون الأول', excerpt: 'x', tagsN: 2, ref: 'image-c25d34696e78d542bfdfe3a9c95713d7d596f782-1280x542-jpg', w: 1280, lead: 'هآرتس: خبر', section: 'world-press', desk: 'regional' };
  const rs = gateReasons(a, [{ _id: 'o', title: 'موجز الصحافة الإسرائيلية: السبت 19 كانون الأول' }]);
  assert.ok(!rs.some((x) => /مكرّر/.test(x)));
});
t('21/12: النظام يجلب نصّ البطاقات العليا في الطوابير قبل المحرّر، فلا يقف خبر مهمّ عند إذن الجلب', () => {
  const w = readFileSync(new URL('../.github/workflows/telegram.yml', import.meta.url), 'utf8');
  assert.ok(w.indexOf('desk-queue.mjs') < w.indexOf('text-fill.mjs'));
  const f = readFileSync(new URL('../scripts/text-fill.mjs', import.meta.url), 'utf8');
  assert.ok(f.includes('desk-queue-') && f.includes('feedText') && f.includes('realLink') && f.includes('textFillTried'));
  const n = readFileSync(new URL('../scripts/fetch-news.mjs', import.meta.url), 'utf8');
  assert.ok(n.includes("from './article-text.mjs'") && !n.includes('function articleText('));
});
t('21/12: النصّ في البطاقة: المحرّر يقرأ نصوص كلّ مصادر البطاقة ولا يتخطّى خبراً لأنّ مصدراً واحداً بلا نصّ', () => {
  const q = readFileSync(new URL('../editors/_quality.md', import.meta.url), 'utf8');
  assert.ok(q.includes('THE TEXT IS IN THE CARD') && q.includes('Never skip a card because one outlet has no text'));
  assert.ok(q.indexOf('THE TEXT IS IN THE CARD') < q.indexOf('0. BEFORE ANYTHING'));
});
const { placeOf } = await import('../src/lib/places.js');
t('21/12: Google يعرف ما نغطّيه: المؤسّسة تعلن مناطقها وموضوعاتها، والخبر يعلن مكانه', () => {
  assert.equal(placeOf('مذكرات توقيف بحق قهوجي في ملف انفجار مرفأ بيروت', []), 'لبنان');
  assert.equal(placeOf('الأهلي يفوز', ['الدوري المصري']), 'مصر');
  assert.equal(placeOf('خبر عامّ', []), '');
  const b = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
  assert.ok(b.includes('areaServed') && b.includes('knowsAbout'));
  const s = readFileSync(new URL('../src/pages/[kind]/[slug].astro', import.meta.url), 'utf8');
  assert.ok(s.includes('contentLocation') && s.includes("from '../../lib/places.js'"));
});
const YT_ = await import('../scripts/youtube-rules.mjs');
t('21/12: فيديوهات يوتيوب تصل وحدها إلى قسم الوسائط، والحلقة بالعنوان نفسه يُضاف إليها الفيديو، وللفيديو بيانات منظّمة', () => {
  const v = YT_.parseFeed('<feed><entry><yt:videoId>abc123XYZ_-</yt:videoId><title>لماذا لا تتغيّر الحكومة ؟</title><published>2026-12-13T20:00:00+00:00</published><media:description>وصف</media:description></entry></feed>');
  assert.equal(v.length, 1); assert.equal(v[0].id, 'abc123XYZ_-');
  assert.equal(YT_.norm('لماذا لا تتغيّر الحكومة ؟'), YT_.norm('لماذا لا تتغير الحكومة؟'));
  assert.equal(YT_.norm('استمع عبر AXIOM+ المقاتلون الأجانب في سوريا'), YT_.norm('المقاتلون الأجانب في سوريا'));
  assert.match(readFileSync(new URL('../src/pages/media/[slug].astro', import.meta.url), 'utf8'), /VideoObject/);
  assert.match(readFileSync(new URL('../.github/workflows/telegram.yml', import.meta.url), 'utf8'), /youtube-sync\.mjs/);
});
t('21/12: عناوين يوتيوب على الموقع بإملاء كامل: بلا وسوم ولا كلمات مقطّعة، وعنوان المقالة المربوطة أوّلاً', () => {
  assert.equal(YT_.cleanTitle('خط. ر الميليشيـ. ات الاجنبية في سوريا |+AXIOM# يلقي الضوء #فريد_ناصر'), 'خطر الميليشيات الاجنبية في سوريا');
  assert.equal(YT_.cleanTitle('بين الجغرافيا والموازنة: اقتصاد الأزمات ... أين يقف المواطن المصري؟ #news'), 'بين الجغرافيا والموازنة: اقتصاد الأزمات ... أين يقف المواطن المصري؟');
  assert.equal(YT_.cleanTitle('م المشهد اللبناني - ملخص من #وحدة_تحليل axiom+ المقال كامل في صندوق الوصف'), 'م المشهد اللبناني');
  assert.equal(YT_.siteSlug('رابط https://axiomplusmedia.com/analysis/%D9%85%D9%88%D8%A7-x/ هنا'), 'موا-x');
});
t('21/12: «بودكاست AXIOM+» صار «شورت AXIOM+»: في دقيقة أبرز التحليلات من الموقع إلى القناة بفيديو', () => {
  const i = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.ok(i.includes('شورت AXIOM+') && i.includes('في دقيقة: أبرز التحليلات، من الموقع إلى القناة بفيديو') && !i.includes('بودكاست AXIOM+'));
  const c = readFileSync(new URL('../src/lib/config.js', import.meta.url), 'utf8');
  assert.ok(c.includes("short: 'شورت'") && !c.includes("{ label: 'بودكاست'")); // 26/12: الشورت نوع مستقلّ عن الفيديو
});
t('21/12: قوائم تشغيل القناة تصير برامج في قسم الوسائط، وكلّ فيديو يُنسب إلى برنامجه', () => {
  const s = readFileSync(new URL('../scripts/youtube-sync.mjs', import.meta.url), 'utf8');
  assert.ok(s.includes('/playlists') && s.includes("_type: 'program'") && s.includes('playlist_id=') && s.includes("setIfMissing: { program:"));
});
t('21/12: فيديو النقاش بشخصيتين: يُفصل الصوتان، ويُولَّد الفيديو، ولا يُنشر إلّا بعد مراجعة الناشر', () => {
  const w = readFileSync(new URL('../.github/workflows/avatar.yml', import.meta.url), 'utf8');
  assert.ok(w.includes('workflow_dispatch') && !w.includes('schedule') && w.includes('WAVESPEED_API_KEY: ${{ secrets.WAVESPEED_API_KEY }}'));
  const a = readFileSync(new URL('../scripts/avatar/avatar-video.mjs', import.meta.url), 'utf8');
  assert.ok(a.includes("order: 'meanwhile'") && a.includes('بانتظار مراجعة الناشر') && !a.includes('youtube'));
});


// 22/12/2026 (Search Console): روابط 404 تُحوَّل إلى مكانها أو إلى أقرب خبر؛ وعناوين بلغة البحث لكلّ المكاتب.
{
  const { bestSlug, slugWords, normSlug } = await import('../src/lib/slug-match.js');
  t('SLUG_ يحوّل الرابط المحذوف إلى خبر الحدث نفسه', () => {
    const c = [{ slug: 'berri-dahr-al-baidar-judicial-council' }, { slug: 'marib-ballistic-missiles' }];
    assert.equal(bestSlug('berri-dahr-albaydar-referral-20261210', c), null); // كلمات مختلفة الإملاء: لا تخمين
    assert.equal(bestSlug('berri-dahr-baidar-referral-20261210', c)?.slug, 'berri-dahr-al-baidar-judicial-council');
  });
  t('SLUG_ لا يحوّل إلى خبر آخر في الملفّ نفسه (برّي ليس الخوري)', () => {
    assert.equal(bestSlug('berri-dahr-albaydar-referral-20261210', [{ slug: 'lb-khoury-dahr-albeidar-referral' }]), null);
    assert.equal(bestSlug('houthi-riyadh-tower-attack', [{ slug: 'riyadh-tower-houthi-attack-13-injured' }])?.slug, 'riyadh-tower-houthi-attack-13-injured');
  });
  t('SLUG_ لا يحوّل بكلمة واحدة مشتركة', () => {
    assert.equal(bestSlug('houthi-riyadh-tower-attack', [{ slug: 'houthi-marib-missiles' }]), null);
  });
  t('SLUG_ يتجاهل الأرقام والكلمات العامّة', () => {
    assert.deepEqual(slugWords('knesset-eisenkot-confidence-vote-2026'), ['knesset', 'eisenkot', 'confidence', 'vote']);
  });
  t('SLUG_ روابط الكتّاب بمسافات وأحرف كبيرة', () => {
    assert.equal(normSlug('Imad Salam'), 'imad-salam'); assert.equal(normSlug('Farid Naser '), 'farid-naser'); assert.equal(normSlug('Lyal ghaleb'), 'lyal-ghaleb');
  });
  t('SLUG_ صفحة المادّة: تحويل 301 وأخبار بلا نوع وزرّ التعديل بلا رابط في الصفحة', () => {
    const page = readFileSync(new URL('../src/pages/[kind]/[slug].astro', import.meta.url), 'utf8');
    assert.ok(page.includes("Astro.redirect(u, 301)") && page.includes('bestSlug('));
    assert.ok(!page.includes('href={`https://admin.axiomplusmedia.com/intent'), 'رابط اللوحة لا يُكتب في HTML');
    assert.ok(readFileSync(new URL('../src/lib/sanity.js', import.meta.url), 'utf8').includes("|| !defined(kind)"));
  });
  t('SLUG_ robots يمنع cdn-cgi', () => {
    assert.ok(readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8').includes('Disallow: /cdn-cgi/'));
  });
  t('TITLE_ قاعدة العنوان والوصف لكلّ المكاتب', () => {
    const q = readFileSync(new URL('../editors/_quality.md', import.meta.url), 'utf8');
    assert.ok(q.includes('TITLES AND EXCERPTS THAT GET CLICKS') && q.includes('120 to 160 characters') && q.includes('every desk'));
  });
}

// 22/12/2026 (الناشر: "صورة للزيدي عليها علامة آر تي"): صور RT في قسمي features وpress عليها شعار القناة.
{
  const { stampedBySource } = await import('../src/lib/image-stamp.js');
  const H = await import('../scripts/image-hunt-rules.mjs');
  const img = 'https://cdnv.russiatoday.com/media/pics/2026.12/original/6b29aeee4c59b741f7799999.png';
  t('STAMP_ صورة RT من قسم التقارير المصوّرة مرفوضة', () => assert.equal(stampedBySource('https://rtarabic.com/features/1866277-x/', img), true));
  t('STAMP_ صورة RT من قسم الصحافة مرفوضة', () => assert.equal(H.photoOk(img, [], 'https://rtarabic.com/press/1866084-x/'), false));
  t('STAMP_ صورة خبر RT عادي مقبولة', () => assert.equal(H.photoOk(img, [], 'https://rtarabic.com/world/1865472-x/'), true));
  t('STAMP_ الموقع لا يعرض صورة RT المربوطة من قسم features', () => {
    const a = fix({ _id: 'x', kind: 'news', title: 't', slug: 's', sourceUrl: 'https://rtarabic.com/features/1-x/', image: { url: img, credit: 'RT' } });
    assert.equal(a.image, null);
  });
}
// 22/12/2026 (الناشر: "موجز الصحافة الإسرائيلية لم ينشر اليوم"): نُشر بوسم "إسرائيل" وحده فلم يظهر في الرئيسية.
{
  const { isDigest } = await import('../src/lib/sanity.js');
  t('DIGEST_ الموجز يُعرف برابطه ولو نقص وسمه', () => assert.equal(isDigest({ kind: 'news', slug: 'israeli-press-2026-12-22', title: 'موجز الصحافة الإسرائيلية: الثلاثاء 22 ديسمبر', tags: ['إسرائيل'] }), true));
  t('DIGEST_ خبر عن إسرائيل ليس موجزاً', () => assert.equal(isDigest({ kind: 'news', slug: 'israel-x', title: 'إسرائيل تعلن', tags: ['الصحافة الإسرائيلية'] }), false));
  const idx = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  t('DIGEST_ الرئيسية تختار الموجز بـisDigest', () => assert.ok(idx.includes('A.find(isDigest)')));
}
// 22/12/2026 (الناشر: "أخبار دون صور"): خبر صورته من موقع لا تظهر صوره بالربط ولم تُرفع نسختها يعدّه صيّاد الصور بلا صورة.
{
  const hs = readFileSync(new URL('../scripts/image-hunt.mjs', import.meta.url), 'utf8');
  t('HUNT_ صيّاد الصور يلتقط صور المواقع التي لا تظهر بالربط', () => assert.ok(hs.includes('|| onNoHot(a.feedImage)') && hs.includes('noHotlinkDomains')));
  const mg = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  t('HUNT_ مدير التحرير لا ينشر خبراً صورته على موقع لا يظهر بالربط', () => assert.ok(mg.includes('does NOT count as an image')));
  const rg = readFileSync(new URL('../editors/world-press.md', import.meta.url), 'utf8');
  t('DIGEST_ وسم الموجز إلزامي في تعليمات المكتب', () => assert.ok(rg.includes('tags exactly ["الصحافة الإسرائيلية","إسرائيل"]')));
}
// 22/12/2026 (الناشر): موجز الصحافة الإسرائيلية ينتقل إلى محرّر الصحافة العالمية، ومعه موجز يومي للصحافة العالمية عن المنطقة.
{
  const wp = readFileSync(new URL('../editors/world-press.md', import.meta.url), 'utf8');
  const rg = readFileSync(new URL('../editors/regional.md', import.meta.url), 'utf8');
  t('WP_ محرّر الصحافة العالمية يكتب الموجزين برابطيهما ووسميهما', () => assert.ok(wp.includes('slug "israeli-press-<YYYY-MM-DD>"') && wp.includes('slug "world-press-<YYYY-MM-DD>"') && wp.includes('tags exactly ["الصحافة العالمية"]') && wp.includes('tags exactly ["الصحافة الإسرائيلية","إسرائيل"]')));
  t('WP_ المحرّر الإقليمي لم يعد يكتب الموجز إلّا احتياطاً بعد 16:03', () => assert.ok(!rg.includes('write today\'s digest in this run, before your quota') && rg.includes('at or after 16:03')));
  t('WP_ الموجز العالمي ليس مكرّراً بتشابه عنوانه اليومي', () => {
    const r = gate.gateReasons({ title: 'موجز الصحافة العالمية: الأربعاء 23 كانون الأول', slug: 'world-press-2026-12-23', ref: 'image-x', w: 1600, credit: '', lead: 'أبرز ما كتبته الصحف العالمية الكبرى اليوم عن المنطقة، من إيران إلى غزة والخليج ولبنان وسوريا.', excerpt: 'x', tagsN: 2 }, [{ _id: 'y', title: 'موجز الصحافة العالمية: الثلاثاء 22 كانون الأول' }]);
    assert.ok(!r.some((x) => x.startsWith('مكرّر')), r.join('، '));
  });
  const fn = readFileSync(new URL('../scripts/fetch-news.mjs', import.meta.url), 'utf8');
  t('WP_ موادّ الصحافة العالمية تبقى 30 ساعة للموجز', () => assert.ok(fn.includes('section == "world-press") && _createdAt < $ci')));
}
// 22/12/2026 (الناشر: "الشعارات واللوغوات تعود"): البوّابة تفحص الصورة التي سيراها القارئ بنموذج رؤية قبل النشر.
{
  const G2 = await import('../scripts/gate-rules.mjs');
  t('LOGO_ رابط الصورة من معرّف الأصل', () => assert.equal(G2.assetUrl('image-9c32a274603386f9c410dd440d029c3a36b3766e-870x490-png'), 'https://cdn.sanity.io/images/9rw3viyf/production/9c32a274603386f9c410dd440d029c3a36b3766e-870x490.png'));
  t('LOGO_ الموجزان لا يُفحصان (غلافاهما من تصميمنا)', () => assert.ok(G2.isDigestSlug('world-press-2026-12-23') && G2.isDigestSlug('israeli-press-2026-12-23') && !G2.isDigestSlug('israel-x')));
  t('LOGO_ سبب الحجز يبدأ بـ"شعار على الصورة"', () => assert.ok(G2.logoReason('AFP in the bottom left corner').startsWith('شعار على الصورة: AFP')));
  const gs = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
  t('LOGO_ البوّابة تفحص قبل قرار النشر، وبعد النسخة المرفوعة', () => assert.ok(gs.indexOf('await logoCheck(seen)') > gs.indexOf('fixed = await fix.copy(a)') && gs.indexOf('await logoCheck(seen)') < gs.indexOf('const ok = reasons.length === 0')));
  const mg = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  t('LOGO_ مدير التحرير يعالج سبب "شعار على الصورة"', () => assert.ok(mg.includes('"شعار على الصورة"')));
}
// 22/12/2026 (الناشر وافق): توقيع الوكالة الصغير (AFP، Reuters) شعار ممنوع؛ الشعار في طرف الصورة يُزال بالقصّ، وما لا يُزال يعالجه مدير التحرير.
{
  const LF = await import('../scripts/logo-fix.mjs');
  t('NOLOGO_ القصّ يبدأ بالأسفل ثمّ الأعلى ثمّ كليهما ويحفظ العرض', () => { const r = LF.cropRects(1200, 630); assert.deepEqual(r.map((x) => x.side), ['الأسفل', 'الأعلى', 'الأعلى والأسفل']); assert.ok(r.every((x) => x.rect[2] === 1200 && x.rect[3] > 400)); });
  const gs = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
  t('NOLOGO_ البوّابة تجرّب القصّ قبل الحجز', () => assert.ok(gs.indexOf('await tryCrop(seen') > gs.indexOf('await logoCheck(seen)') && gs.includes('reasons.push(logoReason(v.what))')));
  const wf = readFileSync(new URL('../.github/workflows/gate.yml', import.meta.url), 'utf8');
  t('NOLOGO_ كنّاس الشعارات يعمل بعد البوّابة', () => assert.ok(wf.includes('node scripts/logo-sweep.mjs')));
  const mg = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  t('NOLOGO_ مدير التحرير يعالج ما لم يُزل بالقصّ', () => assert.ok(mg.includes('logo-sweep-state') && mg.includes('agency credit (AFP, Reuters...)')));
}
// 22/12/2026 (الناشر: "حذفت منشور إنستغرام للزيدي عليه لوغو... قصّ فوري وتبديل فوري"): المنصّات لا تنشر صورة لم يفحصها كاشف الشعارات،
// ولا تستعمل صورة المصدر المربوطة؛ وما لا يُزال بالقصّ تُستبدل صورته فوراً في البوّابة والكنّاس.
{
  for (const f of ['meta', 'telegram']) {
    const src = readFileSync(new URL(`../scripts/${f}.mjs`, import.meta.url), 'utf8');
    t(`SOCIAL_ ${f}: الصورة لا تُنشر قبل فحص الشعارات، وبلا feedImage`, () => assert.ok(src.includes('cleared.has(a._id + \':\' + a.ref)') && src.includes('"img": mainImage.asset->url') && !src.includes('defined(feedImage) => feedImage')));
  }
  const gs = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
  t('SOCIAL_ البوّابة تستبدل الصورة قبل الحجز وتسجّل ما فحصته', () => assert.ok(gs.includes('await replaceImage(') && gs.includes("insert: { after: 'checked[-1]', items: cleared }")));
  const sw = readFileSync(new URL('../scripts/logo-sweep.mjs', import.meta.url), 'utf8');
  t('SOCIAL_ الكنّاس يستبدل ما لا يُزال بالقصّ', () => assert.ok(sw.includes('await replaceImage(a,')));
  const tg = readFileSync(new URL('../.github/workflows/telegram.yml', import.meta.url), 'utf8');
  t('SOCIAL_ كاشف الشعارات يعمل في مهمّة المنصّات قبل النشر', () => assert.ok(tg.indexOf('node scripts/logo-sweep.mjs') > 0 && tg.indexOf('node scripts/logo-sweep.mjs') < tg.indexOf('node scripts/meta.mjs') || !tg.includes('node scripts/meta.mjs')));
}
// 22/12/2026: المطابقة بالكلمات وحدها وضعت صورة مورينيو على خبر شركة سعودية (كلمة "ريال"): الصورة الأرشيفية لا تُختار إلّا بحكم نموذج لغوي.
{
  const lf = readFileSync(new URL('../scripts/logo-fix.mjs', import.meta.url), 'utf8');
  t('PICK_ الصورة الأرشيفية البديلة يختارها النموذج، ولا شيء إن تعذّر', () => assert.ok(lf.includes('/api/pick-image') && lf.includes('const p = cands[pick];') && !lf.includes('p.n >= 2 || (p.n === 1')));
}
// 23/12/2026 (الناشر: "لا أرى موجز الصحافة العالمية"): الرئيسية تعرض الموجزين معاً.
{
  const { isWorldDigest } = await import('../src/lib/sanity.js');
  t('WDIGEST_ الموجز العالمي يُعرف برابطه أو عنوانه', () => assert.ok(isWorldDigest({ kind: 'news', slug: 'world-press-2026-12-23', title: 'x' }) && isWorldDigest({ kind: 'news', slug: 'x', title: 'موجز الصحافة العالمية: الأربعاء' }) && !isWorldDigest({ kind: 'news', slug: 'israeli-press-2026-12-23', title: 'موجز الصحافة الإسرائيلية' })));
  const idx = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  const nr = readFileSync(new URL('../src/components/NewsRow.astro', import.meta.url), 'utf8');
  t('WDIGEST_ الرئيسية تمرّر الموجزين إلى صفّ الموجز', () => assert.ok(idx.includes('A.find(isWorldDigest)') && idx.includes('wdigest={wdigest}') && nr.includes("tag: 'الصحافة العالمية'")));
}
// 23/12/2026 (الناشر: "ألم تقل الصحافة العالمية ولا الإسرائيلية شيئاً عن لبنان؟"): الموجز لا يُغفل لبنان.
{
  const { lebanonGap } = await import('../scripts/gate-rules.mjs');
  const items = [{ title: 'IDF Officials Plan to Scale Back Army\'s Presence in Southern Lebanon', source: 'هآرتس' }, { title: 'Judge Issues Arrest Warrants Over 2020 Beirut Port Explosion', source: 'نيويورك تايمز' }];
  t('LEBGAP_ موجز إسرائيلي بلا لبنان وفي هآرتس مادّة عنه يُحجز', () => assert.ok(lebanonGap({ slug: 'israeli-press-2026-12-23' }, 'غزة وإيران فقط', items)));
  t('LEBGAP_ موجز عالمي بلا لبنان وفي نيويورك تايمز مادّة عنه يُحجز', () => assert.ok(lebanonGap({ slug: 'world-press-2026-12-23' }, 'إيران والعراق', items)));
  t('LEBGAP_ موجز يذكر لبنان يمرّ', () => assert.equal(lebanonGap({ slug: 'israeli-press-2026-12-23' }, 'هآرتس: الجيش يقلّص وجوده في جنوب لبنان', items), null));
  t('LEBGAP_ لا موادّ عن لبنان في صحفه = لا حجز', () => assert.equal(lebanonGap({ slug: 'world-press-2026-12-23' }, 'إيران', [items[0]]), null));
  t('LEBGAP_ الخبر العادي لا يخضع للقاعدة', () => assert.equal(lebanonGap({ slug: 'some-news' }, 'إيران', items), null));
  t('LEBGAP_ تعليمات المحرّر تفرض لبنان أوّلاً', () => assert.ok(readFileSync(new URL('../editors/world-press.md', import.meta.url), 'utf8').includes('LEBANON FIRST')));
}
// 23/12/2026: موجز لا يُسقط صحيفة مقفلة: عنوانها وملخّصها ممّا كتبته، يُنسبان إليها دون زيادة.
{
  const wp = readFileSync(new URL('../editors/world-press.md', import.meta.url), 'utf8');
  t('WPTEXT_ المادّة المقفلة تُكتب من عنوانها وملخّصها لا تُسقط', () => assert.ok(wp.includes('TEXT MISSING') && wp.includes('title and feedSummary') && !wp.includes('a point you could not read is dropped, not guessed')));
}
// 23/12/2026 (الناشر: "نشرت خاصّ، لماذا لم يأخذ مكانه؟"): أحدث خاصّ يتصدّر قسم "تحقيقات وخاصّ" ولو ظهر في الواجهة.
{
  const idx = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  t('SPECIAL_ أحدث خاصّ لا يُستبعد من قسمه بمنع التكرار', () => assert.ok(/const invLead = imageFirst\(/.test(idx) && !/const invLead = pick\(/.test(idx)));
}
// 23/12/2026 (الناشر: "نحن بحاجة إلى الاستقلالية"): النسخة المستقلّة لغرفة التحرير في D1 وR2.
{
  const { docRow, assetRow, r2KeyFor } = await import('../scripts/mirror-rules.mjs');
  const r = docRow({ _id: 'drafts.x1', _type: 'article', slug: { current: 's' }, kind: 'news', section: 'local', workflow: 'incoming', publishedAt: 'p', _createdAt: 'c', _updatedAt: 'u', _rev: 'r', title: 'ع' });
  t('MIRROR_ المسوّدة تُعلَّم وكلّ الحقول تُحفظ كاملة', () => assert.ok(r.length === 12 && r[2] === 1 && r[3] === 's' && JSON.parse(r[11]).title === 'ع'));
  t('MIRROR_ الوثيقة المنشورة ليست مسوّدة', () => assert.equal(docRow({ _id: 'x1', _type: 'article' })[2], 0));
  t('MIRROR_ صفّ الصورة يحمل الأبعاد', () => { const a = assetRow({ _id: 'image-a-10x20-jpg', _type: 'sanity.imageAsset', url: 'u', mimeType: 'image/jpeg', metadata: { dimensions: { width: 10, height: 20 } } }); assert.ok(a[1] === 'image' && a[5] === 10 && a[6] === 20); });
  t('MIRROR_ مفتاح R2 من اسم ملفّ Sanity', () => assert.equal(r2KeyFor('image-a', 'https://cdn.sanity.io/images/9rw3viyf/production/abc-10x20.jpg'), 'media/abc-10x20.jpg'));
}
// 23/12/2026: المزامنة تعمل من داخل الموقع بربط NEWSROOM، بلا رمز سرّي، ولا تكتب في Sanity.
{
  const m = readFileSync(new URL('../src/lib/mirror.js', import.meta.url), 'utf8');
  t('MIRROR_ المزامنة تقرأ من CDN العامّة ولا تكتب في Sanity', () => assert.ok(m.includes('apicdn.sanity.io') && !/mutate|SANITY_WRITE_TOKEN|Authorization/.test(m) && m.includes('env?.NEWSROOM')));
  t('MIRROR_ حماية الحذف: لا حذف إن بدت القراءة ناقصة', () => assert.ok(m.includes('gone.length < have.length / 4')));
}
// 24/12/2026 (الناشر: "علّق النشر"): السحب من النشر في Sanity يصل إلى الموقع في التشغيل التالي، لا بعد يوم.
{
  const { unpublishedIds } = await import('../scripts/mirror-rules.mjs');
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  t('UNPUB_ المقال المسحوب من النشر يُحذف من النسخة', () => assert.deepEqual(unpublishedIds(ids, new Set(ids.filter((x) => x !== 'c'))), ['c']));
  t('UNPUB_ لا حذف إن بدت قراءة Sanity ناقصة', () => assert.deepEqual(unpublishedIds(ids, new Set(['a', 'b'])), []));
  const m = readFileSync(new URL('../src/lib/mirror.js', import.meta.url), 'utf8');
  t('UNPUB_ المطابقة في كلّ تشغيل ولا تمسّ ما عُدّل في الغرفة', () => assert.ok(m.includes('unpublishedIds(recent, live)') && /RECENT_CHECK[\s\S]*nrEdited'\) IS NOT 1/.test(m) && !/if \(reconcile[^)]*\)\s*\{\s*const recent/.test(m)));
}
// 23/12/2026 (الناشر: "غرفة تحرير بقدر عالٍ من الاحترافية"): حسابات وصلاحيات غرفة التحرير.
{
  const A = await import('../src/lib/nr/auth.js');
  const h = await A.hashPassword('Axiom2026news');
  t('NR_ كلمة المرور تُحفظ مجزّأة وتُتحقّق', async () => { assert.ok(h.hash.length === 64 && !h.hash.includes('Axiom')); assert.ok(await A.verifyPassword({ pass_hash: h.hash, pass_salt: h.salt }, 'Axiom2026news')); assert.ok(!(await A.verifyPassword({ pass_hash: h.hash, pass_salt: h.salt }, 'wrong-pass-1'))); });
  t('NR_ شرط كلمة المرور: 10 أحرف وأرقام وحروف', () => assert.ok(A.passwordOk('abcdefgh12') && !A.passwordOk('short1') && !A.passwordOk('abcdefghijk') && !A.passwordOk('1234567890')));
  t('NR_ الصلاحيات: الكاتب لا ينشر، ورئيس التحرير يدير الفريق، والموقوف لا شيء', () => assert.ok(!A.can({ role: 'writer', active: 1 }, 'publish') && A.can({ role: 'chief', active: 1 }, 'team') && !A.can({ role: 'owner', active: 0 }, 'publish') && !A.can({ role: 'chief', active: 1 }, 'team_owner')));
  t('NR_ الكوكي خاصّة بالغرفة وآمنة', () => { const c = A.sessionCookie('a'.repeat(64)); assert.ok(/HttpOnly/.test(c) && /Secure/.test(c) && /Path=\/newsroom/.test(c)); });
  const mw = readFileSync(new URL('../src/middleware.js', import.meta.url), 'utf8');
  t('NR_ صفحات الغرفة لا تُحفظ في الحافّة', () => assert.ok(mw.includes("startsWith('/newsroom')") && mw.includes('private, no-store')));
}
// 23/12/2026: المرحلة 2: إسقاطات القراءة من D1 تطابق إسقاطات Sanity.
{
  const S = await import('../src/lib/store-d1.js');
  t('D1READ_ رابط الصورة يُشتقّ من معرّفها', () => assert.equal(S.assetUrl('image-abc123-800x600-jpg'), 'https://cdn.sanity.io/images/9rw3viyf/production/abc123-800x600.jpg'));
  t('D1READ_ رابط الملفّ يُشتقّ من معرّفه', () => assert.equal(S.assetUrl('file-abc123-pdf'), 'https://cdn.sanity.io/files/9rw3viyf/production/abc123.pdf'));
  t('D1READ_ pt::text وعدد الكلمات', () => assert.equal(S.ptText([{ _type: 'block', children: [{ text: 'أ ب' }] }, { _type: 'block', children: [{ text: 'ج' }] }]), 'أ ب\n\nج'));
  const W = new Map([['w1', { _id: 'w1', name: 'كاتب', slug: { current: 'k' } }]]);
  const li = S.listItem({ _id: 'x', kind: 'news', title: 'ع', slug: { current: 's' }, _createdAt: 'c', feedImage: 'http://f', source: 'م', history: [{ status: 'image-guard', by: 'هيئة التحرير' }], authors: [{ _ref: 'w1' }] }, W);
  t('D1READ_ بند القائمة: الصورة من المصدر وfeedImg وتاريخ الإنشاء والكاتب', () => assert.ok(li.image.url === 'http://f' && li.feedImg?.url === 'http://f' && li.publishedAt === 'c' && li.authors[0].slug === 'k' && li.bodyWords === null));
  t('D1READ_ تعديل بشري يلغي feedImg', () => assert.equal(S.listItem({ _id: 'x', kind: 'news', feedImage: 'f', history: [{ status: 'image-guard' }, { by: 'سارة' }] }, W).feedImg, null));
}
// 23/12/2026: غرفة التحرير تكتب: المحرّر وتحويل النصّ والصلاحيات والصور.
{
  const PT = await import('../src/lib/nr/pt.js');
  const W = await import('../src/lib/nr/write.js');
  const I = await import('../src/lib/nr/imgsize.js');
  const html = PT.ptToHtml([{ _type: 'block', style: 'normal', markDefs: [{ _key: 'l', _type: 'link', href: 'https://x.y' }], children: [{ text: 'نصّ ', marks: [] }, { text: 'عريض', marks: ['strong'] }, { text: 'رابط', marks: ['l'] }] }, { _type: 'block', style: 'h2', children: [{ text: 'عنوان' }] }, { _type: 'block', listItem: 'bullet', children: [{ text: 'بند' }] }, { _type: 'image', asset: { _ref: 'r2img-ab-800x600-jpg' } }, { _type: 'chart', foo: 1 }]);
  t('NRW_ النصّ إلى HTML: عريض ورابط وعنوان وقائمة وصورة وكتلة خاصّة محفوظة', () => assert.ok(html.includes('<strong>عريض</strong>') && html.includes('href="https://x.y"') && html.includes('<h2>عنوان</h2>') && html.includes('<ul>') && html.includes('data-ref="r2img-ab-800x600-jpg"') && html.includes('data-raw=')));
  t('NRW_ الكاتب لا ينشر، ويرسل للمراجعة', () => { const a = W.allowedActions({ role: 'writer', active: 1, id: 'u' }, null); assert.ok(a.includes('submit') && !a.includes('publish')); });
  t('NRW_ الكاتب لا يعدّل مادّة غيره', () => assert.deepEqual(W.allowedActions({ role: 'writer', active: 1, id: 'u' }, { _id: 'x', createdBy: 'v', workflow: 'draft' }), []));
  t('NRW_ رئيس التحرير يسحب المنشور', () => assert.ok(W.allowedActions({ role: 'chief', active: 1, id: 'u' }, { _id: 'x', workflow: 'published' }).includes('unpublish')));
  t('NRW_ رابط عربي نظيف بلا تشكيل ومع لاحقة المعرّف', () => assert.equal(W.slugify('من يُحاسَب ومن يُستثنى؟', 'abc-12345678'), 'من-يحاسب-ومن-يستثنى-345678'));
  const png = new Uint8Array(24); png.set([0x89, 0x50, 0x4e, 0x47], 0); png.set([0, 0, 3, 32], 16); png.set([0, 0, 2, 88], 20);
  t('NRW_ أبعاد PNG من رأس الملفّ', () => assert.deepEqual(I.imageSize(png), { w: 800, h: 600, ext: 'png', mime: 'image/png' }));
  const mr = readFileSync(new URL('../src/lib/mirror.js', import.meta.url), 'utf8');
  t('NRW_ المزامنة لا تكتب فوق ما عُدّل في الغرفة', () => assert.ok(mr.includes("json_extract(docs.data,'$.nrEdited') IS NOT 1")));
}
// 23/12/2026 (الناشر: "الألوان، فقرة صغيرة، فقرة افتتاحية كما في Sanity، خطوط الموقع، معاينة، صورة الكاتب"):
{
  const PT = await import('../src/lib/nr/pt.js');
  const h = PT.ptToHtml([{ _type: 'block', style: 'lead', children: [{ text: 'افتتاح' }] }, { _type: 'block', style: 'small', children: [{ text: 'صغير' }] },
    { _type: 'block', style: 'normal', markDefs: [{ _key: 'f', _type: 'footnote', text: 'مرجع' }], children: [{ text: 'أحمر', marks: ['c-red'] }, { text: 'ظلّ', marks: ['mark'] }, { text: 'هامش', marks: ['f'] }, { text: 'ت', marks: ['underline'] }] }]);
  t('NRS_ الفقرة الافتتاحية والصغيرة والألوان والتظليل والهامش والتسطير في المحرّر', () => assert.ok(h.includes('<p class="lead">') && h.includes('<p class="small">') && h.includes('pt-c-red') && h.includes('pt-mark') && h.includes('data-note="مرجع"') && h.includes('<u>ت</u>')));
  const ed = readFileSync(new URL('../src/pages/newsroom/edit/[id].astro', import.meta.url), 'utf8');
  t('NRS_ المحرّر بخطّ القراءة نفسه في الموقع، وفيه المعاينة واختيار الكاتب', () => assert.ok(ed.includes('font-family: var(--f-read)') && ed.includes('/newsroom/preview/') && ed.includes('add-author')));
}
// 23/12/2026 (الناشر: "استمع عبر AXIOM+ متوقّف؟"): مسار صور الغرفة /media/[file] ابتلع صفحات الحلقات /media/[slug] فأعادت 404.
// لا مسار ديناميكي ثانٍ داخل مجلّد واحد، وصور الغرفة على /img/.
{
  const { readdirSync } = await import('node:fs');
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d + '/' + e.name) : [d]);
  const dirs = [...new Set(walk(new URL('../src/pages', import.meta.url).pathname))];
  const clash = dirs.filter((d) => readdirSync(d).filter((f) => /^\[[^\]]+\]\.(astro|js|ts)$/.test(f)).length > 1);
  t('ROUTE_ لا مساران ديناميكيان في مجلّد واحد', () => assert.deepEqual(clash, []));
  const S = await import('../src/lib/store-d1.js');
  t('ROUTE_ صور الغرفة على /img/ لا /media/', () => assert.ok(S.assetUrl('r2img-ab12-800x600-jpg').includes('/img/ab12-800x600.jpg')));
}
// 24/12/2026 (الصفحة الرئيسية أعادت 404): وسوم محفوظة كائناً {people, places, topics} أسقطت الصفحة الرئيسية والوسوم وخريطة الموقع.
{
  const { tagList } = await import('../src/lib/sanity.js');
  const { flatTags } = await import('../scripts/gate-rules.mjs');
  t('TAGS_ الوسوم كائناً تُسطَّح إلى قائمة في العرض', () => assert.deepEqual(tagList({ people: ['ترامب'], places: ['إيران'], topics: [] }), ['ترامب', 'إيران']));
  t('TAGS_ الوسوم نصّاً أو فارغة لا تُسقط الموقع', () => assert.ok(tagList('لبنان، سوريا').length === 2 && tagList(null).length === 0 && tagList(['أ', '', 3]).length === 1));
  t('TAGS_ البوّابة تسطّح الوسوم قبل النشر', () => assert.deepEqual(flatTags({ places: ['أوروبا'], topics: ['التكنولوجيا'] }), ['أوروبا', 'التكنولوجيا']));
}
{
  const { tagsOf } = await import('../src/lib/store-d1.js');
  t('TAGS_ القراءة من القاعدة المستقلّة تسطّح الوسوم أيضاً', () => assert.deepEqual(tagsOf({ people: ['أ'], topics: ['ب'] }), ['أ', 'ب']));
}
// 24/12/2026 (الناشر: "ألا نستطيع توليد الوسوم حسب المقال تلقائياً"): وسوم تلقائية من القائمة المعتمدة.
{
  const { autoTags } = await import('../src/lib/autotag.js');
  const V = { people: ['جوزاف عون', 'دونالد ترامب'], places: ['لبنان', 'جنوب لبنان', 'السعودية', 'اليمن', 'إيران', 'الولايات المتحدة'], topics: ['حصر السلاح', 'الجيش اللبناني', 'الملف النووي الإيراني', 'الطقس'] };
  t('AUTOTAG_ الصيغ والألقاب تُردّ إلى الوسم المعتمد', () => assert.deepEqual(autoTags({ title: 'الرئيس عون يبحث مع قائد الجيش خطة حصر السلاح', text: 'في قصر بعبدا التقى جوزاف عون قائد الجيش اللبناني وبحثا حصر السلاح في الجنوب اللبناني' }, V).filter((x) => x !== 'لبنان').sort(), ['جوزاف عون', 'جنوب لبنان', 'حصر السلاح', 'الجيش اللبناني'].sort()));
  t('AUTOTAG_ النسبة والعاصمة تدلّان على البلد', () => assert.deepEqual(autoTags({ title: 'السعودية: اعتراض مسيّرات حوثية باتجاه الرياض', text: 'أطلقها الحوثيون من اليمن' }, V), ['السعودية', 'اليمن']));
  t('AUTOTAG_ ذكر عابر لموضوع في النصّ لا يكفي', () => assert.ok(!autoTags({ title: 'ترامب يهدّد إيران', text: 'وكان الطقس باردا' }, V).includes('الطقس')));
  t('AUTOTAG_ يقبل القائمة بصيغة الكائن ولا يتجاوز خمسة', () => assert.ok(autoTags({ title: 'لبنان السعودية اليمن إيران الولايات المتحدة ترامب عون', text: '' }, V).length <= 5));
  t('AUTOTAG_ البوّابة تولّد الوسوم قبل الحجز "بلا وسوم"', () => assert.ok(readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8').includes('autoTags(')));
  t('AUTOTAG_ غرفة التحرير تولّد الوسوم عند الحفظ بلا وسوم', () => assert.ok(readFileSync(new URL('../src/lib/nr/write.js', import.meta.url), 'utf8').includes('if (!doc.tags.length) doc.tags = await tagsFor(db, doc)')));
}
// 24/12/2026 (الناشر: "لماذا الموقع لا ينشر في قسم صحة؟"): الرياضة ملأت طابور الأقسام فلم تدخله الصحّة.
{
  const { buildQueues } = await import('../scripts/triage-rules.mjs');
  const now = Date.parse('2026-12-24T14:00:00Z');
  const mk = (i, section, title) => ({ _id: 'x' + i, title, source: 'مصدر' + i, section, _createdAt: '2026-12-24T13:50:00Z', hasText: true, hasImage: true });
  const inc = [
    ...Array.from({ length: 20 }, (_, i) => mk(i, 'sports', `الأهلي يفوز على فريق رقم ${i} في مباراة الدوري ${'أ'.repeat(i + 1)}`)),
    mk(100, 'health', 'منظمة الصحة العالمية تحذّر من موجة إنفلونزا جديدة'),
    mk(101, 'health', 'دراسة: النوم المتأخر يرفع خطر أمراض القلب'),
    mk(102, 'economy', 'أسعار النفط ترتفع مع تراجع المخزون الأميركي'),
  ];
  const q = buildQueues(inc, [], now).other;
  t('HEALTHQ_ الصحّة تدخل طابور الأقسام رغم كثرة الرياضة', () => assert.equal(q.filter((c) => c.section === 'health').length, 2));
  t('HEALTHQ_ الاقتصاد يبقى في الطابور', () => assert.ok(q.some((c) => c.section === 'economy')));
  t('HEALTHQ_ كلّ بطاقة تحمل قسمها', () => assert.ok(q.every((c) => 'section' in c)));
  t('HEALTHQ_ الطابور لا يتجاوز 15 بطاقة', () => assert.ok(q.length <= 15));
}
// 24/12/2026 (الناشر: "لماذا ينشر خبر تبون دون صورة؟"): صورة وكالة الأنباء الجزائرية لا تُرفع ولا تظهر بالربط،
// والبوّابة كانت تنشر رغم فشل رفع النسخة. الآن: بديل أو حجز "بلا صورة".
{
  const src = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
  t('NOCOPY_ فشل رفع نسخة صورة المصدر يقود إلى صورة بديلة أو الحجز', () => assert.ok(/if \(!fixed\) \{\s*fixed = await fix\(a\);\s*if \(!fixed\) reasons\.push\(NO_COPY_REASON\)/.test(src)));
  const { NO_COPY_REASON } = await import('../scripts/gate-rules.mjs');
  t('NOCOPY_ سبب الحجز يبدأ بـ"بلا صورة" فيعالجه مدير التحرير', () => assert.ok(NO_COPY_REASON.startsWith('بلا صورة')));
}
// 24/12/2026 (الناشر: "هناك أخطاء تتكرّر باستمرار"): المدقّق يرى ما يراه القارئ ويصلحه، ومدير التحرير يقرأ ما بقي.
{
  const { staleSections, canAutoFix } = await import('../scripts/audit-rules.mjs');
  const now = Date.parse('2026-12-24T14:00:00Z');
  const st = staleSections({ local: '2026-12-24T13:00:00Z', health: '2026-12-22T17:37:00Z', economy: '2026-12-24T12:00:00Z' }, now);
  t('AUDIT_ قسم الصحّة المتوقّف يومين يُكتشف', () => assert.ok(st.some((x) => x.section === 'health' && x.hours >= 44)));
  t('AUDIT_ القسم النشِط لا يُعدّ متوقّفاً', () => assert.ok(!st.some((x) => x.section === 'local' || x.section === 'economy')));
  t('AUDIT_ القسم الذي لم يُنشر فيه شيء أبداً يُعدّ متوقّفاً', () => assert.ok(st.some((x) => x.section === 'variety')));
  t('AUDIT_ الإصلاح الآلي لا يمسّ ما عدّله كاتب', () => assert.ok(canAutoFix(['المصادر الآلية: وكالة الأنباء الجزائرية', 'هيئة التحرير']) && !canAutoFix(['هيئة التحرير', 'kalima For Geopolitical studies and research'])));
  const src = readFileSync(new URL('../scripts/site-audit.mjs', import.meta.url), 'utf8');
  t('AUDIT_ الصورة الفاشلة التي يظهر مكانها شعار الموقع تُعدّ "بلا صورة"', () => assert.ok(src.includes('else if (/^\\/news\\//.test(href) && /data-fb="[^"]*\\/brand\\//.test(rest)) noImage.add(href)') && src.includes('if (d.ref) continue;') && src.includes('defined(publishedAt)')));
  t('AUDIT_ مدير التحرير يقرأ ما لم يُصلَح أوّل كلّ دورة', () => assert.ok(readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8').includes('STEP 0. WHAT THE SITE AUDIT FOUND')));
}
// 24/12/2026 (الناشر: "موجزان بجوار بعض عن الصحف الإسرائيلية"): غلاف كلّ موجز بحسب نوعه.
{
  const { fix, WORLD_COVER } = await import('../src/lib/sanity.js');
  const isr = 'https://cdn.sanity.io/images/9rw3viyf/production/646fbdd60fd09d5481a91bcac7ceb5492eeee733-2560x1537.jpg';
  const wld = 'https://cdn.sanity.io/images/9rw3viyf/production/5e94a857a5d67713afc73f5456480f717bd1d341-2560x1537.jpg';
  const w = fix({ kind: 'news', slug: 'world-press-2026-12-24', title: 'موجز الصحافة العالمية: الخميس', image: { url: isr } });
  const i = fix({ kind: 'news', slug: 'israeli-press-2026-12-24', title: 'موجز الصحافة الإسرائيلية: الخميس', image: { url: wld } });
  t('DCOVER_ الموجز العالمي لا يحمل غلاف الموجز الإسرائيلي', () => assert.equal(w.image.url, WORLD_COVER.url));
  t('DCOVER_ الموجز الإسرائيلي لا يحمل غلاف الموجز العالمي', () => assert.ok(/israeli-press-cover/.test(i.image.url)));
  t('DCOVER_ الغلاف الصحيح يبقى كما هو', () => assert.equal(fix({ kind: 'news', slug: 'world-press-x', title: 'موجز الصحافة العالمية', image: { url: wld } }).image.url, wld));
}
// 24/12/2026 (الناشر: "عندما أزلت الوضع الداكن شريط محاور يبقى أبيض فلا يُرى").
t('AXESBAR_ روابط شريط المحاور بلون النصّ في الوضعين', () => {
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  assert.ok(/\.nav\.axes a \{[^}]*color: var\(--ink\)/.test(css) && /\.axes-bar \{ background: var\(--card\)/.test(css));
});
// 24/12/2026 (الناشر: "زرّ تصحيح لغوي في غرفة التحرير").
{
  const { suggest, apply } = await import('../src/lib/nr/proof.js');
  const txt = 'اعلن الرئيس اليوم , ان الوفد سيصل الى بيروت  غدًا — وقال ان الحكومة الحكومة ستجتمع ؟ وذلك ايضا فى إطار حقًّا.';
  const out = apply(txt, suggest(txt, { press: true }));
  t('PROOF_ همزات الكلمات الثابتة والترقيم العربي والتكرار والخطّ الطويل', () => assert.equal(out, 'أعلن الرئيس اليوم، ان الوفد سيصل إلى بيروت غداً، وقال ان الحكومة ستجتمع؟ وذلك أيضاً في إطار حقّاً.'));
  t('PROOF_ لا يقترح "إن/أن" لأنّها تتبع الموقع', () => assert.ok(out.includes(' ان الوفد')));
  t('PROOF_ التنوين قبل الألف للتحليل والدراسات', () => assert.equal(apply('جزءاً كبيراً', suggest('جزءاً كبيراً', { press: false })), 'جزءًا كبيرًا'));
  t('PROOF_ "علي" اسم علم لا يُصحَّح', () => assert.equal(suggest('قال علي حسن', { press: true }).length, 0));
  t('PROOF_ لا شيء يُطبَّق قبل موافقة المحرّر', () => assert.ok(readFileSync(new URL('../src/pages/newsroom/edit/[id].astro', import.meta.url), 'utf8').includes("#proof-list input:checked")));
}
// 24/12/2026 (الناشر: "الموقع على بعض الهواتف لا يفتح صوراً"): أصل WebP لا يظهر على الهواتف التي لا تقبل WebP.
{
  const { sanityImg } = await import('../src/lib/imgurl.js');
  const W = 'https://cdn.sanity.io/images/9rw3viyf/production/abc-1200x800.webp';
  const J = 'https://cdn.sanity.io/images/9rw3viyf/production/abc-1200x800.jpg';
  t('IMGFMT_ صورة أصلها WebP تُطلب JPG دائماً', () => assert.equal(sanityImg(W, 800, '&fit=crop'), `${W}?w=800&fm=jpg&fit=crop`));
  t('IMGFMT_ صورة JPG تبقى بأفضل صيغة يقبلها المتصفّح', () => assert.equal(sanityImg(J, 800), `${J}?w=800&auto=format`));
  t('IMGFMT_ صورة من خارج Sanity لا تُمسّ', () => assert.equal(sanityImg('https://x.com/a.webp', 800), 'https://x.com/a.webp'));
  t('IMGFMT_ لا رابط Sanity بـauto=format خارج الدالّة الموحّدة في صفحات الموقع', () => {
    const files = ['src/components/Img.astro', 'src/components/NewsRow.astro', 'src/pages/index.astro', 'src/lib/portableText.js'];
    assert.ok(files.every((f) => !readFileSync(new URL('../' + f, import.meta.url), 'utf8').includes('&auto=format')));
  });
}
// 24/12/2026 (الناشر: "نشره مع جداول ومؤشرات، والمصادر تُذكر كتابةً"): جدول بيانات وبطاقات مؤشّرات حقيقية في النصّ.
{
  const { renderBody } = await import('../src/lib/portableText.js');
  const r = renderBody([
    { _type: 'stats', _key: 's', title: 'مؤشّرات', items: [{ value: '7.2%', label: 'انكماش' }], source: 'البنك الدولي' },
    { _type: 'dataTable', _key: 't', title: 'جدول', columns: ['الجهة', 'التقدير'], rows: [{ cells: ['البنك الدولي', '7.2%'] }], source: 'البنك الدولي' },
  ]).html;
  t('TABLES_ بطاقات المؤشّرات تُعرض مع مصدرها كتابةً', () => assert.ok(r.includes('class="stat"') && r.includes('المصدر: البنك الدولي') && !r.includes('<a ')));
  t('TABLES_ الجدول جدول HTML حقيقي برؤوس أعمدة ورأس صفّ', () => assert.ok(r.includes('<th scope="col">الجهة</th>') && r.includes('<th scope="row">البنك الدولي</th>') && r.includes('<td>7.2%</td>')));
}

// 25/12/2026 (الناشر: "ما هذا الخبر القديم على الموقع؟"): المحجوز القديم أو المكرّر لا يُنشر.
{
  const { heldVerdict } = await import('../scripts/gate-rules.mjs');
  const now = Date.parse('2026-12-25T09:00:00Z');
  t('HELDOLD_ محجوز منذ أكثر من 6 ساعات يُسحب', () => assert.ok(/^قديم/.test(heldVerdict({ _id: 'x', title: 'خبر', heldAt: '2026-12-24T21:23:11Z' }, [], now))));
  t('HELDOLD_ محجوز حديث بلا مكرّر يبقى لمدير التحرير', () => assert.equal(heldVerdict({ _id: 'x', title: 'خبر جديد تماماً', heldAt: '2026-12-25T08:30:00Z' }, [{ _id: 'y', title: 'شيء آخر مختلف' }], now), null));
  t('HELDOLD_ محجوز نُشر حدثه بعد حجزه يُسحب مكرّراً', () => assert.ok(/^مكرّر/.test(heldVerdict({ _id: 'x', title: 'انفجار مرفأ بيروت: القرار الاتهامي يطال 65 مدعى عليه', heldAt: '2026-12-25T08:30:00Z' }, [{ _id: 'y', title: 'البيطار يصدر القرار الاتهامي في ملف انفجار مرفأ بيروت' }], now))));
  const g = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8');
  t('HELDOLD_ البوّابة تطبّق الحكم على المحجوزات في كلّ دورة', () => assert.ok(g.includes('heldVerdict(h, d.recent') && g.includes('workflow=="held"')));
  const m = readFileSync(new URL('../editors/managing.md', import.meta.url), 'utf8');
  t('HELDOLD_ مدير التحرير لا ينشر محجوزاً قديماً', () => assert.ok(m.includes('more than 6 hours old') && m.includes('is NEVER published')));
}

// 25/12/2026 (الناشر: "راقب لماذا الهبوط وما الخلل"): منشورات فيسبوك خرجت بلا رابط منذ 22/12 (تعليق الرابط مرفوض
// بالصلاحيات، وتعديل النصّ مرفوض بحدّ الطلبات). الرابط في نصّ منشور الصورة نفسه، بلا تعليق ولا تعديل لاحق.
{
  const mt = readFileSync(new URL('../scripts/meta.mjs', import.meta.url), 'utf8');
  const cap = mt.match(/export const fbCaption = [^\n]+/)[0];
  t('FBLINK_ رابط الخبر داخل نصّ منشور الصورة', () => assert.ok(cap.includes('${url}') && mt.includes("caption: fbCaption(text, fbUrl(url, 'photo'), fbTags)")));
  t('FBLINK_ لا تعليق للرابط ولا تعديل لاحق للمنشور على فيسبوك', () => assert.ok(!mt.includes('/comments`') && !mt.includes('api(postId')));
}

// 25/12/2026 (الناشر: "نفذ"): مرحلة القياس على فيسبوك: علامة تتبّع على الروابط، وعدّ النقرات في الموقع، وبطاقة للأصلي.
{
  const { fbClick } = await import('../src/lib/fbclicks.js');
  t('FBTRACK_ نقرة من منشور فيسبوك تُعدّ بنوعها ومسارها', () => { const c = fbClick('https://axiomplusmedia.com/news/x-1/?utm_source=fb&utm_medium=social&utm_content=card', 'Mozilla/5.0 iPhone'); assert.ok(c && c.kind === 'card' && c.path === '/news/x-1/'); });
  t('FBTRACK_ زاحف فيسبوك لا يُعدّ', () => assert.equal(fbClick('https://axiomplusmedia.com/news/x/?utm_source=fb&utm_content=photo', 'facebookexternalhit/1.1'), null));
  t('FBTRACK_ زيارة بلا علامة فيسبوك لا تُعدّ', () => assert.equal(fbClick('https://axiomplusmedia.com/news/x/', 'Mozilla'), null));
  const mt = readFileSync(new URL('../scripts/meta.mjs', import.meta.url), 'utf8');
  t('FBTRACK_ كلّ روابط فيسبوك تحمل نوع المنشور', () => assert.ok(mt.includes("fbUrl(url, 'photo')") && mt.includes("fbUrl(url, 'card')") && mt.includes("fbUrl(url, 'link')") && !/link: url[ ,}]/.test(mt)));
  t('FBTRACK_ البطاقة للأصلي والمميّز فقط، والخبر العادي بصورته', () => assert.ok(mt.includes("a.featured || (a.kind && a.kind !== 'news')")));
  const mw = readFileSync(new URL('../src/middleware.js', import.meta.url), 'utf8');
  t('FBTRACK_ العدّ في الموقع لا يوقف الصفحة إن فشل', () => assert.ok(mw.includes('fbClick(') && mw.includes('.catch(() => {})')));
}

// 25/12/2026 (الناشر: "البطاقات يجب أن يكون عليها أيقونات السوشيال ميديا مع تابعوا"):
{
  const C = await import('../scripts/ig-card.mjs');
  const h = C.cardHtml({ img: 'x.jpg', label: 'تحقيق', title: 'عنوان', lead: 'فقرة' });
  t('CARDFOLLOW_ البطاقة تحمل "تابعونا" وأيقونات المنصّات الستّ واسم الموقع', () => assert.ok(h.includes('تابعونا') && ['facebook', 'instagram', 'x', 'youtube', 'telegram', 'whatsapp'].every((n) => h.includes('si-' + n)) && h.includes('axiomplusmedia.com')));
  t('CARDFOLLOW_ الأيقونات مضمّنة لا تحتاج شبكة وقت الرسم', () => assert.ok(!/<link[^>]+font-?awesome/i.test(h) && h.includes('<svg')));
}

// 26/12/2026 (الناشر: "نشرت فيديو لكنه ليس شورت بل تحليل فعُرض مع الشورت"):
{
  const { ytKind } = await import('../scripts/youtube-rules.mjs');
  t('YTKIND_ يوتيوب يفتح رابط الشورت مباشرة فهو شورت', () => assert.equal(ytKind(200), 'short'));
  t('YTKIND_ يوتيوب يحوّل الفيديو العادي إلى watch فهو فيديو', () => assert.equal(ytKind(303, 'https://www.youtube.com/watch?v=abc'), 'video'));
  t('YTKIND_ صفحة موافقة أو خطأ لا تُصنَّف', () => { assert.equal(ytKind(302, 'https://consent.youtube.com/m?continue=x'), null); assert.equal(ytKind(429), null); });
  const { MEDIA_TYPES, MAIN_NAV } = await import('../src/lib/config.js');
  t('YTKIND_ الشورت والفيديو قسمان منفصلان على الموقع', () => assert.ok(MEDIA_TYPES.short === 'شورت' && MEDIA_TYPES.video === 'فيديو' && MAIN_NAV.some((n) => n.href === '/media/?type=short') && MAIN_NAV.some((n) => n.href === '/media/?type=video')));
  const ys = readFileSync(new URL('../scripts/youtube-sync.mjs', import.meta.url), 'utf8');
  t('YTKIND_ الفيديو الجديد يُصنَّف قبل إنشائه', () => assert.ok(ys.includes('mediaType: kind, ytFormat: fmt')));
}

// 26/12/2026 (الناشر: "أين هو على واجهة الموقع؟"): أحدث فيديو طويل يظهر في الرئيسية.
t('HOMEVIDEO_ أحدث فيديو طويل يتصدّر قسم الشورت في الرئيسية', () => { const i = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8'); assert.ok(i.includes("data.episodes.find((e) => e.mediaType === 'video')") && i.includes('فيديو AXIOM+') && i.includes("type: 'video'") && i.includes('/media/?type=${f.type}')); });

// 26/12/2026 (الناشر: "فليُكتب تحليل | ..."): عنوان الفيديو على الموقع عنوانه في يوتيوب، لا عنوان المقالة.
{
  const { ytSiteTitle } = await import('../scripts/youtube-rules.mjs');
  t('YTTITLE_ عنوان الفيديو: تحليل | عنوان القناة بلا وسوم', () => assert.equal(ytSiteTitle('قرار مرفأ بيروت: من يُحاسَب ومن يُستثنى؟ #لبنان'), 'تحليل | قرار مرفأ بيروت: من يُحاسَب ومن يُستثنى؟'));
  const ys = readFileSync(new URL('../scripts/youtube-sync.mjs', import.meta.url), 'utf8');
  t('YTTITLE_ "تحليل |" للفيديو الطويل وحده، والشورت بعنوان المقالة', () => assert.ok(ys.includes("kind === 'video' ? ytSiteTitle(v.title)") && ys.includes('siteSlug(v.description))?.title') && ys.includes('titleFor(v, mt)')));
}

// 28/12/2026 (الناشر: موجز تحليلي يومي «قراءة اليوم»، يراجعه قبل النشر):
{
  const b = readFileSync(new URL('../editors/daily-brief.md', import.meta.url), 'utf8');
  t('BRIEF_ الميثاق داخلي يُمارَس ولا يُعلَن', () => assert.ok(b.includes('INTERNAL: practise it, never announce it') && b.includes('The sharpness is in the idea, not in the words') && b.includes('A general principle, not a local one')));
  t('BRIEF_ الموجز يبقى مسوّدة للناشر ولا يُرسَل إلى البوّابة', () => assert.ok(b.includes('workflow:"draft"') && b.includes('NEVER set workflow "review" or "published"')));
  const sj = readFileSync(new URL('../src/lib/sanity.js', import.meta.url), 'utf8');
  t('BRIEF_ قراءة Sanity الاحتياطية لا تعرض التحليل غير المنشور', () => assert.ok(sj.includes('(workflow == "published" || !defined(workflow)) && kind != "news"')));
}

// 29/12/2026 (الناشر: "موضوع هافانا غير موجود"): مسوّدة «قراءة اليوم» تظهر في رأس لوحة غرفة التحرير.
t('BRIEF_ لوحة الغرفة تعرض مسوّدة «قراءة اليوم» في رأسها', () => { const i = readFileSync(new URL('../src/pages/newsroom/index.astro', import.meta.url), 'utf8'); assert.ok(i.includes("list(db, { state: 'draft', desk: 'daily-brief'") && i.includes('بانتظار مراجعتك ونشرك')); });

// 29/12/2026 (الناشر: "لماذا لا أستطيع النشر من غرفة التحرير؟"): لا confirm() على النشر والسحب.
t('NRPUB_ النشر من الغرفة لا يعتمد على نافذة confirm المحجوبة في بعض المتصفّحات', () => { const e = readFileSync(new URL('../src/pages/newsroom/edit/[id].astro', import.meta.url), 'utf8'); assert.ok(!/confirm\(/.test(e) && e.includes('اضغط مرّة ثانية لتأكيد النشر')); });

// 29/12/2026 (خبر "كورونا في مصر" عالق في المراجعة): خبر بلا kind لا يبقى خارج البوّابة.
t('NOKIND_ البوّابة تضبط kind للأخبار المرسلة بلا نوع، وتعليمات المكاتب تطلبه', () => { const g = readFileSync(new URL('../scripts/gate.mjs', import.meta.url), 'utf8'); const e = readFileSync(new URL('../scripts/editor-sync.mjs', import.meta.url), 'utf8'); assert.ok(g.includes('!defined(kind) && workflow in ["review","held"]') && g.indexOf('noKind') < g.indexOf('"review": *[') && e.includes('kind (for news: "news")')); });

// 30/12/2026 (الناشر: "الوثائقيات قسم خاص").
const yDoc = await import('../scripts/youtube-rules.mjs');
t('DOCS_ الوثائقيات قسم مستقلّ بعنوانها بلا "تحليل |"', () => {
  const y = yDoc;
  const T = 'وثائقيات Axiom+ | تسعون ميلاً ... من يقرر مصير #كوبا';
  assert.equal(y.ytSiteKind('video', T), 'documentary');
  assert.equal(y.ytSiteKind('short', T), 'short');
  assert.equal(y.ytSiteKind('video', 'جوزاف عون: تحليل'), 'video');
  assert.equal(y.ytDocTitle(T), 'تسعون ميلاً ... من يقرر مصير كوبا');
  const c = readFileSync(new URL('../src/lib/config.js', import.meta.url), 'utf8');
  assert.ok(c.includes("documentary: 'وثائقيات'") && c.includes("/media/?type=documentary"));
  const st = readFileSync(new URL('../studio/schemaTypes/media.js', import.meta.url), 'utf8');
  assert.ok(st.includes("value: 'documentary'"));
});

t('DOCS_ الواجهة تعرض آخر وثائقي فوق آخر فيديو', () => { const h = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8'); assert.ok(h.includes("mediaType === 'documentary'") && h.indexOf('latestDoc && {') < h.indexOf('latestVideo && {') && h.includes('جميع الوثائقيات')); });

// 01/01/2027: فحص رمز Cloudflare لا يطبع الرمز.
t('CFCHECK_ فحص الرمز يستعمل CF_D1_TOKEN ولا يطبعه', () => { const w = readFileSync(new URL('../.github/workflows/cf-check.yml', import.meta.url), 'utf8'); assert.ok(w.includes('secrets.CF_D1_TOKEN') && !/echo[^\n]*\$T\b/.test(w)); });

// 01/01/2027: خلاصات RSS بحسب القسم للروافد.
t('RSSSEC_ خلاصة RSS تُرشَّح بالقسم والاستثناء والنوع', () => {
  const src = readFileSync(new URL('../src/pages/rss.xml.js', import.meta.url), 'utf8');
  const fn = new Function('return ' + src.match(/export const rssFilter = ([\s\S]*?\n\};)/)[1].replace(/;$/, ''))();
  const A = [{ section: 'local' }, { section: 'regional' }, { section: 'world-press', kind: 'analysis' }, { section: 'economy' }];
  const P = (q) => new URLSearchParams(q);
  assert.equal(fn(A, P('')).length, 4);
  assert.deepEqual(fn(A, P('exclude=local')).map((a) => a.section), ['regional', 'world-press', 'economy']);
  assert.deepEqual(fn(A, P('section=regional,world-press')).map((a) => a.section), ['regional', 'world-press']);
  assert.equal(fn(A, P('kind=news&exclude=local')).length, 2);
});

// 02/01/2027: الأنماط الخارجية لا تحجب ظهور الصفحة، و«قراءة اليوم» تتصدّر "اقرأ في AXIOM+" في الأخبار السياسية.
t('SPEED_ ملفّات الأنماط الخارجية غير حاجبة', () => { const b = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8'); const heads = b.match(/<link rel="stylesheet"[^>]*>/g) || []; const outside = b.replace(/<noscript>[\s\S]*?<\/noscript>/g, '').match(/<link rel="stylesheet"[^>]*>/g) || []; assert.ok(heads.length >= 3 && outside.every((l) => l.includes('media="print"'))); });
t('BRIEFLINK_ «قراءة اليوم» أوّلاً في أخبار لبنان والعربي والدولي', () => { const r = readFileSync(new URL('../src/components/ReadInAxiom.astro', import.meta.url), 'utf8'); assert.ok(r.includes("['local', 'regional'].includes(article.section)") && r.includes('/^daily-brief-/') && r.includes('[brief, ...')); });

// 02/01/2027: القائمة الجديدة (صفّ واحد + ☰) تُعاين بـ ?nav=new، وتحوي كلّ الأقسام والمحاور.
t('MENU_ القائمة الجانبية تضمّ الأقسام والمحتوى التحليلي والوسائط والمحاور', () => {
  const d = readFileSync(new URL('../src/components/MenuDrawer.astro', import.meta.url), 'utf8');
  const h = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
  assert.ok(['الأقسام', 'المحتوى التحليلي', 'الوسائط', 'محاور المتابعة'].every((g) => d.includes(`'${g}'`)) && d.includes('AXES') && d.includes('SUB_NAV'));
  assert.ok(h.includes("searchParams.get('nav') !== 'old'") && h.includes('id="menu-open"'));
});

// 02/01/2027: البوّابة الموازية على D1 (تسجيل فقط) تعيد بناء قرار البوّابة من نسخة الخبر في D1 وتقارنه بالقرار الفعلي.
const G1 = await import('../scripts/gate-d1-rules.mjs');
t('GATED1_ الظلّ يعيد بناء مدخلات البوّابة من D1 ويطابق قرارها', () => {
  const lead = 'أعلنت وزارة الخارجية اليوم عن خطّة جديدة لتنظيم العلاقات الإقليمية بعد أسابيع من المشاورات المكثّفة مع الشركاء.';
  const doc = { _id: 'a1', kind: 'news', title: 'خطّة جديدة للخارجية', excerpt: 'موجز', section: 'regional', slug: { current: 'x' }, tags: ['دبلوماسية'],
    mainImage: { asset: { _ref: 'image-abc-1200x800-jpg' }, credit: 'صورة: رويترز' }, body: [{ _type: 'block', children: [{ text: lead }] }],
    history: [{ status: 'review', at: '2027-01-02T08:00:00Z' }, { status: 'gate-approved', at: '2027-01-02T08:05:00Z', by: 'هيئة التحرير' }] };
  const a = G1.shadowInput(doc, { w: 1200, data: JSON.stringify({ originalFilename: 'photo.jpg' }) });
  assert.equal(a.lead, lead); assert.equal(a.tagsN, 1); assert.equal(a.w, 1200); assert.equal(a.file, 'photo.jpg');
  const s = G1.shadowVerdict(a);
  assert.equal(s.verdict, 'approved');
  assert.ok(G1.compareDecision(G1.lastGateEntry(doc), s).match);
  const s2 = G1.shadowVerdict({ ...a, excerpt: '', featured: true });
  assert.equal(s2.verdict, 'held'); assert.ok(s2.reasons.includes('بلا موجز') && s2.reasons.some((r) => r.startsWith('واجهة')));
  assert.equal(G1.compareDecision(G1.lastGateEntry(doc), s2).match, false);
  // عاجل/واجهة وحدهما، أو تعديل بعد القرار: فجوة معروفة لا اختلاف.
  assert.ok(G1.compareDecision(G1.lastGateEntry(doc), G1.shadowVerdict({ ...a, featured: true })).knownGap);
  const edited = { ...doc, history: [...doc.history, { status: 'edit', at: '2027-01-02T09:00:00Z', by: 'مدير التحرير' }] };
  assert.ok(G1.compareDecision(G1.lastGateEntry(edited), s2, edited).knownGap);
  assert.equal(G1.afterFix({ ...a, feedImage: 'https://x/y.jpg' }, { status: 'gate-approved', note: 'نسخة من صورة المصدر' }).feedImage, null);
  const src = readFileSync(new URL('../scripts/gate-d1.mjs', import.meta.url), 'utf8');
  assert.ok(!src.includes('./lib.mjs') && !/mutate\(/.test(src), 'الظلّ لا يكتب في Sanity');
});

// 02/01/2027 (الناشر: "هذا الشكل يوحي أنّ الموقع فقط هذه الأقسام… اقترح العاجل للنسخة اللابتوب مكان الأقسام"):
// في القائمة الجديدة يحلّ العاجل (أو أبرز العناوين حين لا عاجل) مكان صفّ الأقسام على الحاسوب، وزرّ ☰ يحمل اسم "الأقسام".
const U = await import('../src/lib/urgent.js');
t('HEADFLIP_ العاجل مكان صفّ الأقسام في رأس الحاسوب', () => {
  const h = readFileSync(new URL('../src/components/Header.astro', import.meta.url), 'utf8');
  const b = readFileSync(new URL('../src/components/Breaking.astro', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  assert.ok(h.includes('newNav ? <HeadFlip />') && !h.includes('PRIMARY_NAV') && h.includes('class="menu-lbl">الأقسام<'));
  assert.ok(b.includes('urgentItems(data)') && b.includes("m-only"), 'شريط العاجل للهاتف وحده في القائمة الجديدة');
  assert.ok(css.includes('.strip.breaking.urgent.m-only { display: none; }') && /max-width: 700px\) \{\s*\.head-flip \{ display: none; \}/.test(css));
  const now = Date.parse('2027-01-02T12:00:00Z');
  const data = { settings: {}, watch: [], articles: [
    { kind: 'news', slug: 'a', title: 'عاجل أوّل', breaking: true, publishedAt: '2027-01-02T11:30:00Z' },
    { kind: 'news', slug: 'b', title: 'عاجل قديم', breaking: true, publishedAt: '2027-01-02T08:00:00Z' },
    { kind: 'news', slug: 'c', title: 'بارز', featured: true, publishedAt: '2027-01-02T11:00:00Z' },
    { kind: 'news', slug: 'd', title: 'بارز ثانٍ', featured: true, publishedAt: '2027-01-02T10:00:00Z' } ] };
  assert.deepEqual(U.urgentItems(data, now).map((x) => x.text), ['عاجل أوّل']);
  assert.deepEqual(U.headlineItems(data).map((x) => x.text), ['بارز', 'بارز ثانٍ']);
});
t('NAVDEFAULT_ القائمة الجديدة هي الأصل بلا معامل', () => {
  for (const f of ['Header', 'Breaking']) { const c = readFileSync(new URL(`../src/components/${f}.astro`, import.meta.url), 'utf8'); assert.ok(c.includes("searchParams.get('nav') !== 'old'") && !c.includes("=== 'new'")); }
});
