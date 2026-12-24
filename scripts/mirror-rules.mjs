// قواعد النسخة المستقلّة (D1): تحويل وثيقة Sanity إلى صفّ، دون منطق شبكة، لتُختبر.
export function docRow(d) {
  const isDraft = String(d._id || '').startsWith('drafts.') ? 1 : 0;
  return [
    d._id, d._type || '', isDraft,
    d.slug?.current ?? null, d.kind ?? null, d.section ?? null, d.workflow ?? null,
    d.publishedAt ?? null, d._createdAt ?? null, d._updatedAt ?? null, d._rev ?? null,
    JSON.stringify(d),
  ];
}
export function assetRow(a) {
  return [
    a._id, a._type === 'sanity.fileAsset' ? 'file' : 'image', a.url ?? null, null, a.mimeType ?? null,
    a.metadata?.dimensions?.width ?? null, a.metadata?.dimensions?.height ?? null, a.size ?? null,
    a._createdAt ?? null, JSON.stringify({ originalFilename: a.originalFilename, extension: a.extension, sha1hash: a.sha1hash }),
  ];
}
// مفتاح الملفّ في R2: media/<اسم الملفّ كما في Sanity>، فيبقى الرابط قابلاً للاشتقاق من معرّف الصورة.
export const r2KeyFor = (id, url) => 'media/' + (String(url || '').split('/').pop().split('?')[0] || String(id).replace(/^image-/, ''));

// ما في النسخة ولم يعد منشوراً في Sanity. حماية: إن غاب أكثر من ربع العيّنة فالقراءة ناقصة، فلا حذف.
export function unpublishedIds(recent, live) {
  if (!recent.length || live.size < recent.length * 0.75) return [];
  return recent.filter((id) => !live.has(id));
}
