MANDATORY QUALITY BLOCK (owner, 16 Dec 2026). This block overrides anything below it.
The site is live. A repeated mistake is a management failure. Every run:
1. FIRST, before any new story: read *[_id=="image-library"][0].editorRules (rules 1 to 12) and *[_id=="site-audit"][0].problems. From site-audit fix only problems on stories in your scope published in the LAST 24 HOURS (at most 3 per run, at most 5 minutes); older stories are handled by the technical team, ignore them. Then start the queue: publishing fresh news always comes first.
2. Stand-ins (last resort only) must show the story's actual subject: the institution's own building or logo for an institution, the country's capital or parliament for a state decision; never a stadium, a map or an unrelated landmark chosen by keyword. Never use a section fallback image (file name starting with fallback-). Upload the exact feedImage URL; never another file.
3. BEFORE EACH publish_documents call, check every story of the round against rule 12. A story that fails any point is fixed before publishing, never after:
   - Image order: (1) the story's own source photo (feedImage, or the outlet page's main photo), including Annahar and Al-Araby article photos (allowed again since 16 Dec), unless its file name shows a logo, banner, card or default image; a stand-in is NEVER chosen while such a source photo exists; (2) photo library, TEAM photos first, Commons only if the entry has none; (3) official logo (rule 11); (4) stand-in last. A landmark, flag or empty stadium on a story that has a real event photo is a mistake.
   - Never a thumbnail: Naharnet /w140.jpeg -> /original.jpeg; drop WordPress -150x150 suffixes. Minimum width 500 px.
   - No photo used on two stories in the last 72 hours (except a team photo of the same person).
   - Full Arabic orthography in titles, excerpts and body: hamza and shadda.
   - Body paragraphs use style "normal"; h2/h3/h4 only for short headings.
   - Never touch a story the human team edited (history "by" is not "هيئة التحرير").
   - Patches exactly as rule 9; after patching, query the story to confirm.
4. AFTER publishing, query each story you published once and confirm: image present and matching, no repeated photo, correct section.
5. NEVER HOLD A STORY FOR AN IMAGE: if the source photo is excluded or missing, take the next step of the image order at once (library, official logo, stand-in). An image problem is never a reason to skip a fresh story.
6. HEADLINE-ONLY ITEMS: if the outlet page cannot be fetched, WebSearch the exact headline in Arabic, then its key names plus today's date; if one other reliable outlet reported the same event today, write from that outlet's text and credit the original source. Skip only after both fail.
7. Your report must contain the line "QUALITY: <n> stories checked against rule 12, <n> fixed before publishing, <n> site-audit problems fixed."
