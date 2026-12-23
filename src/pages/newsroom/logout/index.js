import { endSession, clearCookie } from '../../../lib/nr/auth.js';
export async function GET({ locals, request }) {
  await endSession(locals?.runtime?.env?.NEWSROOM, request);
  return new Response(null, { status: 303, headers: { Location: '/newsroom/login/', 'Set-Cookie': clearCookie() } });
}
