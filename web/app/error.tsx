"use client";

import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Что-то пошло не так</h1>
      <p className="text-sm text-slate-600">
        Страница не загрузилась. Чаще всего причина — недоступный MCP-сервер или
        остановленная Ollama.
      </p>
      <pre className="overflow-x-auto rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
        {error.message}
      </pre>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          Повторить
        </button>
        <Link
          href="/"
          className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
        >
          На главную
        </Link>
      </div>
    </div>
  );
}
