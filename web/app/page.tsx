import Link from "next/link";
import { connection } from "next/server";

import { ServerUnavailable } from "@/components/server-unavailable";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatMoney } from "@/lib/constants";
import { checkModel, modelName } from "@/lib/llm";
import { describeMcpError } from "@/lib/mcp";
import { checkMcp } from "@/lib/mcp";
import { getTrips } from "@/lib/mcp-data";
import type { TripsResource } from "@/types";

export default async function HomePage() {
  await connection();

  const [mcp, model] = await Promise.all([checkMcp(), checkModel()]);

  let trips: TripsResource | null = null;
  let tripsError = "";
  try {
    trips = await getTrips();
  } catch (error) {
    tripsError = describeMcpError(error);
  }

  const total = trips?.count ?? 0;
  const active = trips?.trips.filter((trip) => trip.status === "active").length ?? 0;
  const pending = trips?.trips.filter((trip) => trip.status === "pending").length ?? 0;
  const recent = trips?.trips.slice(0, 5) ?? [];

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">Панель учёта командировок</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Заявки, согласование, отметки об отъезде и приезде, расходы и авансовый отчёт.
          Данные читаются и изменяются через собственный MCP-сервер; в чате те же
          операции выполняет локальная модель.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div
          className={`rounded-xl border p-4 ${
            mcp.ok ? "border-emerald-300 bg-emerald-50" : "border-rose-300 bg-rose-50"
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${mcp.ok ? "bg-emerald-600" : "bg-rose-600"}`}
            />
            <h2 className="text-sm font-semibold">MCP-сервер</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed">{mcp.message}</p>
          {mcp.ok ? (
            <p className="mt-2 text-xs text-slate-600">
              Инструментов: {mcp.tools} · ресурсов: {mcp.resources} · промптов:{" "}
              {mcp.prompts}
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-600">
              Проверьте, что сервер запущен на 127.0.0.1:8000.
            </p>
          )}
        </div>

        <div
          className={`rounded-xl border p-4 ${
            model.ok ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50"
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${model.ok ? "bg-emerald-600" : "bg-amber-500"}`}
            />
            <h2 className="text-sm font-semibold">Модель</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed">{model.message}</p>
          <p className="mt-2 text-xs text-slate-600">
            Провайдер: {model.provider} · модель: {modelName()}
          </p>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Всего командировок</p>
          <p className="mt-1 text-2xl font-semibold">{total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">В поездке</p>
          <p className="mt-1 text-2xl font-semibold">{active}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Ждут согласования</p>
          <p className="mt-1 text-2xl font-semibold">{pending}</p>
        </div>
      </section>

      <section className="flex flex-wrap gap-2">
        <Link
          href="/trips/new"
          className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          Новая заявка
        </Link>
        <Link
          href="/chat"
          className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
        >
          Открыть чат
        </Link>
        <Link
          href="/reference"
          className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
        >
          Справочники
        </Link>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Последние командировки</h2>
          <Link href="/trips" className="text-sm text-sky-700 hover:underline">
            Все командировки
          </Link>
        </div>

        {tripsError ? (
          <ServerUnavailable message={tripsError} retryHref="/" />
        ) : recent.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
            Командировок пока нет. Создайте первую заявку.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">№</th>
                  <th className="px-4 py-2 font-medium">Сотрудник</th>
                  <th className="px-4 py-2 font-medium">Направление</th>
                  <th className="px-4 py-2 font-medium">Даты</th>
                  <th className="px-4 py-2 font-medium">Статус</th>
                  <th className="px-4 py-2 font-medium">Аванс</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((trip) => (
                  <tr key={trip.id} className="border-t border-slate-100">
                    <td className="px-4 py-2">
                      <Link
                        href={`/trips/${trip.id}`}
                        className="font-medium text-sky-700 hover:underline"
                      >
                        №{trip.id}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{trip.employee_name}</td>
                    <td className="px-4 py-2">
                      {trip.city}, {trip.country}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {formatDate(trip.start_date)} — {formatDate(trip.end_date)}
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge status={trip.status} />
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {formatMoney(trip.advance_rub)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
