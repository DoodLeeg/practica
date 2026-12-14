import "server-only";

import { createMCPClient, type CallToolResult, type MCPClient } from "@ai-sdk/mcp";

export class McpConfigError extends Error {}
export class McpUnavailableError extends Error {}

export interface ToolOutcome {
  ok: boolean;
  text: string;
}

export interface McpStatus {
  ok: boolean;
  message: string;
  tools: number;
  resources: number;
  prompts: number;
}

function readEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new McpConfigError(
      `Не задана переменная окружения ${name}. Добавьте её в файл web/.env.local по образцу .env.example.`,
    );
  }
  return value;
}

function statusCodeOf(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const value = (error as { statusCode?: unknown }).statusCode;
    return typeof value === "number" ? value : undefined;
  }
  return undefined;
}

/** Понятный текст ошибки без токена и внутренних деталей. */
export function describeMcpError(error: unknown): string {
  if (error instanceof McpConfigError || error instanceof McpUnavailableError) {
    return error.message;
  }

  const statusCode = statusCodeOf(error);
  if (statusCode === 401 || statusCode === 403) {
    return "MCP-сервер отклонил токен доступа. Проверьте MCP_TOKEN в web/.env.local и mcp-server/.env.";
  }
  if (statusCode !== undefined) {
    return `MCP-сервер ответил ошибкой HTTP ${statusCode}. Проверьте его журнал.`;
  }

  const raw = error instanceof Error ? error.message : String(error);
  // Сервер уже пишет отказы по-русски для человека — показываем их как есть.
  if (/[А-Яа-яЁё]/.test(raw)) {
    return raw;
  }
  return (
    "MCP-сервер недоступен. Убедитесь, что он запущен " +
    `(${process.env.MCP_URL ?? "http://127.0.0.1:8000/mcp"}), и повторите попытку.`
  );
}

/** Открыть соединение с MCP-сервером. Одно соединение — один запрос. */
export async function openMcp(): Promise<MCPClient> {
  const url = readEnv("MCP_URL");
  const token = readEnv("MCP_TOKEN");

  try {
    return await createMCPClient({
      transport: {
        type: "http",
        url,
        headers: { Authorization: `Bearer ${token}` },
      },
    });
  } catch (error) {
    throw new McpUnavailableError(describeMcpError(error));
  }
}

/** Выполнить работу с сервером и гарантированно закрыть соединение. */
export async function withMcp<T>(handler: (client: MCPClient) => Promise<T>): Promise<T> {
  const client = await openMcp();
  try {
    return await handler(client);
  } catch (error) {
    throw new McpUnavailableError(describeMcpError(error));
  } finally {
    await client.close().catch(() => undefined);
  }
}

/** Текст из результата вызова инструмента MCP. */
export function toolResultText(result: CallToolResult): string {
  const parts: string[] = [];
  const content: unknown = result.content;
  if (Array.isArray(content)) {
    for (const item of content) {
      if (
        typeof item === "object" &&
        item !== null &&
        "type" in item &&
        item.type === "text" &&
        "text" in item &&
        typeof item.text === "string"
      ) {
        parts.push(item.text);
      }
    }
  }
  if (parts.length > 0) {
    return parts.join("\n");
  }
  if (result.structuredContent !== undefined) {
    try {
      return JSON.stringify(result.structuredContent, null, 2);
    } catch {
      return String(result.structuredContent);
    }
  }
  return "Инструмент не вернул текстовый результат.";
}

export async function callMcpTool(
  name: string,
  args: Record<string, unknown>,
): Promise<ToolOutcome> {
  return withMcp(async (client) => {
    const result = await client.callTool({ name, arguments: args });
    return { ok: result.isError !== true, text: toolResultText(result) };
  });
}

/** Прочитать ресурс MCP и разобрать его JSON. */
export async function readJsonResource<T>(uri: string): Promise<T> {
  return withMcp(async (client) => {
    const result = await client.readResource({ uri });
    const first = result.contents[0];
    if (!first || !("text" in first) || typeof first.text !== "string") {
      throw new McpUnavailableError(`Ресурс ${uri} не вернул текстовые данные.`);
    }
    try {
      return JSON.parse(first.text) as T;
    } catch {
      throw new McpUnavailableError(`Ресурс ${uri} вернул некорректный JSON.`);
    }
  });
}

/** Состояние подключения к серверу и количество примитивов. */
export async function checkMcp(): Promise<McpStatus> {
  try {
    return await withMcp(async (client) => {
      const [tools, resources, prompts] = await Promise.all([
        client.listTools(),
        client.listResources(),
        client.experimental_listPrompts(),
      ]);
      return {
        ok: true,
        message: `Подключение установлено: ${client.serverInfo.title ?? client.serverInfo.name}.`,
        tools: tools.tools.length,
        resources: resources.resources.length,
        prompts: prompts.prompts.length,
      };
    });
  } catch (error) {
    return {
      ok: false,
      message: describeMcpError(error),
      tools: 0,
      resources: 0,
      prompts: 0,
    };
  }
}
