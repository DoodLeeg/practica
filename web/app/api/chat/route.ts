import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";

import { SYSTEM_PROMPT } from "@/lib/constants";
import { chatModel, describeModelError } from "@/lib/llm";
import { describeMcpError, openMcp } from "@/lib/mcp";

export const maxDuration = 60;

const MAX_STEPS = 8;
const MAX_HISTORY = 30;

interface ChatBody {
  messages?: unknown;
}

export async function POST(request: Request) {
  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return Response.json({ error: "Некорректный JSON в запросе." }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return Response.json({ error: "В запросе нет сообщений." }, { status: 400 });
  }

  const messages = (body.messages as UIMessage[]).slice(-MAX_HISTORY);

  let client: Awaited<ReturnType<typeof openMcp>> | null = null;
  let closed = false;
  const closeClient = async () => {
    if (!client || closed) return;
    closed = true;
    await client.close().catch(() => undefined);
  };

  try {
    client = await openMcp();
    const tools = await client.tools();

    const result = streamText({
      model: chatModel(),
      system: SYSTEM_PROMPT,
      messages: await convertToModelMessages(messages),
      tools,
      stopWhen: stepCountIs(MAX_STEPS),
      // Необратимый инструмент выполняется только после решения человека.
      toolApproval: { cancel_trip: "user-approval" },
      abortSignal: request.signal,
      temperature: 0.2,
      onFinish: closeClient,
      onAbort: closeClient,
      onError: () => {
        void closeClient();
      },
    });

    return result.toUIMessageStreamResponse({
      sendReasoning: false,
      onError: (error) => {
        const text = describeModelError(error);
        console.error("chat stream error:", error);
        return text;
      },
    });
  } catch (error) {
    await closeClient();
    console.error("chat route error:", error);
    const status = 503;
    const message =
      error instanceof Error && error.name === "McpConfigError"
        ? describeMcpError(error)
        : describeMcpError(error);
    return Response.json({ error: message }, { status });
  }
}
