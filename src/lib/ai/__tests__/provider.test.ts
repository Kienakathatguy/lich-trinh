import { afterEach, expect, test, vi } from "vitest";
import { generate } from "../provider";
import { AiDraftSchema } from "../schemas";
import { groq } from "../groq";
const call = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", async (importOriginal) => {
  const original = await importOriginal<typeof import("@google/genai")>();
  return {
    ...original,
    GoogleGenAI: class {
      models = { generateContent: call };
    },
  };
});
const draft = {
  title: "Trạm Tấu",
  destination_name: "Trạm Tấu",
  activities: [
    {
      title: "Bản Cu Vai",
      start_time: "2026-12-18T08:00",
      end_time: "2026-12-18T10:00",
      category: "sightseeing",
      budget: 0,
      location_name: "Bản Cu Vai",
      address: "",
      notes: "",
      source_url: "https://example.org/venue",
    },
  ],
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  call.mockReset();
});
test("Google Search precedes schema synthesis and supplies the source list", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fixture");
  vi.stubEnv("ENABLE_GEMINI_SEARCH", "true");
  call
    .mockResolvedValueOnce({
      text: "Địa điểm thực tế",
      candidates: [
        {
          groundingMetadata: {
            groundingChunks: [
              {
                web: { uri: "https://example.org/venue", title: "Bản Cu Vai" },
              },
            ],
          },
        },
      ],
    })
    .mockResolvedValueOnce({ text: JSON.stringify(draft) });
  const data = await generate(
    "generate",
    {},
    AiDraftSchema,
    () => {},
    Date.now() + 30000,
  );
  expect(data.sources).toEqual(["https://example.org/venue"]);
  expect(data.fallbackUsed).toBe(false);
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.calls[0][0].config).toEqual({
    tools: [{ googleSearch: {} }],
  });
  expect(call.mock.calls[1][0].config).toMatchObject({
    responseMimeType: "application/json",
    responseSchema: expect.any(Object),
  });
  expect(call.mock.calls[1][0].config.tools).toBeUndefined();
  expect(call.mock.calls[1][0].contents).toContain("https://example.org/venue");
});
test("fallback rejects invalid output and labels valid results", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fixture");
  vi.stubEnv("GROQ_API_KEY", "fixture");
  call.mockRejectedValue(new Error("unavailable"));
  const reply = (data: unknown) =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(data) } }],
    });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(reply({}))
      .mockResolvedValueOnce(reply(draft)),
  );
  const run = () =>
    generate("generate", {}, AiDraftSchema, () => {}, Date.now() + 30000);
  await expect(run()).rejects.toThrow();
  expect((await run()).fallbackUsed).toBe(true);
  expect(call).not.toHaveBeenCalled();
});
test("Groq quota backoff is bounded", async () => {
  vi.useFakeTimers();
  vi.stubEnv("GROQ_API_KEY", "fixture");
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", fetcher);
  const check = expect(groq("test", Date.now() + 30000)).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(7500);
  await check;
  expect(fetcher).toHaveBeenCalledTimes(3);
});

test("Tavily basic searches supply sources to Groq and reuse recent results", async () => {
  vi.stubEnv("ENABLE_GEMINI_SEARCH", "false");
  vi.stubEnv("TAVILY_API_KEY", "fixture");
  vi.stubEnv("GROQ_API_KEY", "fixture");
  const source = draft.activities[0].source_url;
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url === "https://api.tavily.com/search") {
      expect(body).toMatchObject({
        search_depth: "basic",
        auto_parameters: false,
      });
      expect(body.query).not.toContain("ghi chú riêng");
      return Response.json({
        results: [
          {
            url: source,
            title: "Bản Cu Vai",
            content: "Mở 08:00. Vé 50.000 đồng.",
          },
        ],
      });
    }
    expect(body.messages[0].content).toContain("Vé 50.000 đồng.");
    return Response.json({
      choices: [{ message: { content: JSON.stringify(draft) } }],
    });
  });
  vi.stubGlobal("fetch", fetcher);
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await generate(
      "generate",
      { brief: "ghi chú riêng" },
      AiDraftSchema,
      () => {},
      Date.now() + 30000,
      "Trạm Tấu",
    );
    expect(result.sources).toEqual([source]);
    expect(result.fallbackUsed).toBe(false);
  }
  expect(
    fetcher.mock.calls.filter(
      ([url]) => url === "https://api.tavily.com/search",
    ),
  ).toHaveLength(2);
});

test("Groq still generates a draft when Tavily quota is exhausted", async () => {
  vi.stubEnv("ENABLE_GEMINI_SEARCH", "false");
  vi.stubEnv("TAVILY_API_KEY", "fixture");
  vi.stubEnv("GROQ_API_KEY", "fixture");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "https://api.tavily.com/search"
        ? new Response(null, { status: 429 })
        : Response.json({
            choices: [{ message: { content: JSON.stringify(draft) } }],
          }),
    ),
  );
  const result = await generate(
    "generate",
    {},
    AiDraftSchema,
    () => {},
    Date.now() + 30000,
    "Hà Nội",
  );
  expect(result.sources).toEqual([]);
  expect(result.fallbackUsed).toBe(true);
});
