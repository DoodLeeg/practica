import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { ActionForm } from "@/components/action-form";
import { ReviewForm } from "@/components/review-form";
import { ServerUnavailable } from "@/components/server-unavailable";
import { StatusBadge } from "@/components/status-badge";
import {
  EXPENSE_LABEL,
  formatDate,
  formatDateTime,
  formatMoney,
  tripDays,
} from "@/lib/constants";
import {
  addExpenseAction,
  cancelTripAction,
  checkpointAction,
  submitReportAction,
} from "@/lib/actions";
import { describeMcpError } from "@/lib/mcp";
import { getAdvanceReport, getTrip } from "@/lib/mcp-data";
import type { TripCard } from "@/types";

interface TripPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{value}</dd>
    </div>
  );
}

export default async function TripPage({ params, searchParams }: TripPageProps) {
  await connection();

  const { id } = await params;
  const query = await searchParams;
  const tripId = Number(id);
  if (!Number.isInteger(tripId) || tripId <= 0) {
    notFound();
  }

  let trip: TripCard | null = null;
  let error = "";
  try {
    trip = await getTrip(tripId);
  } catch (cause) {
    const message = describeMcpError(cause);
    if (message.includes("не найдена")) {
      notFound();
    }
    error = message;
  }

  if (error || !trip) {
    return (
      <div className="space-y-4">
        <Link href="/trips" className="text-sm text-sky-700 hover:underline">
          ← К списку командировок
        </Link>
        <ServerUnavailable message={error || "Командировка недоступна."} retryHref="/trips" />
      </div>
    );
  }

  const days = tripDays(trip.start_date, trip.end_date);
  const expensesTotal = trip.expenses.reduce((sum, item) => sum + item.amount_rub, 0);

  let reportText = "";
  let reportError = "";
  if (["approved", "active", "completed"].includes(trip.status)) {
    try {
      const outcome = await getAdvanceReport(trip.id);
      if (outcome.ok) {
        reportText = outcome.text;
      } else {
        reportError = outcome.text;
      }
    } catch (cause) {
      reportError = describeMcpError(cause);
    }
  }

  const canReview = trip.status === "pending";
  const canDepart = trip.status === "approved" && !trip.departed_at;
  const canArrive = trip.status === "active" && !trip.arrived_at;
  const canAddExpense = trip.status === "approved" || trip.status === "active";
  const canSubmitReport =
    trip.status === "active" && Boolean(trip.arrived_at) && !trip.report_submitted_at;
  const canCancel = !["completed", "cancelled", "rejected"].includes(trip.status);

  return (
    <div className="space-y-5">
      <div>
        <Link href="/trips" className="text-sm text-sky-700 hover:underline">
          ← К списку командировок
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Командировка №{trip.id}</h1>
          <StatusBadge status={trip.status} />
        </div>
        <p className="mt-1 text-sm text-slate-600">{trip.purpose}</p>
      </div>

      {typeof query.created === "string" ? (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Заявка создана и отправлена на согласование.
        </p>
      ) : null}
      {typeof query.cancelled === "string" ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Командировка отменена.
        </p>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Сведения</h2>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            label="Сотрудник"
            value={
              <>
                {trip.employee_name}
                <span className="block text-xs text-slate-500">{trip.employee_position}</span>
              </>
            }
          />
          <Field label="Направление" value={`${trip.city}, ${trip.country}`} />
          <Field label="Срок" value={`${days} дн.`} />
          <Field label="Дата начала" value={formatDate(trip.start_date)} />
          <Field label="Дата окончания" value={formatDate(trip.end_date)} />
          <Field
            label="Ставка суточных"
            value={`${formatMoney(trip.daily_rate_snapshot, trip.currency_snapshot)} / сутки`}
          />
          <Field label="Аванс" value={formatMoney(trip.advance_rub)} />
          <Field label="Создана" value={formatDateTime(trip.created_at)} />
          <Field label="Согласована" value={formatDateTime(trip.reviewed_at)} />
          <Field label="Отъезд" value={formatDateTime(trip.departed_at)} />
          <Field label="Приезд" value={formatDateTime(trip.arrived_at)} />
          <Field label="Отчёт сдан" value={formatDateTime(trip.report_submitted_at)} />
        </dl>

        {trip.review_comment ? (
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-medium">Комментарий согласующего: </span>
            {trip.review_comment}
          </p>
        ) : null}
        {trip.report_comment ? (
          <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-medium">Комментарий к отчёту: </span>
            {trip.report_comment}
          </p>
        ) : null}
        {trip.cancel_reason ? (
          <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <span className="font-medium">Причина отмены: </span>
            {trip.cancel_reason}
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Расходы</h2>
        {trip.expenses.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Расходы не добавлены.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Категория</th>
                  <th className="py-2 pr-4 font-medium">Описание</th>
                  <th className="py-2 text-right font-medium">Сумма</th>
                </tr>
              </thead>
              <tbody>
                {trip.expenses.map((expense) => (
                  <tr key={expense.id} className="border-t border-slate-100">
                    <td className="py-2 pr-4">{EXPENSE_LABEL[expense.category] ?? expense.category}</td>
                    <td className="py-2 pr-4 text-slate-700">{expense.description || "—"}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {formatMoney(expense.amount_rub)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-slate-200 font-medium">
                  <td className="py-2 pr-4">Итого</td>
                  <td />
                  <td className="py-2 text-right whitespace-nowrap">
                    {formatMoney(expensesTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Авансовый отчёт</h2>
        {reportText ? (
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 text-sm text-slate-800">
            {reportText}
          </pre>
        ) : reportError ? (
          <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {reportError}
          </p>
        ) : (
          <p className="mt-2 text-sm text-slate-600">
            Отчёт рассчитывается после согласования заявки.
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {canReview ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Согласование</h2>
            <p className="mt-1 mb-3 text-sm text-slate-600">
              Решение по заявке передаётся в инструмент <code>review_trip_request</code>.
            </p>
            <ReviewForm tripId={trip.id} />
          </section>
        ) : null}

        {canDepart ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Отметка об отъезде</h2>
            <p className="mt-1 text-sm text-slate-600">
              Фиксирует фактическое начало поездки.
            </p>
            <ActionForm action={checkpointAction} submitLabel="Отметить отъезд">
              <input type="hidden" name="trip_id" value={trip.id} />
              <input type="hidden" name="checkpoint" value="departure" />
            </ActionForm>
          </section>
        ) : null}

        {canArrive ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Отметка о приезде</h2>
            <p className="mt-1 text-sm text-slate-600">
              После возвращения можно сдать отчёт по поездке.
            </p>
            <ActionForm action={checkpointAction} submitLabel="Отметить приезд">
              <input type="hidden" name="trip_id" value={trip.id} />
              <input type="hidden" name="checkpoint" value="arrival" />
            </ActionForm>
          </section>
        ) : null}

        {canAddExpense ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Добавить расход</h2>
            <ActionForm action={addExpenseAction} submitLabel="Добавить расход">
              <input type="hidden" name="trip_id" value={trip.id} />
              <div className="grid gap-3">
                <label className="block text-sm">
                  <span className="font-medium">Категория</span>
                  <select
                    name="category"
                    defaultValue="transport"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {Object.entries(EXPENSE_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Сумма, ₽</span>
                  <input
                    type="number"
                    name="amount_rub"
                    min={0.01}
                    max={1000000}
                    step="0.01"
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Описание</span>
                  <input
                    type="text"
                    name="description"
                    maxLength={300}
                    placeholder="Например: аэроэкспресс"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
              </div>
            </ActionForm>
          </section>
        ) : null}

        {canSubmitReport ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold">Отчёт по поездке</h2>
            <ActionForm action={submitReportAction} submitLabel="Сдать отчёт">
              <input type="hidden" name="trip_id" value={trip.id} />
              <label className="block text-sm">
                <span className="font-medium">Комментарий</span>
                <textarea
                  name="comment"
                  rows={3}
                  maxLength={1000}
                  placeholder="Краткие итоги поездки"
                  className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            </ActionForm>
          </section>
        ) : null}

        {canCancel ? (
          <section className="rounded-xl border border-rose-300 bg-rose-50 p-5">
            <h2 className="text-lg font-semibold text-rose-950">Отмена командировки</h2>
            <p className="mt-1 text-sm text-rose-900">
              Необратимая операция: командировка переходит в статус «Отменена», после
              этого её нельзя вернуть в работу.
            </p>
            <ActionForm
              action={cancelTripAction}
              submitLabel="Отменить командировку"
              pendingLabel="Отменяю…"
              variant="danger"
            >
              <input type="hidden" name="trip_id" value={trip.id} />
              <label className="mt-3 block text-sm">
                <span className="font-medium">Причина отмены</span>
                <textarea
                  name="reason"
                  rows={2}
                  required
                  minLength={3}
                  maxLength={500}
                  className="mt-1 w-full resize-y rounded-lg border border-rose-300 px-3 py-2"
                />
              </label>
              <label className="mt-3 flex items-start gap-2 text-sm text-rose-950">
                <input
                  type="checkbox"
                  name="confirmed"
                  value="yes"
                  required
                  className="mt-0.5"
                />
                <span>Подтверждаю отмену и понимаю, что действие необратимо.</span>
              </label>
            </ActionForm>
          </section>
        ) : null}
      </div>
    </div>
  );
}
