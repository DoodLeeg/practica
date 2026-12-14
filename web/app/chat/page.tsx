import { connection } from "next/server";

import { Chat } from "@/components/chat";
import { describeMcpError } from "@/lib/mcp";
import { getPrompts } from "@/lib/mcp-data";
import type { PromptInfo } from "@/types";

export default async function ChatPage() {
  await connection();

  let prompts: PromptInfo[] = [];
  let warning = "";
  try {
    prompts = await getPrompts();
  } catch (error) {
    warning = describeMcpError(error);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Чат с ассистентом</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
          Локальная модель вызывает инструменты MCP-сервера. Необратимая операция
          «Отмена командировки» требует подтверждения в ленте чата. Вызовов за один
          запрос — не больше 8.
        </p>
      </div>

      {warning ? (
        <p
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          Промпты сервера недоступны: {warning} Чат можно использовать и без них.
        </p>
      ) : null}

      <Chat prompts={prompts} />
    </div>
  );
}
