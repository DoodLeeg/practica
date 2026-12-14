"use client";

import { useChat } from "@ai-sdk/react";
import {
  lastAssistantMessageIsCompleteWithApprovalResponses,
  type UIMessage,
} from "ai";
import { useEffect, useRef, useState } from "react";

import { loadPromptAction } from "@/lib/actions";
import type { PromptInfo } from "@/types";

interface ToolPartView {
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  approvalId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asToolPart(part: UIMessage["parts"][number]): ToolPartView | null {
  if (part.type === "dynamic-tool") {
    return {
      toolName: part.toolName,
      state: part.state,
      input: part.input,
      output: "output" in part ? part.output : undefined,
      errorText: "errorText" in part ? part.errorText : undefined,
      approvalId: part.approval?.id,
    };
  }
  if (part.type.startsWith("tool-")) {
    // Статический инструмент описывается теми же полями, что dynamic-tool.
    const staticPart = part as unknown as {
      state: string;
      input?: unknown;
      output?: unknown;
      errorText?: string;
      approval?: { id?: string };
    };
    return {
      toolName: part.type.slice("tool-".length),
      state: staticPart.state,
      input: staticPart.input,
      output: staticPart.output,
      errorText: staticPart.errorText,
      approvalId: staticPart.approval?.id,
    };
  }
  return null;
}

function toolResult(output: unknown): { text: string; isError: boolean } {
  if (typeof output === "string") {
    return { text: output, isError: false };
  }
  if (isRecord(output)) {
    const isError = output.isError === true;
    if (Array.isArray(output.content)) {
      const texts: string[] = [];
      for (const item of output.content) {
        if (isRecord(item) && item.type === "text" && typeof item.text === "string") {
          texts.push(item.text);
        }
      }
      if (texts.length > 0) {
        return { text: texts.join("\n"), isError };
      }
    }
    if (output.structuredContent !== undefined) {
      return { text: JSON.stringify(output.structuredContent, null, 2), isError };
    }
  }
  if (output === undefined || output === null) {
    return { text: "Инструмент не вернул результат.", isError: false };
  }
  try {
    return { text: JSON.stringify(output, null, 2), isError: false };
  } catch {
    return { text: String(output), isError: false };
  }
}

const STATE_LABEL: Record<string, string> = {
  "input-streaming": "Готовит аргументы…",
  "input-available": "Вызывает инструмент…",
  "approval-requested": "Ждёт подтверждения",
  "approval-responded": "Решение принято",
  "output-available": "Готово",
  "output-error": "Ошибка",
  "output-denied": "Отклонено",
};

function ToolCall({
  part,
  onDecision,
}: {
  part: ToolPartView;
  onDecision: (id: string, approved: boolean) => void;
}) {
  const result = part.state === "output-available" ? toolResult(part.output) : null;
  const failed = part.state === "output-error" || result?.isError === true;

  return (
    <div
      className={`mt-3 rounded-lg border p-3 text-sm ${
        failed ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-slate-50"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-semibold text-slate-900">{part.toolName}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${
            failed
              ? "bg-rose-200 text-rose-900"
              : part.state === "approval-requested"
                ? "bg-amber-200 text-amber-900"
                : "bg-slate-200 text-slate-700"
          }`}
        >
          {STATE_LABEL[part.state] ?? part.state}
        </span>
      </div>

      {part.input !== undefined ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-slate-500">Аргументы</p>
          <pre className="mt-1 overflow-x-auto rounded bg-white p-2 text-xs text-slate-800">
            {JSON.stringify(part.input, null, 2)}
          </pre>
        </div>
      ) : null}

      {result ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-slate-500">
            {result.isError ? "Отказ инструмента" : "Результат"}
          </p>
          <pre
            className={`mt-1 whitespace-pre-wrap break-words rounded p-2 text-xs ${
              result.isError ? "bg-rose-100 text-rose-900" : "bg-white text-slate-800"
            }`}
          >
            {result.text}
          </pre>
        </div>
      ) : null}

      {part.state === "output-error" ? (
        <p className="mt-2 rounded bg-rose-100 p-2 text-xs text-rose-900">
          {part.errorText ?? "Инструмент завершился ошибкой."}
        </p>
      ) : null}

      {part.state === "output-denied" ? (
        <p className="mt-2 rounded bg-slate-200 p-2 text-xs text-slate-700">
          Человек отклонил выполнение операции. Изменения не внесены.
        </p>
      ) : null}

      {part.state === "approval-requested" && part.approvalId ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onDecision(part.approvalId as string, true)}
            className="min-h-10 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
          >
            Выполнить
          </button>
          <button
            type="button"
            onClick={() => onDecision(part.approvalId as string, false)}
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            Отменить
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function Chat({ prompts }: { prompts: PromptInfo[] }) {
  const { messages, sendMessage, status, error, clearError, addToolApprovalResponse } = useChat({
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  const [input, setInput] = useState("");
  const [selectedPrompt, setSelectedPrompt] = useState<PromptInfo | null>(null);
  const [promptArgs, setPromptArgs] = useState<Record<string, string>>({});
  const [promptError, setPromptError] = useState("");
  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    void sendMessage({ text });
    setInput("");
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function sendSelectedPrompt() {
    if (!selectedPrompt || busy || loadingPrompt) return;
    const missing = (selectedPrompt.arguments ?? []).filter(
      (argument) => !(promptArgs[argument.name] ?? "").trim(),
    );
    if (missing.length > 0) {
      setPromptError(`Заполните аргумент: ${missing.map((item) => item.name).join(", ")}.`);
      return;
    }
    setLoadingPrompt(true);
    setPromptError("");
    const result = await loadPromptAction(selectedPrompt.name, promptArgs);
    setLoadingPrompt(false);
    if (!result.ok) {
      setPromptError(result.text);
      return;
    }
    void sendMessage({ text: result.text });
    setSelectedPrompt(null);
    setPromptArgs({});
  }

  return (
    <div className="flex h-[72vh] min-h-[480px] flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            <p className="font-medium text-slate-800">Чем помочь?</p>
            <p className="mt-2">
              Например: «Найди командировку Петровой», «Рассчитай авансовый отчёт по
              командировке №1» или «Отмени командировку №5, причина — поездка не состоится».
            </p>
            <p className="mt-2">
              Ассистент вызывает инструменты MCP-сервера, поэтому вы увидите в ленте,
              что именно он сделал.
            </p>
          </div>
        ) : null}

        {messages.map((message) => (
          <div
            key={message.id}
            className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
          >
            <div
              className={`max-w-[95%] rounded-xl px-4 py-3 text-sm ${
                message.role === "user"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-900"
              }`}
            >
              {message.parts.map((part, index) => {
                if (part.type === "text") {
                  return (
                    <p key={`${message.id}-${index}`} className="whitespace-pre-wrap break-words">
                      {part.text}
                    </p>
                  );
                }
                const toolPart = asToolPart(part);
                if (toolPart) {
                  return (
                    <ToolCall
                      key={`${message.id}-${index}`}
                      part={toolPart}
                      onDecision={(id, approved) => {
                        void addToolApprovalResponse({ id, approved });
                      }}
                    />
                  );
                }
                return null;
              })}
            </div>
          </div>
        ))}

        {busy ? (
          <div className="flex items-center gap-2 text-sm text-slate-500" role="status">
            <span className="h-3 w-3 animate-pulse rounded-full bg-sky-500" />
            {status === "submitted" ? "Модель думает…" : "Модель отвечает…"}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
            <p>Не удалось получить ответ: {error.message}</p>
            <button
              type="button"
              onClick={clearError}
              className="mt-2 rounded border border-rose-300 px-3 py-1 text-xs hover:bg-rose-100"
            >
              Скрыть
            </button>
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>

      <div className="border-t border-slate-200 p-3">
        {prompts.length > 0 ? (
          <div className="mb-3">
            <p className="mb-1 text-xs font-medium text-slate-500">Промпты сервера</p>
            <div className="flex flex-wrap gap-2">
              {prompts.map((prompt) => (
                <button
                  key={prompt.name}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSelectedPrompt(selectedPrompt?.name === prompt.name ? null : prompt);
                    setPromptArgs({});
                    setPromptError("");
                  }}
                  title={prompt.description ?? undefined}
                  className={`rounded-full border px-3 py-1 text-xs transition disabled:opacity-50 ${
                    selectedPrompt?.name === prompt.name
                      ? "border-sky-500 bg-sky-50 text-sky-900"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {prompt.title ?? prompt.name}
                </button>
              ))}
            </div>

            {selectedPrompt ? (
              <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50 p-3">
                <p className="text-xs text-slate-700">
                  {selectedPrompt.description ?? "Промпт сервера"}
                </p>
                {(selectedPrompt.arguments ?? []).map((argument) => (
                  <label key={argument.name} className="mt-2 block text-xs text-slate-700">
                    {argument.name}
                    {argument.description ? ` — ${argument.description}` : ""}
                    <input
                      type="text"
                      value={promptArgs[argument.name] ?? ""}
                      onChange={(event) =>
                        setPromptArgs((previous) => ({
                          ...previous,
                          [argument.name]: event.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      placeholder="Например, 1"
                    />
                  </label>
                ))}
                {promptError ? (
                  <p role="alert" className="mt-2 text-xs text-rose-700">
                    {promptError}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => void sendSelectedPrompt()}
                  disabled={busy || loadingPrompt}
                  className="mt-3 min-h-9 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-60"
                >
                  {loadingPrompt ? "Загружаю…" : "Отправить промпт"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            disabled={busy}
            placeholder="Спросите про командировку… (Enter — отправить, Shift+Enter — перенос строки)"
            className="min-h-11 flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200 disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={busy || input.trim().length === 0}
            className="min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Подождите…" : "Отправить"}
          </button>
        </form>
      </div>
    </div>
  );
}
