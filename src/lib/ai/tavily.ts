import "server-only";
import { z } from "zod";

const result = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2048),
  title: z.string(),
  content: z.string().trim().min(1),
});
const payload = z.object({ results: z.array(z.unknown()) });
type Source = z.infer<typeof result>;
const cache = new Map<string, { expires: number; sources: Source[] }>();

export async function searchPlanningSources(
  destination: string | undefined,
  deadline: number,
) {
  const apiKey = process.env.TAVILY_API_KEY;
  const place = destination?.trim().replace(/\s+/g, " ").slice(0, 160);
  const timeout = Math.min(5000, deadline - Date.now() - 12000);
  if (!apiKey || !place || timeout < 1000) return [];
  const key = place.toLowerCase();
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return previous.sources;

  const queries = [
    `${place} điểm tham quan giờ mở cửa giá vé bảng giá trang chính thức`,
    `${place} quán ăn cà phê giờ mở cửa thực đơn giá địa chỉ trang chính thức`,
  ];
  const results = await Promise.allSettled(
    queries.map(async (query) => {
      const response = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(timeout),
        body: JSON.stringify({
          query,
          search_depth: "basic",
          auto_parameters: false,
          max_results: 4,
          include_answer: false,
          include_raw_content: false,
        }),
      });
      if (!response.ok) return [];
      return payload.parse(await response.json()).results.flatMap((item) => {
        const parsed = result.safeParse(item);
        if (!parsed.success) return [];
        const { url, title, content } = parsed.data;
        return [
          { url, title: title.slice(0, 180), content: content.slice(0, 650) },
        ];
      });
    }),
  );
  const sources = [
    ...new Map(
      results
        .flatMap((entry) => (entry.status === "fulfilled" ? entry.value : []))
        .map((source) => [source.url, source]),
    ).values(),
  ];
  if (sources.length) {
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + 3600000, sources });
  }
  return sources;
}
