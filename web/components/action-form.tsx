"use client";

import { useActionState } from "react";

import type { ActionResult } from "@/types";
import { INITIAL_ACTION_STATE } from "@/types";

type ServerAction = (state: ActionResult, formData: FormData) => Promise<ActionResult>;

interface ActionFormProps {
  action: ServerAction;
  children: React.ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  variant?: "primary" | "danger";
}

const BUTTON_STYLE: Record<"primary" | "danger", string> = {
  primary: "bg-slate-900 hover:bg-slate-700",
  danger: "bg-rose-700 hover:bg-rose-600",
};

export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Выполняется…",
  className = "",
  variant = "primary",
}: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_ACTION_STATE);

  return (
    <form action={formAction} className={className}>
      {state.status === "error" ? (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900"
        >
          {state.message}
        </p>
      ) : null}
      {state.status === "success" ? (
        <p
          role="status"
          className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          {state.message}
        </p>
      ) : null}
      {children}
      <button
        type="submit"
        disabled={pending}
        className={`mt-4 inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${BUTTON_STYLE[variant]}`}
      >
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
