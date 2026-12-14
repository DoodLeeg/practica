import "server-only";

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { ollama } from "ai-sdk-ollama";

export interface ModelStatus {
  ok: boolean;
  message: string;
  model: string;
  provider: string;
}

export function modelName(): string {
  return process.env.LLM_MODEL?.trim() || "qwen3:4b-instruct";
}

export function modelProvider(): string {
  return process.env.LLM_PROVIDER?.trim() || "ollama";
}

/** Понятный текст ошибки модели без внутренних деталей и ключей. */
export function describeModelError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (/[А-Яа-яЁё]/.test(raw)) {
    return raw;
  }
  return (
    "Не удалось получить ответ от модели. Проверьте, что Ollama запущена " +
    "и модель загружена, затем повторите запрос."
  );
}

/** Модель для чата: локальная Ollama или облачный OpenAI-совместимый провайдер. */
export function chatModel() {
  if (modelProvider() === "openai-compatible") {
    const provider = createOpenAICompatible({
      name: "llm",
      baseURL: process.env.LLM_BASE_URL ?? "https://llm.api.cloud.yandex.net/v1",
      apiKey: process.env.LLM_API_KEY,
    });
    return provider.chatModel(modelName());
  }
  return ollama(modelName());
}

interface OllamaTag {
  name?: string;
  model?: string;
}

interface OllamaTagsResponse {
  models?: OllamaTag[];
}

function ollamaBaseUrl(): string {
  return (process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434").replace(/\/+$/, "");
}

/** Проверка доступности модели для главной страницы. */
export async function checkModel(): Promise<ModelStatus> {
  const provider = modelProvider();
  const model = modelName();

  if (provider === "openai-compatible") {
    return {
      ok: true,
      message: `Настроена облачная модель ${model}. Доступность проверится при первом запросе в чат.`,
      model,
      provider,
    };
  }

  try {
    const response = await fetch(`${ollamaBaseUrl()}/api/tags`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      return {
        ok: false,
        message: `Ollama ответила ошибкой HTTP ${response.status}. Проверьте, что сервис запущен.`,
        model,
        provider,
      };
    }
    const data = (await response.json()) as OllamaTagsResponse;
    const names = (data.models ?? []).flatMap((item) =>
      [item.name, item.model].filter((value): value is string => Boolean(value)),
    );
    if (!names.includes(model)) {
      return {
        ok: false,
        message: `Модель ${model} не загружена. Выполните команду: ollama pull ${model}.`,
        model,
        provider,
      };
    }
    return {
      ok: true,
      message: `Ollama запущена, модель ${model} загружена.`,
      model,
      provider,
    };
  } catch {
    return {
      ok: false,
      message:
        "Ollama не запущена или недоступна на " +
        `${ollamaBaseUrl()}. Запустите Ollama и повторите проверку.`,
      model,
      provider,
    };
  }
}
