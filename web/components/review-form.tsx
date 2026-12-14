"use client";

import { useActionState } from "react";

import { reviewTripAction } from "@/lib/actions";
import { INITIAL_ACTION_STATE } from "@/types";

export function ReviewForm({ tripId }: { tripId: number }) {
  const [state, formAction, pending] = useActionState(
    reviewTripAction,
    INITIAL_ACTION_STATE,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="trip_id" value={tripId} />
      {state.status === "error" ? (
        <p
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900"
        >
          {state.message}
        </p>
      ) : null}
      {state.status === "success" ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          {state.message}
        </p>
      ) : null}
      <label className="block text-sm">
        <span className="font-medium">Комментарий согласующего</span>
        <textarea
          name="comment"
          rows={2}
          maxLength={500}
          placeholder="Необязательно"
          className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-60"
        >
          Согласовать
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-600 disabled:opacity-60"
        >
          Отклонить
        </button>
      </div>
    </form>
  );
}
