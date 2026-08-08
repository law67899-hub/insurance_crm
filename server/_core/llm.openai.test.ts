import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const environmentKeys = [
  "AI_PROVIDER",
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "OPENAI_MODEL",
  "OPENAI_REASONING_EFFORT",
  "OPENAI_MAX_OUTPUT_TOKENS",
  "OPENAI_TIMEOUT_MS",
] as const;

describe("OpenAI Responses provider", () => {
  const originalEnvironment = Object.fromEntries(
    environmentKeys.map(key => [key, process.env[key]])
  );

  beforeEach(() => {
    process.env.AI_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_BASE_URL = "https://api.openai.com/v1";
    process.env.OPENAI_MODEL = "test-model";
    process.env.OPENAI_REASONING_EFFORT = "minimal";
    process.env.OPENAI_MAX_OUTPUT_TOKENS = "2048";
    process.env.OPENAI_TIMEOUT_MS = "5000";
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of environmentKeys) {
      const value = originalEnvironment[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("maps the existing InvokeParams contract to Responses and back", async () => {
    const responsePayload = {
      id: "resp_synthetic",
      model: "test-model",
      created_at: 1_700_000_000,
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: "synthetic answer" }],
        },
        {
          type: "function_call",
          id: "fc_synthetic",
          call_id: "call_synthetic",
          name: "lookup_client",
          arguments: '{"query":"synthetic"}',
        },
      ],
      usage: {
        input_tokens: 11,
        output_tokens: 17,
        total_tokens: 28,
      },
    };

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(responsePayload), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const { invokeLLM } = await import("./llm");
    const result = await invokeLLM({
      messages: [
        { role: "system", content: "You are a safe test assistant." },
        { role: "user", content: "Use synthetic data only." },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "lookup_client",
            description: "Look up synthetic client data.",
            parameters: {
              type: "object",
              properties: { query: { type: "string" } },
              required: ["query"],
              additionalProperties: false,
            },
          },
        },
      ],
      toolChoice: { name: "lookup_client" },
      responseFormat: {
        type: "json_schema",
        json_schema: {
          name: "synthetic_answer",
          schema: {
            type: "object",
            properties: { answer: { type: "string" } },
            required: ["answer"],
            additionalProperties: false,
          },
          strict: true,
        },
      },
      maxTokens: 128,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "https://api.openai.com/v1/responses"
    );

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(request.body)) as Record<string, any>;

    expect(request.method).toBe("POST");
    expect((request.headers as Record<string, string>).authorization).toBe(
      "Bearer test-key"
    );
    expect(body.model).toBe("test-model");
    expect(body.max_output_tokens).toBe(128);
    expect(body.reasoning).toEqual({ effort: "minimal" });
    expect(body.input).toEqual([
      { role: "developer", content: "You are a safe test assistant." },
      { role: "user", content: "Use synthetic data only." },
    ]);
    expect(body.tools).toEqual([
      {
        type: "function",
        name: "lookup_client",
        description: "Look up synthetic client data.",
        parameters: {
          type: "object",
          properties: { query: { type: "string" } },
          required: ["query"],
          additionalProperties: false,
        },
      },
    ]);
    expect(body.tool_choice).toEqual({
      type: "function",
      name: "lookup_client",
    });
    expect(body.text).toEqual({
      format: {
        type: "json_schema",
        name: "synthetic_answer",
        schema: {
          type: "object",
          properties: { answer: { type: "string" } },
          required: ["answer"],
          additionalProperties: false,
        },
        strict: true,
      },
    });

    expect(result.id).toBe("resp_synthetic");
    expect(result.choices[0]?.message.content).toBe("synthetic answer");
    expect(result.choices[0]?.message.tool_calls?.[0]).toEqual({
      id: "call_synthetic",
      type: "function",
      function: {
        name: "lookup_client",
        arguments: '{"query":"synthetic"}',
      },
    });
    expect(result.usage).toEqual({
      prompt_tokens: 11,
      completion_tokens: 17,
      total_tokens: 28,
    });
  });
});
