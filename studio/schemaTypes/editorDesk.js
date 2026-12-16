// مكتب محرّر: تعليماته (تُكتب من المستودع، لا تُعدَّل هنا) وتقارير دوراته.
import { defineType, defineField } from 'sanity';

export const editorDesk = defineType({
  name: 'editorDesk',
  title: 'محرّر',
  type: 'document',
  readOnly: true,
  fields: [
    defineField({ name: 'name', title: 'المحرّر', type: 'string' }),
    defineField({ name: 'desk', title: 'المكتب', type: 'string' }),
    defineField({ name: 'updatedRulesAt', title: 'آخر تحديث للتعليمات', type: 'datetime' }),
    defineField({
      name: 'runs', title: 'تقارير الدورات', type: 'array',
      of: [{ type: 'object', name: 'run', fields: [
        { name: 'at', title: 'الوقت', type: 'datetime' },
        { name: 'published', title: 'المنشور', type: 'number' },
        { name: 'report', title: 'التقرير', type: 'text' },
      ], preview: { select: { at: 'at', n: 'published', r: 'report' }, prepare: ({ at, n, r }) => ({ title: `${at ? new Date(at).toLocaleString('ar-LB', { timeZone: 'Asia/Beirut' }) : ''} · ${n ?? '?'}`, subtitle: (r || '').slice(0, 120) }) } }],
    }),
    defineField({ name: 'instructions', title: 'التعليمات', type: 'text', rows: 20 }),
  ],
  preview: { select: { title: 'name', runs: 'runs' }, prepare: ({ title, runs }) => ({ title, subtitle: runs?.length ? `آخر دورة: ${new Date(runs[runs.length - 1].at).toLocaleString('ar-LB', { timeZone: 'Asia/Beirut' })}` : 'لا تقارير بعد' }) },
});
