interface ServerUnavailableProps {
  message: string;
  retryHref?: string;
}

export function ServerUnavailable({ message, retryHref = "" }: ServerUnavailableProps) {
  return (
    <section className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
      <h2 className="text-lg font-semibold">Сервер временно недоступен</h2>
      <p className="mt-2 text-sm leading-relaxed">{message}</p>
      <p className="mt-2 text-sm">
        Запустите MCP-сервер командой{" "}
        <code className="rounded bg-amber-100 px-1.5 py-0.5">
          .venv\Scripts\python.exe mcp-server\server.py
        </code>{" "}
        и обновите страницу.
      </p>
      {retryHref ? (
        <a
          href={retryHref}
          className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-amber-400 px-4 py-2 text-sm font-medium hover:bg-amber-100"
        >
          Повторить
        </a>
      ) : null}
    </section>
  );
}
