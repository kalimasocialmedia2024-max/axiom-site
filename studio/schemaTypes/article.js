import { defineArrayMember, defineField, defineType } from 'sanity';
import { STATUS_LIST } from '../workflow/status.js';
import { DESKS } from '../structure.js';
import { createElement } from 'react';
import { OpenSource, FeedImagePreview } from '../components/FeedTools.jsx';
import { TagsInput } from '../components/TagsInput.jsx';

const KINDS = [
  { title: 'خبر', value: 'news' },
  { title: 'تحليل', value: 'analysis' },
  { title: 'رأي', value: 'opinion' },
  { title: 'تحقيق', value: 'investigation' },
  { title: 'خاصّ', value: 'special' },
  { title: 'دراسة', value: 'study' },
];

const SECTIONS = [
  { title: 'لبنان', value: 'local' },
  { title: 'عربي ودولي', value: 'regional' },
  { title: 'الصحافة العالمية', value: 'world-press' },
  { title: 'اقتصاد', value: 'economy' },
  { title: 'صحّة', value: 'health' },
  { title: 'رياضة', value: 'sports' },
  { title: 'منوّعات', value: 'variety' },
  { title: 'أسرار AXIOM+', value: 'asrar' },
];

const only = (...kinds) => ({ document }) => !kinds.includes(document?.kind);

export const article = defineType({
  name: 'article',
  title: 'مادّة',
  type: 'document',
  groups: [
    { name: 'content', title: 'المحتوى', default: true },
    { name: 'extra', title: 'عناصر القالب' },
    { name: 'publish', title: 'النشر' },
    { name: 'workflow', title: 'مسار الموافقة' },
  ],
  fields: [
    defineField({ name: 'kind', title: 'نوع المادّة', type: 'string', group: 'content', options: { list: KINDS, layout: 'radio', direction: 'horizontal' }, initialValue: 'news', validation: (r) => r.required() }),
    // للخبر الوارد: نصّ المصدر والخبر الأصلي في الأعلى، ليقرأ المحرّر ثمّ يكتب.
    defineField({ name: 'feedSummary', title: 'نصّ المصدر كما ورد (للمرجع فقط، لا يُنشر). أعد الصياغة بلغتنا في خانة "النصّ"', type: 'text', rows: 5, group: 'content', readOnly: true, hidden: ({ document }) => !document?.feedSummary }),
    defineField({ name: 'feedText', title: 'النصّ الكامل من صفحة المصدر (مادّة عمل للمحرّر فقط، لا يُنشر كما هو: أعد الصياغة)', type: 'text', rows: 12, group: 'content', readOnly: true, hidden: ({ document }) => !document?.feedText }),
    defineField({ name: 'openSource', title: 'الخبر الأصلي', type: 'string', group: 'content', readOnly: true, components: { input: OpenSource }, hidden: ({ document }) => !document?.sourceUrl }),
    defineField({ name: 'title', title: 'العنوان', type: 'string', group: 'content', validation: (r) => r.required().max(160) }),
    defineField({ name: 'subtitle', title: 'العنوان الفرعي', type: 'string', group: 'content', hidden: only('analysis', 'investigation', 'special', 'study') }),
    defineField({ name: 'body', title: 'النصّ', type: 'blockContent', group: 'content' }),
    defineField({ name: 'excerpt', title: 'المقتطف (سطران يظهران في البطاقات؛ وفي الدراسة: فقرة الملخّص التنفيذيّ)', type: 'text', rows: 3, group: 'content', validation: (r) => r.max(600) }),
    defineField({
      name: 'authors',
      title: 'الكاتب أو الكتّاب',
      description: 'الأخبار تُنشر باسم الشبكة، فلا يُذكر فيها كاتب.',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'writer' }] })],
      hidden: ({ document }) => document?.kind === 'news',
    }),
    defineField({ name: 'section', title: 'القسم', type: 'string', group: 'content', options: { list: SECTIONS }, description: 'إلزاميّ للأخبار، واختياريّ لغيرها.', validation: (r) => r.custom((v, ctx) => (ctx.document?.kind === 'news' && !v ? 'اختر قسم الخبر' : true)) }),
    defineField({
      name: 'desk',
      title: 'المكتب في غرفة التحرير',
      type: 'string',
      group: 'content',
      description: 'تصنيف داخلي للأخبار الواردة يملؤه الجلب الآلي، ويمكن تغييره. لا يظهر على الموقع.',
      options: { list: DESKS.map(([value, title]) => ({ value, title })) },
    }),
    defineField({ name: 'feedImage', title: 'صورة المصدر', type: 'url', group: 'content', readOnly: true, components: { input: FeedImagePreview }, hidden: ({ document }) => !document?.feedImage }),
    defineField({
      name: 'mainImage',
      title: 'الصورة الرئيسية',
      type: 'image',
      group: 'content',
      options: { hotspot: true, accept: 'image/*' },
      // يمنع نشر صورة رديئة: عرض الصورة مكتوب في معرّف ملفّها (image-…-WxH-jpg).
      validation: (Rule) => [
        Rule.custom((v) => { const w = +((v?.asset?._ref || '').match(/-(\d+)x\d+-/) || [])[1]; return !w || w >= 500 ? true : `الصورة صغيرة (${w} بكسل) وتظهر مشوّشة: المطلوب 800 بكسل عرضاً على الأقلّ.`; }),
        Rule.custom((v) => { const w = +((v?.asset?._ref || '').match(/-(\d+)x\d+-/) || [])[1]; return !w || w >= 800 || w < 500 ? true : `عرض الصورة ${w} بكسل: الأفضل 800 على الأقلّ.`; }).warning(),
      ],
      fields: [
        defineField({ name: 'alt', type: 'string', title: 'وصف الصورة للقرّاء بالصوت' }),
        defineField({ name: 'caption', type: 'string', title: 'التعليق' }),
        defineField({ name: 'credit', type: 'string', title: 'مصدر الصورة' }),
      ],
    }),

    // عناصر خاصّة بكلّ قالب
    defineField({ name: 'source', title: 'المصدر (الجهة أو الوكالة)', type: 'string', group: 'extra', hidden: only('news') }),
    defineField({ name: 'sourceUrl', title: 'رابط الخبر الأصليّ', type: 'url', group: 'extra', hidden: only('news') }),
    defineField({ name: 'feedLang', title: 'لغة المصدر', type: 'string', group: 'extra', readOnly: true, hidden: ({ document }) => !document?.feedLang }),
    defineField({ name: 'context', title: 'سياق الخبر', type: 'text', rows: 3, group: 'extra', hidden: only('news') }),
    defineField({ name: 'summary', title: 'الخلاصة (نقاط)', type: 'array', of: [{ type: 'string' }], group: 'extra', hidden: only('analysis') }),
    defineField({ name: 'researchTeam', title: 'فريق التحقيق (الأسماء)', type: 'string', group: 'extra', hidden: only('investigation', 'special') }),
    defineField({ name: 'methodology', title: 'منهجية التحقيق', type: 'text', rows: 4, group: 'extra', hidden: only('investigation', 'special') }),
    defineField({ name: 'keyFindings', title: 'أبرز الخلاصات', type: 'array', of: [{ type: 'string' }], group: 'extra', hidden: only('study') }),
    defineField({ name: 'recommendations', title: 'التوصيات', type: 'array', of: [{ type: 'string' }], group: 'extra', hidden: only('study') }),
    defineField({ name: 'pdf', title: 'ملفّ الدراسة (PDF)', type: 'file', options: { accept: 'application/pdf' }, group: 'extra', hidden: only('study') }),
    defineField({ name: 'pages', title: 'عدد الصفحات', type: 'number', group: 'extra', hidden: only('study') }),
    defineField({ name: 'citation', title: 'صيغة الاستشهاد (اتركها فارغة لتُولَّد تلقائياً)', type: 'text', rows: 2, group: 'extra', hidden: only('study') }),
    defineField({ name: 'englishUrl', title: 'رابط النسخة الإنكليزية', type: 'url', group: 'extra', hidden: only('study') }),

    // النشر
    defineField({ name: 'slug', title: 'رابط الخبر على الموقع', type: 'slug', group: 'publish', description: 'يُولَّد تلقائياً من العنوان عند رفع الخبر أو نشره، فلا حاجة إلى ملئه. ويمكن كتابته بالإنكليزية بكلمات تفصل بينها شرطات لمن أراد.', options: { source: 'title', maxLength: 90, slugify: slugify } }),
    defineField({ name: 'publishedAt', title: 'تاريخ النشر', type: 'datetime', group: 'publish', description: 'يُملأ تلقائياً عند النشر.' }),
    defineField({ name: 'tags', title: 'الوسوم', type: 'array', of: [{ type: 'string' }], components: { input: TagsInput }, group: ['content', 'publish'] }),
    defineField({ name: 'breaking', title: 'عاجل', type: 'boolean', group: 'publish', initialValue: false, hidden: only('news') }),
    defineField({ name: 'featured', title: 'في واجهة الصفحة الرئيسية', type: 'boolean', group: 'publish', initialValue: false }),
    defineField({ name: 'gate', title: 'قرار البوّابة', type: 'object', group: 'publish', readOnly: true, hidden: ({ document }) => !document?.gate, fields: [{ name: 'at', type: 'string', title: 'الوقت' }, { name: 'reasons', type: 'array', of: [{ type: 'string' }], title: 'أسباب الحجز' }] }),
    defineField({ name: 'publishedBy', title: 'المحرّر المناوب الذي نشره', type: 'string', group: 'publish', readOnly: true, hidden: ({ document }) => !document?.publishedBy }),
    defineField({ name: 'readingMinutes', title: 'مدّة القراءة بالدقائق (اختياريّ، تُحسب تلقائياً)', type: 'number', group: 'publish' }),

    // مسار الموافقة: يُدار بالأزرار أسفل الشاشة، لا يدوياً
    defineField({ name: 'workflow', title: 'المرحلة', type: 'string', group: 'workflow', options: { list: STATUS_LIST }, initialValue: 'draft', readOnly: true }),
    defineField({ name: 'editorNote', title: 'ملاحظات التحرير للكاتب', type: 'text', rows: 4, group: 'workflow' }),
    defineField({
      name: 'history',
      title: 'سجلّ المراحل',
      type: 'array',
      group: 'workflow',
      readOnly: true,
      of: [
        defineArrayMember({
          type: 'object',
          fields: [
            { name: 'status', type: 'string', title: 'المرحلة' },
            { name: 'by', type: 'string', title: 'بواسطة' },
            { name: 'at', type: 'datetime', title: 'الوقت' },
          ],
          preview: {
            select: { status: 'status', by: 'by', at: 'at' },
            prepare: ({ status, by, at }) => ({ title: STATUS_LIST.find((s) => s.value === status)?.title || status, subtitle: `${by || ''} · ${at ? new Date(at).toLocaleString('ar-LB') : ''}` }),
          },
        }),
      ],
    }),
  ],
  orderings: [{ title: 'الأحدث', name: 'newest', by: [{ field: 'publishedAt', direction: 'desc' }] }],
  preview: {
    select: { title: 'title', kind: 'kind', status: 'workflow', media: 'mainImage', feedImage: 'feedImage', source: 'source', created: '_createdAt' },
    prepare: ({ title, kind, status, media, feedImage, source, created }) => ({
      title,
      subtitle:
        status === 'incoming'
          ? [source, created ? new Date(created).toLocaleString('ar-LB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : ''].filter(Boolean).join(' · ')
          : [KINDS.find((k) => k.value === kind)?.title, STATUS_LIST.find((s) => s.value === status)?.title].filter(Boolean).join(' · '),
      media: media || (feedImage ? createElement('img', { src: feedImage, alt: '', referrerPolicy: 'no-referrer', style: { width: '100%', height: '100%', objectFit: 'cover' } }) : undefined),
    }),
  },
});

// الرابط: يبقى العربي كما هو إن لم يُكتب بالإنكليزية، مع استبدال المسافات بشرطات.
function slugify(input) {
  return String(input)
    .trim()
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 90);
}
