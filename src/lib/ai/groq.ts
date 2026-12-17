import 'server-only';
import { z } from 'zod';
const envelope = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});
export async function groq(prompt: string, deadline: number) {
  if (!process.env.GROQ_API_KEY) throw Error('missing key');
  const model = process.env.AI_FALLBACK_MODEL || 'qwen/qwen3.8-27b';
  for (let i = 0; i < 3; i++) {
    const remaining = deadline - Date.now();
    if (remaining < 1000) break;
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.GROQ_API_KEY,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(Math.min(remaining, 25000)),
      body: JSON.stringify({
        model,
        ...(model === 'qwen/qwen3.8-27b' ? { reasoning_effort: 'none' } : {}),
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      }),
    });
    const delay = 2500 * 2 ** i;
    if (response.status === 429 && i < 2 && Date.now() + delay < deadline) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    if (!response.ok) {
      console.warn('Groq request rejected', { status: response.status, model });
      throw Error('provider unavailable');
    }
    return JSON.parse(envelope.parse(await response.json()).choices[0].message.content);
  }
  throw Error('quota');
}
