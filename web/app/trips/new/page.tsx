import Link from "next/link";
import { connection } from "next/server";

import { ActionForm } from "@/components/action-form";
import { ServerUnavailable } from "@/components/server-unavailable";
import { createTripAction } from "@/lib/actions";
import { describeMcpError } from "@/lib/mcp";
import { getDestinations, getEmployees } from "@/lib/mcp-data";
import type { DestinationsResource, EmployeesResource } from "@/types";

export default async function NewTripPage() {
  await connection();

  let employees: EmployeesResource | null = null;
  let destinations: DestinationsResource | null = null;
  let error = "";
  try {
    [employees, destinations] = await Promise.all([getEmployees(), getDestinations()]);
  } catch (cause) {
    error = describeMcpError(cause);
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/trips" className="text-sm text-sky-700 hover:underline">
          ← К списку командировок
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Новая заявка</h1>
        <p className="mt-1 text-sm text-slate-600">
          Заявка создаётся через инструмент MCP <code>create_trip_request</code>.
        </p>
      </div>

      {error || !employees || !destinations ? (
        <ServerUnavailable message={error || "Справочники недоступны."} retryHref="/trips/new" />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <ActionForm
            action={createTripAction}
            submitLabel="Создать заявку"
            pendingLabel="Создаю…"
            className="max-w-2xl space-y-4"
          >
            <label className="block text-sm">
              <span className="font-medium">Сотрудник</span>
              <select
                name="employee_id"
                required
                defaultValue=""
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="" disabled>
                  Выберите сотрудника
                </option>
                {employees.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.full_name} — {employee.position}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="font-medium">Направление</span>
              <select
                name="destination_id"
                required
                defaultValue=""
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="" disabled>
                  Выберите направление
                </option>
                {destinations.destinations.map((destination) => (
                  <option key={destination.id} value={destination.id}>
                    {destination.city}, {destination.country} — {destination.daily_rate}{" "}
                    {destination.currency}/сутки
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="font-medium">Цель поездки</span>
              <textarea
                name="purpose"
                required
                rows={3}
                minLength={3}
                maxLength={500}
                placeholder="Например: переговоры с поставщиком"
                className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium">Дата начала</span>
                <input
                  type="date"
                  name="start_date"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium">Дата окончания</span>
                <input
                  type="date"
                  name="end_date"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            </div>

            <label className="block text-sm">
              <span className="font-medium">Аванс, ₽</span>
              <input
                type="number"
                name="advance_rub"
                min={0}
                max={10000000}
                step="0.01"
                defaultValue={0}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Суточные рассчитываются по ставке направления на момент создания заявки.
              </span>
            </label>
          </ActionForm>
        </div>
      )}
    </div>
  );
}
