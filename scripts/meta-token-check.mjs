// فحص رمز الصفحة دون إظهاره: الصلاحيات وتاريخ الانتهاء والصفحة.
const T = (process.env.META_PAGE_TOKEN || '').replace(/^\s*META_PAGE_TOKEN\s*=/, '').replace(/[\s"']/g, '');
const G = 'https://graph.facebook.com/v25.0';
const me = await (await fetch(`${G}/me?fields=id,name&access_token=${T}`)).json();
console.log('الصفحة:', me.name || JSON.stringify(me.error));
const d = await (await fetch(`${G}/debug_token?input_token=${T}&access_token=${T}`)).json();
const x = d.data || {};
console.log('النوع:', x.type, '| صالح:', x.is_valid, '| ينتهي:', x.expires_at ? new Date(x.expires_at * 1000).toISOString() : 'لا ينتهي', '| التطبيق:', x.application);
console.log('الصلاحيات:', (x.scopes || []).join(', '));
console.log('صلاحية التعليق:', (x.scopes || []).includes('pages_manage_engagement') ? 'موجودة' : 'غير موجودة');
