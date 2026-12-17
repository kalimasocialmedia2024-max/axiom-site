# تعليمات العمل على موقع AXIOM+ (لكلّ جلسة Claude تعمل على هذا المستودع)

الناشر: علي فضة (Kalima). كلّ الردود بالعربية. ما يراه القارئ بإملاء عربي كامل (الهمزات والشدّات).

## المكوّنات
- الموقع: Astro SSR على Cloudflare Pages (مشروع axiom-site)؛ الاستوديو studio/ (axiom-studio).
- غرفة التحرير: Sanity، projectId 9rw3viyf، dataset production. التعديل عبر MCP يُنشئ مسوّدة: أتبعه دائماً بـ publish_documents.
- تعليمات المحرّرين في editors/*.md، تُنسخ تلقائياً إلى Sanity (editor-desk-<desk>) عند الدفع (editor-sync.yml). لا تعدّلها في Sanity مباشرة.
- السكربتات الآلية في scripts/ وتعمل من .github/workflows/ (telegram.yml كلّ 15 دقيقة، gate.yml كلّ 5 دقائق).

## مسار النشر (17/12/2026)
المحرّر يرسل workflow "review" ← البوّابة scripts/gate.mjs تنشر السليم أو تحجز "held" مع gate.reasons ← مدير التحرير (editors/managing.md، كلّ ساعة) يقرّر في المحجوز. الموقع والمنصّات تُخفي review وheld.

## قواعد لا تُكسر
- لا تمسّ نصوص الكتّاب، ولا أيّ خبر في سجلّه (history) إدخال لغير "هيئة التحرير".
- لا تعديل جماعي على أخبار منشورة دون موافقة الناشر الصريحة.
- لا ذكر لـClaude أو الذكاء الاصطناعي في محتوى الموقع.
- الرموز السرّية: لا تطلبها ولا تلمسها؛ الناشر يضعها في أسرار GitHub (SANITY_WRITE_TOKEN، META_PAGE_TOKEN، THREADS_TOKEN، ...).
- صور الأشخاص من أرشيف الفريق أو من صورة مصدر الخبر فقط. ممنوع: العلامات المائية، لقطات الفيديو المكتوب عليها (فرانس 24: AR-…-CS، capture، miniature)، صور هسبريس (overlay)، الشعارات المسطّحة. الشعار مقبول صورةً حقيقية في مكانه.
- في Meta: لا تلمس إلّا تطبيق AXIOM Publisher (1446520353692043).

## طريقة العمل البرمجي
1. git pull قبل أيّ تعديل.
2. كلّ قاعدة جديدة يرافقها اختبار في tests/rules.test.mjs.
3. شغّل الاختبارات هكذا (لا تُخفِ الفشل): `set -o pipefail; node tests/rules.test.mjs 2>&1 | tail -3`
4. أضف سطراً في رأس CHANGELOG.md تحت تاريخ اليوم.
5. ادفع: `git -c push.negotiate=true push origin HEAD:main` ثمّ تحقّق من نجاح بناء Cloudflare Pages.
6. أيّ خطأ يلتقطه الناشر يصير قاعدة دائمة واختباراً، كي لا يتكرّر.
