// AXIOM+ cron: triggers GitHub workflows on a reliable schedule. GH_TOKEN is a secret (Actions only).
// GitHub's own schedule runs only every 1 to 2.5 hours, so Cloudflare triggers the workflows instead:
// news.yml at :22 and :52, telegram.yml (Telegram, Facebook, Instagram, IndexNow) every 15 minutes.
const BASE = 'https://api.github.com/repos/kalimasocialmedia2024-max/axiom-site/actions/workflows/';
async function dispatch(env, wf) {
const r = await fetch(BASE + wf + '/dispatches', { method: 'POST', headers: { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'axiom-news-cron' }, body: JSON.stringify({ ref: 'main' }) });
return wf + ' ' + r.status;
}
export default {
async scheduled(event, env, ctx) {
const jobs = [dispatch(env, 'telegram.yml')];
if (event.cron === '22,52 * * * *') jobs.push(dispatch(env, 'news.yml'));
ctx.waitUntil(Promise.all(jobs).then((s) => console.log('dispatch', s.join(', '))));
},
async fetch() { return new Response('AXIOM+ cron'); },
};
