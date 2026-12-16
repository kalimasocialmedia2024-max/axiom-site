import { defineType, defineField } from 'sanity';

// مكتبة صور الفريق: صورة واحدة لكلّ شخصية أو مكان أو مؤسّسة تتكرّر في الأخبار.
// حارس الصور يضعها تلقائياً على الخبر الذي يذكر الاسم في عنوانه ولا صورة له من المصدر.
export const archivePhoto = defineType({
  name: 'archivePhoto',
  title: 'صورة في مكتبة الفريق',
  type: 'document',
  fields: [
    defineField({ name: 'name', title: 'الاسم', type: 'string', description: 'كما يُكتب في الأخبار، مثل: نواف سلام، السراي الحكومي، اليونيفيل', validation: (r) => r.required() }),
    defineField({
      name: 'category', title: 'النوع', type: 'string',
      options: { list: [{ title: 'شخصية', value: 'person' }, { title: 'مكان', value: 'place' }, { title: 'مؤسّسة أو جهة أو شركة', value: 'institution' }, { title: 'موضوع', value: 'topic' }], layout: 'radio', direction: 'horizontal' },
      initialValue: 'person',
    }),
    defineField({
      name: 'images', title: 'الصور', type: 'array',
      of: [{
        type: 'image', options: { hotspot: true, accept: 'image/*' },
        validation: (Rule) => Rule.custom((v) => { const w = +((v?.asset?._ref || '').match(/-(\d+)x\d+-/) || [])[1]; return !w || w >= 500 ? true : `الصورة صغيرة (${w} بكسل): ارفع نسخة بعرض 800 بكسل على الأقلّ.`; }),
        fields: [
          { name: 'credit', title: 'حقوق الصورة', type: 'string', description: 'اتركه فارغاً لصور الفريق (يظهر للقارئ: أرشيف - الاسم)' },
          { name: 'sourceFile', title: 'الملفّ الأصلي', type: 'string', readOnly: true, hidden: ({ value }) => !value },
          { name: 'license', title: 'الرخصة', type: 'string', readOnly: true, hidden: ({ value }) => !value },
          { name: 'logoOf', title: 'شعار من ويكي بيانات', type: 'string', readOnly: true, hidden: ({ value }) => !value },
        ],
      }],
      options: { layout: 'grid' },
      description: 'ارفع صورة أو أكثر (يمكن اختيار عدّة صور دفعة واحدة). صور واضحة بلا شعار أو كتابة، وعرضها 800 بكسل على الأقلّ. يتناوب الموقع بينها حتى لا تتكرّر الصورة نفسها.',
    }),
    defineField({ name: 'image', title: 'صورة سابقة', type: 'image', options: { hotspot: true, accept: 'image/*' }, hidden: ({ document }) => !document?.image, description: 'الصورة الأولى في المكتبة؛ تبقى ضمن الصور المتناوبة.' }),
    defineField({ name: 'aliases', title: 'أسماء أخرى في العناوين', type: 'array', of: [{ type: 'string' }], options: { layout: 'tags' }, description: 'كيف يرد الاسم في العناوين أحياناً، مثل: سلام، الرئيس سلام. تُطابَق كلمةً كاملة. ضع @ قبل الاسم ليُطابَق في الأخبار المحلّية فقط (مثل @سلام)، وأضف @* ليكون المدخل كلّه للأخبار المحلّية.' }),
    defineField({ name: 'note', title: 'ملاحظة للفريق', type: 'string' }),
    defineField({ name: 'uses', title: 'عدد الأخبار التي احتاجتها (آخر 3 أسابيع)', type: 'number', readOnly: true }),
  ],
  orderings: [{ title: 'الأكثر حاجة', name: 'usesDesc', by: [{ field: 'uses', direction: 'desc' }] }],
  preview: {
    select: { title: 'name', media: 'image', first: 'images.0', n: 'images', uses: 'uses', cat: 'category' },
    prepare: ({ title, media, first, n, uses, cat }) => {
      const count = (Array.isArray(n) ? n.length : 0) + (media ? 1 : 0);
      return {
      title,
      media: media || first,
      subtitle: [{ person: 'شخصية', place: 'مكان', institution: 'مؤسّسة', topic: 'موضوع' }[cat] || '', count ? `${count} صورة` : 'بانتظار صورة', uses ? `احتاجتها ${uses} أخبار` : ''].filter(Boolean).join(' · '),
    };
    },
  },
});
