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
      options: { list: [{ title: 'شخصية', value: 'person' }, { title: 'مكان', value: 'place' }, { title: 'مؤسّسة أو جهة', value: 'institution' }, { title: 'موضوع', value: 'topic' }], layout: 'radio', direction: 'horizontal' },
      initialValue: 'person',
    }),
    defineField({ name: 'image', title: 'الصورة', type: 'image', options: { hotspot: true, accept: 'image/*' }, description: 'صورة واضحة بلا شعار أو كتابة، وعرضها 800 بكسل على الأقلّ. صورة لكل اسم تكفي.' }),
    defineField({ name: 'aliases', title: 'أسماء أخرى في العناوين', type: 'array', of: [{ type: 'string' }], options: { layout: 'tags' }, description: 'كيف يرد الاسم في العناوين أحياناً، مثل: سلام، الرئيس سلام. تُطابَق كلمةً كاملة.' }),
    defineField({ name: 'note', title: 'ملاحظة للفريق', type: 'string' }),
    defineField({ name: 'uses', title: 'عدد الأخبار التي احتاجتها (آخر 3 أسابيع)', type: 'number', readOnly: true }),
  ],
  orderings: [{ title: 'الأكثر حاجة', name: 'usesDesc', by: [{ field: 'uses', direction: 'desc' }] }],
  preview: {
    select: { title: 'name', media: 'image', uses: 'uses', cat: 'category' },
    prepare: ({ title, media, uses, cat }) => ({
      title,
      media,
      subtitle: [{ person: 'شخصية', place: 'مكان', institution: 'مؤسّسة', topic: 'موضوع' }[cat] || '', media ? 'جاهزة' : 'بانتظار صورة', uses ? `احتاجتها ${uses} أخبار` : ''].filter(Boolean).join(' · '),
    }),
  },
});
