// يحفظ الفيديو في غرفة التحرير بانتظار مراجعة الناشر؛ لا يُنشر شيء آلياً.
import { readFileSync } from 'node:fs';
import { query, mutate, uploadFile } from '../lib.mjs';
const EP = process.env.EPISODE_ID;
const id = await uploadFile(readFileSync('/tmp/out.mp4'), `audio-video-${EP}.mp4`, 'video/mp4');
const url = (await query(`*[_id==$id][0].url`, { id })) || `https://cdn.sanity.io/files/9rw3viyf/production/${id.replace(/^file-/, '').replace(/-(\w+)$/, '.$1')}`;
await mutate([{ createOrReplace: { _id: `audiovideo-${EP.replace(/[^\w-]/g, '')}`, _type: 'automationLog', at: new Date().toISOString(), episode: EP, video: url, status: 'بانتظار مراجعة الناشر' } }]);
console.log('الفيديو في غرفة التحرير:', url);
