import { connection } from "next/server";

import { ServerUnavailable } from "@/components/server-unavailable";
import { formatMoney } from "@/lib/constants";
import { describeMcpError } from "@/lib/mcp";
import { getDestinations, getEmployees, getNorms } from "@/lib/mcp-data";
import type { DestinationsResource, EmployeesResource, NormsResource } from "@/types";

export default async function ReferencePage() {
  await connection();

  let employees: EmployeesResource | null = null;
  let destinations: DestinationsResource | null = null;
  let norms: NormsResource | null = null;
  let error = "";
  try {
    [employees, destinations, norms] = await Promise.all([
      getEmployees(),
      getDestinations(),
      getNorms(),
    ]);
  } catch (cause) {
    error = describeMcpError(cause);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Справочники</h1>
        <p className="mt-1 text-sm text-slate-600">
          Данные читаются из ресурсов MCP <code>employees://list</code>,{" "}
          <code>destinations://list</code> и <code>per-diem://norms</code>.
        </p>
      </div>

      {error || !employees || !destinations || !norms ? (
        <ServerUnavailable message={error || "Справочники недоступны."} retryHref="/reference" />
      ) : (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Сотрудники</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">ФИО</th>
                    <th className="py-2 pr-4 font-medium">Должность</th>
                    <th className="py-2 font-medium">Подразделение</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.employees.map((employee) => (
                    <tr key={employee.id} className="border-t border-slate-100">
                      <td className="py-2 pr-4">{employee.full_name}</td>
                      <td className="py-2 pr-4">{employee.position}</td>
                      <td className="py-2">{employee.department}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Направления и ставки</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Город</th>
                    <th className="py-2 pr-4 font-medium">Страна</th>
                    <th className="py-2 pr-4 font-medium">Валюта</th>
                    <th className="py-2 pr-4 font-medium">Ставка, сутки</th>
                    <th className="py-2 font-medium">Транспорт</th>
                  </tr>
                </thead>
                <tbody>
                  {destinations.destinations.map((destination) => (
                    <tr key={destination.id} className="border-t border-slate-100 align-top">
                      <td className="py-2 pr-4">{destination.city}</td>
                      <td className="py-2 pr-4">{destination.country}</td>
                      <td className="py-2 pr-4">{destination.currency}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {formatMoney(destination.daily_rate, destination.currency)}
                      </td>
                      <td className="py-2 text-slate-700">{destination.transport_hint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Нормы суточных</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Категория</th>
                    <th className="py-2 pr-4 font-medium">Ставка, ₽/сутки</th>
                    <th className="py-2 font-medium">Примечание</th>
                  </tr>
                </thead>
                <tbody>
                  {norms.norms.map((norm) => (
                    <tr key={norm.id} className="border-t border-slate-100">
                      <td className="py-2 pr-4">{norm.category}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {formatMoney(norm.daily_rate_rub)}
                      </td>
                      <td className="py-2 text-slate-700">{norm.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
