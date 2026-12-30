import { defineField, defineType } from 'sanity';

export const program = defineType({
  name: 'program',
  title: 'برنامج',
  type: 'document',
  fields: [
    defineField({ name: 'title', title: 'اسم البرنامج', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'slug', title: 'الرابط', type: 'slug', options: { source: 'title' }, validation: (r) => r.required() }),
    defineField({ name: 'description', title: 'وصف من سطر', type: 'string' }),
    defineField({ name: 'schedule', title: 'موعد البثّ', type: 'string' }),
    defineField({ name: 'cover', title: 'الغلاف (مربّع)', type: 'image', options: { accept: 'image/*' } }),
    defineField({ name: 'order', title: 'الترتيب', type: 'number' }),
  ],
});

export const episode = defineType({
  name: 'episode',
  title: 'حلقة: بودكاست أو فيديو أو نشرة صوتية',
  type: 'document',
  fields: [
    defineField({
      name: 'mediaType',
      title: 'النوع',
      type: 'string',
      options: { list: [{ title: 'بودكاست', value: 'podcast' }, { title: 'شورت', value: 'short' }, { title: 'فيديو', value: 'video' }, { title: 'وثائقيات', value: 'documentary' }, { title: 'النشرة الصوتية', value: 'audio' }, { title: 'استمع عبر AXIOM+', value: 'listen' }], layout: 'radio', direction: 'horizontal' },
      initialValue: 'podcast',
      validation: (r) => r.required(),
    }),
    defineField({ name: 'title', title: 'العنوان', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'slug', title: 'الرابط المختصر', description: 'اضغط "Generate" ليُكتب تلقائياً. لا تلصق هنا رابط مقال أو صفحة.', type: 'slug', options: { source: 'title' }, validation: (r) => r.required().custom((v) => (v?.current && /[\/:%]/.test(v.current) ? 'هذا الحقل ليس لرابط المقال: اضغط Generate ليُكتب تلقائياً.' : true)) }),
    defineField({ name: 'program', title: 'البرنامج', type: 'reference', to: [{ type: 'program' }] }),
    defineField({ name: 'guest', title: 'الضيف', type: 'string' }),
    defineField({ name: 'duration', title: 'المدّة (مثلاً 42:10)', type: 'string' }),
    defineField({ name: 'description', title: 'الوصف', type: 'text', rows: 3 }),
    defineField({ name: 'cover', title: 'الصورة المصغّرة', type: 'image', options: { hotspot: true, accept: 'image/*' } }),
    defineField({ name: 'youtubeUrl', title: 'رابط يوتيوب', type: 'url' }),
    defineField({ name: 'audio', title: 'الملفّ الصوتيّ', type: 'file', options: { accept: 'audio/*' } }),
    defineField({ name: 'spotifyUrl', title: 'رابط سبوتيفاي', type: 'url' }),
    defineField({ name: 'appleUrl', title: 'رابط أبل بودكاست', type: 'url' }),
    defineField({ name: 'transcript', title: 'النصّ المكتوب', description: 'في النشرة الصوتية: كلّ فقرة يقرؤها صوت، بالتناوب بين حامد وزارية. افصل الفقرات بسطر فارغ، وأضف التشكيل حيث يخطئ النطق.', type: 'text', rows: 12 }),
    defineField({ name: 'regenerate', title: 'أعد توليد الصوت من النصّ المكتوب', description: 'فعّله بعد تصحيح النصّ، ثمّ احفظ. يُولَّد الصوت الجديد خلال ساعة.', type: 'boolean', initialValue: false, hidden: ({ document }) => document?.mediaType !== 'audio' }),
    defineField({ name: 'publishedAt', title: 'تاريخ النشر', type: 'datetime', initialValue: () => new Date().toISOString() }),
  ],
  preview: { select: { title: 'title', subtitle: 'guest', media: 'cover' } },
});
