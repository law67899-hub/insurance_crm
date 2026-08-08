import { ENV } from "./env";

export type Role = "system" | "user" | "assistant" | "tool" | "function";

export type TextContent = {
  type: "text";
  text: string;
};

export type ImageContent = {
  type: "image_url";
  image_url: {
    url: string;
    detail?: "auto" | "low" | "high";
  };
};

export type FileContent = {
  type: "file_url";
  file_url: {
    url: string;
    mime_type?: "audio/mpeg" | "audio/wav" | "application/pdf" | "audio/mp4" | "video/mp4" ;
  };
};

export type MessageContent = string | TextContent | ImageContent | FileContent;

export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type Tool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export type ToolChoicePrimitive = "none" | "auto" | "required";
export type ToolChoiceByName = { name: string };
export type ToolChoiceExplicit = {
  type: "function";
  function: {
    name: string;
  };
};

export type ToolChoice =
  | ToolChoicePrimitive
  | ToolChoiceByName
  | ToolChoiceExplicit;

export type InvokeParams = {
  messages: Message[];
  tools?: Tool[];
  toolChoice?: ToolChoice;
  tool_choice?: ToolChoice;
  maxTokens?: number;
  max_tokens?: number;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type InvokeResult = {
  id: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: Role;
      content: string | Array<TextContent | ImageContent | FileContent>;
      tool_calls?: ToolCall[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export type JsonSchema = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

export type OutputSchema = JsonSchema;

export type ResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: JsonSchema };

const ensureArray = (
  value: MessageContent | MessageContent[]
): MessageContent[] => (Array.isArray(value) ? value : [value]);

const normalizeContentPart = (
  part: MessageContent
): TextContent | ImageContent | FileContent => {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }

  if (part.type === "text") {
    return part;
  }

  if (part.type === "image_url") {
    return part;
  }

  if (part.type === "file_url") {
    return part;
  }

  throw new Error("Unsupported message content part");
};

const normalizeMessage = (message: Message) => {
  const { role, name, tool_call_id } = message;

  if (role === "tool" || role === "function") {
    const content = ensureArray(message.content)
      .map(part => (typeof part === "string" ? part : JSON.stringify(part)))
      .join("\n");

    return {
      role,
      name,
      tool_call_id,
      content,
    };
  }

  const contentParts = ensureArray(message.content).map(normalizeContentPart);

  // If there's only text content, collapse to a single string for compatibility
  if (contentParts.length === 1 && contentParts[0].type === "text") {
    return {
      role,
      name,
      content: contentParts[0].text,
    };
  }

  return {
    role,
    name,
    content: contentParts,
  };
};

const normalizeToolChoice = (
  toolChoice: ToolChoice | undefined,
  tools: Tool[] | undefined
): "none" | "auto" | ToolChoiceExplicit | undefined => {
  if (!toolChoice) return undefined;

  if (toolChoice === "none" || toolChoice === "auto") {
    return toolChoice;
  }

  if (toolChoice === "required") {
    if (!tools || tools.length === 0) {
      throw new Error(
        "tool_choice 'required' was provided but no tools were configured"
      );
    }

    if (tools.length > 1) {
      throw new Error(
        "tool_choice 'required' needs a single tool or specify the tool name explicitly"
      );
    }

    return {
      type: "function",
      function: { name: tools[0].function.name },
    };
  }

  if ("name" in toolChoice) {
    return {
      type: "function",
      function: { name: toolChoice.name },
    };
  }

  return toolChoice;
};

const resolveForgeApiUrl = () =>
  ENV.forgeApiUrl && ENV.forgeApiUrl.trim().length > 0
    ? `${ENV.forgeApiUrl.replace(/\/$/, "")}/v1/chat/completions`
    : "https://forge.manus.im/v1/chat/completions";

const assertForgeApiKey = () => {
  if (!ENV.forgeApiKey) {
    throw new Error("BUILT_IN_FORGE_API_KEY is not configured");
  }
};

const normalizeResponseFormat = ({
  responseFormat,
  response_format,
  outputSchema,
  output_schema,
}: {
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
}):
  | { type: "json_schema"; json_schema: JsonSchema }
  | { type: "text" }
  | { type: "json_object" }
  | undefined => {
  const explicitFormat = responseFormat || response_format;
  if (explicitFormat) {
    if (
      explicitFormat.type === "json_schema" &&
      !explicitFormat.json_schema?.schema
    ) {
      throw new Error(
        "responseFormat json_schema requires a defined schema object"
      );
    }
    return explicitFormat;
  }

  const schema = outputSchema || output_schema;
  if (!schema) return undefined;

  if (!schema.name || !schema.schema) {
    throw new Error("outputSchema requires both name and schema");
  }

  return {
    type: "json_schema",
    json_schema: {
      name: schema.name,
      schema: schema.schema,
      ...(typeof schema.strict === "boolean" ? { strict: schema.strict } : {}),
    },
  };
};

const toResponsesContent = (content: MessageContent | MessageContent[]) => {
  const parts = ensureArray(content);
  if (parts.length === 1 && typeof parts[0] === "string") {
    return parts[0];
  }

  const normalized = parts.map(part => {
    if (typeof part === "string") {
      return { type: "input_text", text: part };
    }

    if (part.type === "text") {
      return { type: "input_text", text: part.text };
    }

    if (part.type === "image_url") {
      return {
        type: "input_image",
        image_url: part.image_url.url,
        ...(part.image_url.detail ? { detail: part.image_url.detail } : {}),
      };
    }

    return {
      type: "input_file",
      file_url: part.file_url.url,
    };
  });

  return normalized;
};

const toResponsesInput = (message: Message): Record<string, unknown> => {
  if (message.role === "tool" || message.role === "function") {
    const output = ensureArray(message.content)
      .map(part => (typeof part === "string" ? part : JSON.stringify(part)))
      .join("\n");

    return {
      type: "function_call_output",
      call_id: message.tool_call_id || message.name || "tool_call",
      output,
    };
  }

  return {
    role: message.role === "system" ? "developer" : message.role,
    content: toResponsesContent(message.content),
    ...(message.name ? { name: message.name } : {}),
  };
};

const toResponsesTool = (tool: Tool): Record<string, unknown> => ({
  type: "function",
  name: tool.function.name,
  ...(tool.function.description
    ? { description: tool.function.description }
    : {}),
  parameters: tool.function.parameters ?? {},
});

const toResponsesToolChoice = (
  toolChoice: ToolChoice | undefined,
  tools: Tool[] | undefined
): string | Record<string, string> | undefined => {
  if (!toolChoice) return undefined;
  if (toolChoice === "none" || toolChoice === "auto" || toolChoice === "required") {
    return toolChoice;
  }

  if ("name" in toolChoice) {
    return { type: "function", name: toolChoice.name };
  }

  if (toolChoice.type === "function") {
    return { type: "function", name: toolChoice.function.name };
  }

  const normalized = normalizeToolChoice(toolChoice, tools);
  if (normalized && typeof normalized === "object" && "function" in normalized) {
    return { type: "function", name: normalized.function.name };
  }

  return normalized;
};

const toResponsesText = (
  responseFormat:
    | { type: "json_schema"; json_schema: JsonSchema }
    | { type: "text" }
    | { type: "json_object" }
    | undefined
) => {
  if (!responseFormat || responseFormat.type === "text") return undefined;
  if (responseFormat.type === "json_object") {
    return { format: { type: "json_object" } };
  }

  return {
    format: {
      type: "json_schema",
      name: responseFormat.json_schema.name,
      schema: responseFormat.json_schema.schema,
      ...(typeof responseFormat.json_schema.strict === "boolean"
        ? { strict: responseFormat.json_schema.strict }
        : {}),
    },
  };
};

type OpenAIResponsePayload = {
  id?: string;
  model?: string;
  created_at?: number;
  status?: string;
  output?: Array<Record<string, unknown>>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
};

const toInvokeResult = (payload: OpenAIResponsePayload): InvokeResult => {
  const outputItems = Array.isArray(payload.output) ? payload.output : [];
  const text = outputItems
    .filter(item => item.type === "message")
    .flatMap(item => (Array.isArray(item.content) ? item.content : []))
    .filter(item => item && typeof item === "object" && item.type === "output_text")
    .map(item =>
      item && typeof item === "object" && typeof item.text === "string"
        ? item.text
        : ""
    )
    .join("");

  const toolCalls = outputItems
    .filter(item => item.type === "function_call")
    .map((item, index) => ({
      id: String(item.call_id ?? item.id ?? `call_${index}`),
      type: "function" as const,
      function: {
        name: String(item.name ?? "unknown"),
        arguments:
          typeof item.arguments === "string"
            ? item.arguments
            : JSON.stringify(item.arguments ?? {}),
      },
    }));

  return {
    id: payload.id ?? `openai-${Date.now()}`,
    created: payload.created_at ?? Math.floor(Date.now() / 1000),
    model: payload.model ?? ENV.openaiModel,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: text,
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
        },
        finish_reason:
          toolCalls.length > 0
            ? "tool_calls"
            : payload.status === "completed"
              ? "stop"
              : null,
      },
    ],
    ...(payload.usage
      ? {
          usage: {
            prompt_tokens: payload.usage.input_tokens ?? 0,
            completion_tokens: payload.usage.output_tokens ?? 0,
            total_tokens: payload.usage.total_tokens ?? 0,
          },
        }
      : {}),
  };
};

const assertOpenAIKey = () => {
  if (!ENV.openaiApiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
};

const invokeOpenAILLM = async (params: InvokeParams): Promise<InvokeResult> => {
  assertOpenAIKey();

  const normalizedResponseFormat = normalizeResponseFormat(params);
  const normalizedToolChoice = toResponsesToolChoice(
    params.toolChoice || params.tool_choice,
    params.tools
  );
  const requestedMaxTokens = params.maxTokens ?? params.max_tokens;
  const maxOutputTokens = Math.min(
    requestedMaxTokens && requestedMaxTokens > 0
      ? requestedMaxTokens
      : ENV.openaiMaxOutputTokens,
    ENV.openaiMaxOutputTokens
  );

  const payload: Record<string, unknown> = {
    model: ENV.openaiModel,
    input: params.messages.map(toResponsesInput),
    max_output_tokens: maxOutputTokens,
    ...(ENV.openaiReasoningEffort
      ? { reasoning: { effort: ENV.openaiReasoningEffort } }
      : {}),
    ...(params.tools && params.tools.length > 0
      ? { tools: params.tools.map(toResponsesTool) }
      : {}),
    ...(normalizedToolChoice ? { tool_choice: normalizedToolChoice } : {}),
    ...(toResponsesText(normalizedResponseFormat)
      ? { text: toResponsesText(normalizedResponseFormat) }
      : {}),
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ENV.openaiTimeoutMs);

  try {
    const response = await fetch(`${ENV.openaiBaseUrl}/responses`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${ENV.openaiApiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = (await response.text()).slice(0, 4_000);
      throw new Error(
        `OpenAI Responses request failed: ${response.status} ${response.statusText} ${errorText}`
      );
    }

    return toInvokeResult((await response.json()) as OpenAIResponsePayload);
  } finally {
    clearTimeout(timeout);
  }
};

const invokeForgeLLM = async (params: InvokeParams): Promise<InvokeResult> => {
  assertForgeApiKey();

  const {
    messages,
    tools,
    toolChoice,
    tool_choice,
    maxTokens,
    max_tokens,
    outputSchema,
    output_schema,
    responseFormat,
    response_format,
  } = params;

  const payload: Record<string, unknown> = {
    model: "gemini-2.5-flash",
    messages: messages.map(normalizeMessage),
  };

  if (tools && tools.length > 0) {
    payload.tools = tools;
  }

  const normalizedToolChoice = normalizeToolChoice(
    toolChoice || tool_choice,
    tools
  );
  if (normalizedToolChoice) {
    payload.tool_choice = normalizedToolChoice;
  }

  payload.max_tokens = maxTokens ?? max_tokens ?? 32768;

  const normalizedResponseFormat = normalizeResponseFormat({
    responseFormat,
    response_format,
    outputSchema,
    output_schema,
  });

  if (normalizedResponseFormat) {
    payload.response_format = normalizedResponseFormat;
  }

  const response = await fetch(resolveForgeApiUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${ENV.forgeApiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `LLM invoke failed: ${response.status} ${response.statusText} – ${errorText}`
    );
  }

  return (await response.json()) as InvokeResult;
};

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  if (ENV.aiProvider === "openai") {
    return invokeOpenAILLM(params);
  }

  if (ENV.aiProvider === "forge" || ENV.aiProvider === "manus") {
    return invokeForgeLLM(params);
  }

  throw new Error(`Unsupported AI_PROVIDER: ${ENV.aiProvider}`);
}
