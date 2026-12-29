// تعليمات المحرّرين تُحفظ في المستودع (editors/*.md) وتُنسخ إلى Sanity (editor-desk-<desk>).
// كلّ محرّر يقرأ تعليماته من Sanity في بداية كلّ دورة، ويكتب تقريره في الوثيقة نفسها (runs).
import { readFileSync, readdirSync } from 'node:fs';
import { query, mutate } from './lib.mjs';

const DIR = new URL('../editors/', import.meta.url);
const NAMES = { 'lebanon-1': 'محرّر المشرق (كلّ ساعة :43)', 'lebanon-2': 'محرّر الخليج ومصر (كلّ ساعة :13)', other: 'محرّر الأقسام: اقتصاد، صحّة، رياضة (:28)', variety: 'محرّر المنوّعات والأخبار الغريبة (10:53، 14:53، 18:53)', regional: 'محرّر العالم والمغرب العربي (:03)', photo: 'محرّر الصور', managing: 'مدير التحرير (كلّ ساعة، 24/7)', night: 'المحرّر الليلي (23:33-05:33)', 'world-press': 'محرّر الصحافة العالمية: الموجزان اليوميان (12:07، 15:07)' };
const quality = readFileSync(new URL('_quality.md', DIR), 'utf8').trim();
const policy = readFileSync(new URL('_policy.md', DIR), 'utf8').trim();
// جدول الأحداث المنتظرة (editors/_agenda.md): يُلحق بالسياسة لمكاتب الأخبار، وكلّ بند يسري في تاريخه فقط.
const agenda = (() => { try { return readFileSync(new URL('_agenda.md', DIR), 'utf8').trim(); } catch { return ''; } })();
const footer = (id, desk) => `\n\nEVERY STORY YOU CREATE OR PUBLISH must carry the fields kind (for news: "news") and publishedBy: "${desk}" (set them in the same patch as the section). Never change the existing field "desk": it is the topic tag. A story without publishedBy counts as a violation.\n\nEND OF RUN (mandatory): write your report into Sanity: patch_documents on "${id}" with operations [{"setIfMissing": {"runs": []}}, {"insert": {"after": "runs[-1]", "items": [{"_key": <random 12 chars>, "_type": "run", "at": <now ISO>, "published": <number of stories published or images fixed>, "report": <your full Arabic report>}]}}], then publish_documents ["${id}"]. Never change any other field of that document.`;

for (const f of readdirSync(DIR).filter((x) => x.endsWith('.md') && !x.startsWith('_'))) {
  const desk = f.replace(/\.md$/, '');
  const id = `editor-desk-${desk}`;
  const instructions = `${quality}\n\n${desk === 'photo' ? '' : policy + '\n\n' + (agenda ? agenda + '\n\n' : '')}${readFileSync(new URL(f, DIR), 'utf8').trim()}${footer(id, desk)}`;
  const cur = await query(`{"pub": *[_id == $id][0]{_id, "n": count(runs), "keys": runs[]._key}, "draft": *[_id == $d][0]._id}`, { id, d: `drafts.${id}` });
  const muts = [{ createIfNotExists: { _id: id, _type: 'editorDesk', name: NAMES[desk] || desk, desk, runs: [] } }, { patch: { id, set: { instructions, name: NAMES[desk] || desk, updatedRulesAt: new Date().toISOString() } } }];
  if (cur?.draft) muts.push({ patch: { id: cur.draft, set: { instructions } } });
  // يُبقى آخر 40 تقريراً فقط.
  // 21/12: Sanity يرفض حذف مدى من المصفوفة في unset ("Wrap numbers in brackets")، فتوقّفت مزامنة كلّ المكاتب بعد أوّلها: الحذف بالمفاتيح.
  const old = (cur?.pub?.keys || []).filter(Boolean).slice(0, Math.max(0, (cur?.pub?.n || 0) - 40));
  if (old.length) muts.push({ patch: { id, unset: old.map((k) => `runs[_key=="${k}"]`) } });
  await mutate(muts);
  console.log(`${id}: ${instructions.length} حرفاً`);
}
