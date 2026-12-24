// رابط صورة Sanity بقياس معيّن (الناشر، 24/12/2026: "الموقع على بعض الهواتف لا يفتح صوراً").
// auto=format يعطي كلّ متصفّح أفضل صيغة يقبلها، لكنّ المتصفّح الذي لا يقبل WebP (هواتف آيفون قديمة)
// يتلقّى الصيغة الأصلية، فإن كان الأصل WebP لم تظهر الصورة. لذلك يُحوَّل أصل WebP/AVIF إلى JPG دائماً.
export const sanityImg = (url, w, extra = '') => {
  if (!url || !String(url).includes('cdn.sanity.io')) return url;
  const base = String(url).split('?')[0];
  const fmt = /\.(webp|avif)$/i.test(base) ? 'fm=jpg' : 'auto=format';
  return `${base}?w=${w}&${fmt}${extra}`;
};
