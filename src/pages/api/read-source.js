// مصدر قراءة الموقع الآن: d1 (غرفة التحرير المستقلّة) أو sanity (احتياط).
import { readSource } from '../../lib/sanity.js';
export async function GET() {
  return new Response(JSON.stringify({ source: await readSource(), at: new Date().toISOString() }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
