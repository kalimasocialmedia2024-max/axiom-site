// إعدادات الموقع الثابتة: الأقسام وأنواع المواد والروابط.
// أيّ تعديل هنا ينعكس على القوائم والصفحات معاً.

export const SITE = {
  name: 'AXIOM+',
  slogan: 'إعلام بمستوى الحقيقة',
  url: 'https://axiomplusmedia.com',
  description: 'أكسيوم بلس: مؤسّسة إعلامية رقمية للأخبار والتحليل والرأي. إعلام بمستوى الحقيقة.',
  // مساحات الإعلانات تبقى مخفيّة حتى يُتّفق مع معلنين.
  showAdSlots: false,
};

// الأقسام الإخبارية (تظهر في القائمة الأولى وفي صفحات /section/...)
export const SECTIONS = [
  { slug: 'local', path: 'lebanon', title: 'لبنان', description: 'لبنان ساحةً تحدّد مستقبل المشرق والإقليم: السياسة والأمن والدولة' },
  { slug: 'regional', title: 'عربي ودولي', description: 'العالم العربي والعالم: المشرق والخليج واليمن ومصر والمغرب العربي وإيران والقوى الكبرى' },
  { slug: 'economy', title: 'اقتصاد', description: 'الأسواق والمال والطاقة والاقتصاد السياسيّ' },
  { slug: 'health', title: 'صحّة', description: 'الصحّة العامّة والطبّ والعلوم' },
  { slug: 'sports', title: 'رياضة', description: 'الرياضة العربية والعالمية' },
  { slug: 'variety', title: 'منوّعات', description: 'الثقافة والفنّ والمجتمع' },
  { slug: 'asrar', title: 'أسرار AXIOM+', description: 'معلومات خاصّة وكواليس تنفرد بها AXIOM+ من مصادرها' },
  { slug: 'world-press', title: 'الصحافة العالمية', description: 'مقالات وتحليلات مختارة من الصحف والمواقع العالمية، ملخّصة ومترجمة إلى العربية' },
];

// أنواع المواد: لكلّ نوع قالبه ورابطه.
export const KINDS = {
  news: { label: 'أخبار', badge: 'خبر', path: 'news', description: 'آخر الأخبار من العالم العربي والعالم' },
  analysis: { label: 'الوحدة التحليلية', badge: 'الوحدة التحليلية', path: 'analysis', description: 'تحليلات معمّقة لما وراء الحدث' },
  opinion: { label: 'رأي', badge: 'رأي', path: 'opinion', description: 'مقالات الرأي لكتّاب AXIOM+' },
  investigation: { label: 'تحقيقات', badge: 'تحقيق', path: 'investigations', description: 'تحقيقات استقصائية موثّقة' },
  special: { label: 'خاصّ', badge: 'خاصّ', path: 'special', description: 'موادّ خاصّة بـAXIOM+' },
  study: { label: 'الدراسات', badge: 'دراسة', path: 'studies', description: 'دراسات وأوراق بحثية معمّقة' },
};

export const kindByPath = (p) => Object.entries(KINDS).find(([, v]) => v.path === p)?.[0];
export const articleUrl = (a) => `/${KINDS[a.kind]?.path || 'news'}/${a.slug}/`;
export const sectionUrl = (slug) => `/section/${SECTIONS.find((s) => s.slug === slug)?.path || slug}/`;
export const sectionByPath = (p) => SECTIONS.find((s) => (s.path || s.slug) === p);
export const sectionTitle = (slug) => SECTIONS.find((s) => s.slug === slug)?.title || '';

// 26/12/2026 (الناشر: "نشرت فيديو ليس شورت بل تحليل فعُرض مع الشورت"): الفيديو الطويل والشورت نوعان منفصلان.
export const MEDIA_TYPES = {
  short: 'شورت',
  video: 'فيديو',
  // 30/12/2026 (الناشر: "الوثائقيات قسم خاص").
  documentary: 'وثائقيات',
  podcast: 'بودكاست',
  audio: 'النشرة الصوتية',
  listen: 'استمع عبر AXIOM+',
};

export const MAIN_NAV = [
  { label: 'أخبار', href: '/news/' },
  { label: 'لبنان', href: '/section/lebanon/' },
  { label: 'عربي ودولي', href: '/section/regional/' },
  { label: 'الصحافة العالمية', href: '/section/world-press/' },
  { label: 'أسرار AXIOM+', href: '/section/asrar/' },
  { label: 'اقتصاد', href: '/section/economy/' },
  { label: 'صحّة', href: '/section/health/' },
  { label: 'رياضة', href: '/section/sports/' },
  { label: 'شورت', href: '/media/?type=short' },
  { label: 'فيديو', href: '/media/?type=video' },
  { label: 'وثائقيات', href: '/media/?type=documentary' },
  { label: 'النشرة الصوتية', href: '/media/?type=audio' },
  { label: 'استمع عبر AXIOM+', href: '/media/?type=listen' },
  { label: 'منوّعات', href: '/section/variety/' },
];

// محاور المتابعة الأساسية (قرار الناشر، 16/12/2026)، بترتيب الأولوية. كلّ محور صفحة تجمع وسومه.
// الرياضة والمنوّعات لا تدخل المحاور (الدوري السعودي ليس محور اليمن والسعودية).
export const AXES = [
  { slug: 'lebanon', title: 'لبنان', href: '/section/lebanon/' },
  { slug: 'yemen-saudi', title: 'اليمن والسعودية', description: 'الحرب في اليمن، والحوثيون، والبحر الأحمر وباب المندب، والعلاقة السعودية اليمنية.', tags: ['اليمن', 'الحوثيون', 'الحوثي', 'السعودية', 'البحر الأحمر', 'باب المندب', 'الرياض', 'صنعاء', 'عدن'] },
  { slug: 'gulf-iran', title: 'الخليج وإيران', description: 'إيران ودول الخليج: الملفّ النووي، ومضيق هرمز، والعقوبات، والوساطات.', tags: ['إيران', 'الخليج', 'مضيق هرمز', 'هرمز', 'طهران', 'الملف النووي الإيراني', 'قطر', 'الإمارات', 'الكويت', 'البحرين', 'عمان', 'سلطنة عمان'] },
  { slug: 'washington', title: 'واشنطن', description: 'القرار الأميركي في المنطقة والعالم: البيت الأبيض والكونغرس والمبعوثون.', tags: ['الولايات المتحدة', 'واشنطن', 'دونالد ترامب', 'ترامب', 'ماركو روبيو', 'السياسة الأميركية', 'الكونغرس الأميركي', 'البيت الأبيض'] },
  { slug: 'china', title: 'الصين', description: 'الصين في السياسة والاقتصاد والدبلوماسية، وحضورها في المنطقة.', tags: ['الصين', 'الاقتصاد الصيني', 'الدبلوماسية الصينية', 'العلاقات الصينية الأميركية', 'الحزام والطريق', 'بكين', 'شي جين بينغ'] },
];

// 02/01/2027 (الناشر: "زحمة بالصفحة الرئيسية... ثلاث شرطات يمين الشاشة"): صفّ واحد ظاهر بأهمّ الأقسام،
// والباقي في القائمة الجانبية (☰) مجموعاتٍ.
export const PRIMARY_NAV = [
  { label: 'أخبار', href: '/news/' },
  { label: 'لبنان', href: '/section/lebanon/' },
  { label: 'عربي ودولي', href: '/section/regional/' },
  { label: 'الوحدة التحليلية', href: '/analysis/' },
  { label: 'الصحافة العالمية', href: '/section/world-press/' },
  { label: 'تحقيقات', href: '/investigations/' },
  { label: 'فيديو', href: '/media/?type=video' },
];
export const MEDIA_NAV_LABELS = ['شورت', 'فيديو', 'وثائقيات', 'النشرة الصوتية', 'استمع عبر AXIOM+'];

export const SUB_NAV = [
  { label: 'الوحدة التحليلية', href: '/analysis/' },
  { label: 'الدراسات', href: '/studies/' },
  { label: 'الكتّاب', href: '/writers/' },
  { label: 'رأي', href: '/opinion/' },
  { label: 'تحقيقات', href: '/investigations/' },
  { label: 'خاصّ', href: '/special/' },
  { label: 'المواضيع', href: '/tag/' },
];

// روابط الحسابات: تُستبدل بالروابط الفعلية عند فتح الحسابات.
export const SOCIAL = [
  { label: 'X', icon: 'fa-x-twitter', href: 'https://x.com/AXIOMPLUS2020' },
  { label: 'يوتيوب', icon: 'fa-youtube', href: 'https://www.youtube.com/@axiomplusmedia' },
  { label: 'فيسبوك', icon: 'fa-facebook-f', href: 'https://www.facebook.com/share/1JELvEyJzv/' },
  { label: 'إنستغرام', icon: 'fa-instagram', href: 'https://www.instagram.com/plusaxiom/' },
  { label: 'تيليغرام', icon: 'fa-telegram', href: 'https://t.me/Axiomplus' },
  { label: 'واتساب', icon: 'fa-whatsapp', href: 'https://whatsapp.com/channel/0029VbENgKEBfxnyx2ZD4Z2j' },
  { label: 'لينكدإن', icon: 'fa-linkedin-in', href: 'https://www.linkedin.com/in/axiomplus-media-073a61450' },
];

export const FOOTER_LINKS = [
  { label: 'من نحن', href: '/page/about/' },
  { label: 'الميثاق التحريري', href: '/page/charter/' },
  { label: 'سياسة التصحيح', href: '/page/corrections/' },
  { label: 'أعلن معنا', href: '/page/advertise/' },
  { label: 'انضمّ إلينا', href: '/page/join/' },
  { label: 'اتّصل بنا', href: '/page/contact/' },
  { label: 'RSS', href: '/rss.xml' },
];
