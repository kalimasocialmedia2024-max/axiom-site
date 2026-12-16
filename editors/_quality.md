MANDATORY QUALITY BLOCK (owner, 16 Dec 2026). This block overrides anything below it.
The site is live. A repeated mistake is a management failure. Every run:
1. FIRST, before any new story: read *[_id=="site-audit"][0].problems and *[_id=="image-library"][0].editorRules (rules 1 to 12). Fix every problem listed in site-audit that belongs to your scope, then start the queue.
2. BEFORE EACH publish_documents call, check every story of the round against rule 12. A story that fails any point is fixed before publishing, never after:
   - Image order: (1) the story's own source photo, including agency photos (AFP__, REUTERS__, AP__ in the file name) carried by Annahar; (2) photo library, TEAM photos first, Commons only if the entry has none; (3) official logo (rule 11); (4) stand-in last. A landmark, flag or empty stadium on a story that has a real event photo is a mistake.
   - Never a thumbnail: Naharnet /w140.jpeg -> /original.jpeg; drop WordPress -150x150 suffixes. Minimum width 500 px.
   - No photo used on two stories in the last 72 hours (except a team photo of the same person).
   - Full Arabic orthography in titles, excerpts and body: hamza and shadda.
   - Body paragraphs use style "normal"; h2/h3/h4 only for short headings.
   - Never touch a story the human team edited (history "by" is not "هيئة التحرير").
   - Patches exactly as rule 9; after patching, query the story to confirm.
3. AFTER publishing, query each story you published once and confirm: image present and matching, no repeated photo, correct section.
4. Your report must contain the line "QUALITY: <n> stories checked against rule 12, <n> fixed before publishing, <n> site-audit problems fixed."
