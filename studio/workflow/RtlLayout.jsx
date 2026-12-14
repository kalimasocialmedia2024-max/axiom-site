// يجعل حقول الكتابة تتّبع اتّجاه النصّ (العربية من اليمين)، دون قلب واجهة الاستوديو نفسها.
// ويعرض النصّ في المحرّر بخطَّي الموقع نفسيهما (14 ديسمبر 2026، بطلب المالك):
// نسخ عربي (Noto Naskh Arabic) لمتن المقال، وكوفي (Noto Kufi Arabic) للعناوين والعنوان الرئيسي،
// فيرى المحرّر النصّ كما سيظهر للقارئ.
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@600;700;800&family=Noto+Naskh+Arabic:wght@400;600;700&display=swap');
  input[type="text"], input[type="url"], input[type="email"], textarea, [data-slate-editor="true"] {
    unicode-bidi: plaintext;
    text-align: start;
  }
  [data-slate-editor="true"] { direction: rtl; text-align: right; }
  /* متن المقال بخطّ القراءة */
  [data-slate-editor="true"], [data-slate-editor="true"] * , textarea {
    font-family: 'Noto Naskh Arabic', 'IBM Plex Sans Arabic', serif !important;
  }
  [data-slate-editor="true"] { font-size: 18px; line-height: 1.9; }
  /* العناوين داخل المقال بالخطّ الكوفي */
  [data-slate-editor="true"] h1, [data-slate-editor="true"] h2, [data-slate-editor="true"] h3, [data-slate-editor="true"] h4,
  [data-slate-editor="true"] [data-style="h2"] *, [data-slate-editor="true"] [data-style="h3"] *, [data-slate-editor="true"] [data-style="h4"] * {
    font-family: 'Noto Kufi Arabic', 'IBM Plex Sans Arabic', sans-serif !important;
    font-weight: 700;
  }
  /* عنوان المادّة الرئيسي بالخطّ الكوفي */
  [data-testid="field-title"] input, #title {
    font-family: 'Noto Kufi Arabic', 'IBM Plex Sans Arabic', sans-serif !important;
    font-weight: 700; font-size: 18px;
  }
`;

export function RtlLayout(props) {
  return (
    <>
      <style>{css}</style>
      {props.renderDefault(props)}
    </>
  );
}
