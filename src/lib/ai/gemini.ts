import 'server-only';
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { link, category } from '../types';
const model = () => process.env.AI_PRIMARY_MODEL || 'gemini-2.5-flash';
function api(timeout: number) {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout, retryOptions: { attempts: 1 } },
  });
}
const str = { type: Type.STRING };
const object = (properties: Record<string, Schema>, required = Object.keys(properties)): Schema => ({
  type: Type.OBJECT,
  properties,
  required,
});
const array = (items: Schema): Schema => ({ type: Type.ARRAY, items });
const stop = object({
  title: str,
  start_time: str,
  end_time: str,
  category: { ...str, enum: category.options },
  budget: { type: Type.INTEGER },
  location_name: str,
  address: str,
  notes: str,
  source_url: str,
});
export const schemas = {
  generate: object({ title: str, destination_name: str, activities: array(stop) }),
  refine: object({
    summary: str,
    ops: array(
      object(
        {
          op: { ...str, enum: ['add', 'remove', 'replace', 'update_time'] },
          target_id: str,
          reason: str,
          start_time: str,
          end_time: str,
          activity: stop,
        },
        ['op'],
      ),
    ),
  }),
  swap: object({ alternatives: array(stop) }),
};
export async function researchDestination(prompt: string) {
  const response = await api(11000).models.generateContent({
    model: model(),
    contents:
      'Dùng Google Search kiểm tra địa điểm có thật, đúng quận/huyện, tỉnh và đang hoạt động, đặc sản, giá VND, giờ mở cửa, thời gian đi lại. Trả lời ngắn gọn kèm nguồn. ' +
      prompt,
    config: { tools: [{ googleSearch: {} }] },
  });
  const text = z.string().trim().min(1).parse(response.text);
  const sources = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []).flatMap((c) => {
    const url = link.safeParse(c.web?.uri);
    return url.success && url.data ? [{ url: url.data, title: c.web?.title || '' }] : [];
  });
  if (!sources.length) throw Error('missing sources');
  return { text: text.slice(0, 12000), sources: sources.slice(0, 40) };
}
export async function synthesizeJson(prompt: string, kind: keyof typeof schemas) {
  const response = await api(14000).models.generateContent({
    model: model(),
    contents: prompt,
    config: { responseMimeType: 'application/json', responseSchema: schemas[kind] },
  });
  return JSON.parse(z.string().min(1).parse(response.text));
}
