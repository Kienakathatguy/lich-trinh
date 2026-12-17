import { handler } from '@/lib/ai/handler';
export const maxDuration = 60;
export function POST(req: Request) {
  return handler(req, 'generate');
}
