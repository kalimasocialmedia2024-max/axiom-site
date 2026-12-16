// لسان القسم في بطاقة إنستغرام ووسم القسم في المنشورات (16/12/2026: منصّة عربية).
// لبنان: "أخبار لبنان" (من قالب الناشر). أخبار المحاور: اسم المحور. وإلّا اسم القسم أو نوع المادّة.
import { AXES } from '../src/lib/config.js';
export const SECTION_LABEL = { local: 'لبنان', regional: 'عربي ودولي', economy: 'اقتصاد', health: 'صحّة', sports: 'رياضة', variety: 'منوّعات', 'world-press': 'الصحافة العالمية', asrar: 'أسرار AXIOM+' };
export const KIND_LABEL = { analysis: 'الوحدة التحليلية', opinion: 'رأي', investigation: 'تحقيق', special: 'خاصّ', study: 'دراسة' };
export function cardLabel(a) {
  if (a.kind && a.kind !== 'news') return KIND_LABEL[a.kind] || '';
  if (a.section === 'local') return 'أخبار لبنان';
  if (!['sports', 'variety'].includes(a.section)) {
    const ax = AXES.find((x) => x.tags && (a.tags || []).some((t) => x.tags.includes(t)));
    if (ax) return ax.title;
  }
  return SECTION_LABEL[a.section] || 'AXIOM+';
}
