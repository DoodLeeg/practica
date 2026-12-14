import Link from "next/link";
import { connection } from "next/server";

import { ServerUnavailable } from "@/components/server-unavailable";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatMoney } from "@/lib/constants";
import { describeMcpError } from "@/lib/mcp";
import { getTrips } from "@/lib/mcp-data";
import type { TripsResource } from "@/types";

export default async function TripsPage() {
  await connection();

  let data: TripsResource | null = null;
  let error = "";
  try {
    data = await getTrips();
  } catch (cause) {
    error = describeMcpError(cause);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Командировки</h1>
          <p className="mt-1 text-sm text-slate-600">
            {data ? `Записей: ${data.count}` : "Список загружается с MCP-сервера"}
          </p>
        </div>
        <Link
          href="/trips/new"
          className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          Новая заявка
        </Link>
      </div>

      {error ? (
        <ServerUnavailable message={error} retryHref="/trips" />
      ) : !data || data.trips.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Командировок нет.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">№</th>
                <th className="px-4 py-2 font-medium">Сотрудник</th>
                <th className="px-4 py-2 font-medium">Направление</th>
                <th className="px-4 py-2 font-medium">Цель</th>
                <th className="px-4 py-2 font-medium">Даты</th>
                <th className="px-4 py-2 font-medium">Статус</th>
                <th className="px-4 py-2 font-medium">Аванс</th>
              </tr>
            </thead>
            <tbody>
              {data.trips.map((trip) => (
                <tr key={trip.id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-3">
                    <Link
                      href={`/trips/${trip.id}`}
                      className="font-medium text-sky-700 hover:underline"
                    >
                      №{trip.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{trip.employee_name}</p>
                    <p className="text-xs text-slate-500">{trip.employee_position}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{trip.city}</p>
                    <p className="text-xs text-slate-500">{trip.country}</p>
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="line-clamp-2 text-slate-700">{trip.purpose}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatDate(trip.start_date)} — {formatDate(trip.end_date)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={trip.status} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatMoney(trip.advance_rub)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
