"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionResult } from "@/types";
import { callMcpTool, describeMcpError } from "./mcp";
import { loadPromptText } from "./mcp-data";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function formNumber(formData: FormData, key: string): number {
  const value = Number(formText(formData, key).replace(",", "."));
  return Number.isFinite(value) ? value : 0;
}

function failure(message: string): ActionResult {
  return { status: "error", message };
}

function success(message: string): ActionResult {
  return { status: "success", message };
}

export async function createTripAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const employeeId = formNumber(formData, "employee_id");
  const destinationId = formNumber(formData, "destination_id");
  const purpose = formText(formData, "purpose");
  const startDate = formText(formData, "start_date");
  const endDate = formText(formData, "end_date");
  const advance = formNumber(formData, "advance_rub");

  if (!employeeId) return failure("Выберите сотрудника.");
  if (!destinationId) return failure("Выберите направление.");
  if (!purpose) return failure("Укажите цель поездки.");
  if (!startDate || !endDate) return failure("Укажите даты начала и окончания.");

  let target = "/trips?created=1";
  try {
    const outcome = await callMcpTool("create_trip_request", {
      employee_id: employeeId,
      destination_id: destinationId,
      purpose,
      start_date: startDate,
      end_date: endDate,
      advance_rub: advance,
    });
    if (!outcome.ok) return failure(outcome.text);

    revalidatePath("/trips");
    revalidatePath("/");
    const match = outcome.text.match(/№(\d+)/);
    if (match) {
      target = `/trips/${match[1]}?created=1`;
    }
  } catch (error) {
    return failure(describeMcpError(error));
  }
  redirect(target);
}

export async function reviewTripAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const tripId = formNumber(formData, "trip_id");
  const decision = formText(formData, "decision");
  const comment = formText(formData, "comment");

  if (!tripId) return failure("Не указан номер командировки.");
  if (decision !== "approve" && decision !== "reject") {
    return failure("Неизвестное решение по заявке.");
  }

  try {
    const outcome = await callMcpTool("review_trip_request", {
      trip_id: tripId,
      decision,
      comment,
    });
    if (!outcome.ok) return failure(outcome.text);
    revalidatePath(`/trips/${tripId}`);
    revalidatePath("/trips");
    revalidatePath("/");
    return success(outcome.text);
  } catch (error) {
    return failure(describeMcpError(error));
  }
}

export async function checkpointAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const tripId = formNumber(formData, "trip_id");
  const checkpoint = formText(formData, "checkpoint");

  if (!tripId) return failure("Не указан номер командировки.");
  if (checkpoint !== "departure" && checkpoint !== "arrival") {
    return failure("Неизвестная отметка: ожидается departure или arrival.");
  }

  try {
    const outcome = await callMcpTool("mark_trip_checkpoint", {
      trip_id: tripId,
      checkpoint,
    });
    if (!outcome.ok) return failure(outcome.text);
    revalidatePath(`/trips/${tripId}`);
    revalidatePath("/trips");
    revalidatePath("/");
    return success(outcome.text);
  } catch (error) {
    return failure(describeMcpError(error));
  }
}

export async function addExpenseAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const tripId = formNumber(formData, "trip_id");
  const category = formText(formData, "category");
  const amount = formNumber(formData, "amount_rub");
  const description = formText(formData, "description");

  if (!tripId) return failure("Не указан номер командировки.");
  if (!["transport", "hotel", "meals", "other"].includes(category)) {
    return failure("Выберите категорию расхода.");
  }
  if (amount <= 0) return failure("Сумма расхода должна быть больше нуля.");

  try {
    const outcome = await callMcpTool("add_trip_expense", {
      trip_id: tripId,
      category,
      amount_rub: amount,
      description,
    });
    if (!outcome.ok) return failure(outcome.text);
    revalidatePath(`/trips/${tripId}`);
    return success(outcome.text);
  } catch (error) {
    return failure(describeMcpError(error));
  }
}

export async function submitReportAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const tripId = formNumber(formData, "trip_id");
  const comment = formText(formData, "comment");

  if (!tripId) return failure("Не указан номер командировки.");

  try {
    const outcome = await callMcpTool("submit_trip_report", {
      trip_id: tripId,
      comment,
    });
    if (!outcome.ok) return failure(outcome.text);
    revalidatePath(`/trips/${tripId}`);
    revalidatePath("/trips");
    revalidatePath("/");
    return success(outcome.text);
  } catch (error) {
    return failure(describeMcpError(error));
  }
}

export async function cancelTripAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const tripId = formNumber(formData, "trip_id");
  const reason = formText(formData, "reason");
  const confirmed = formText(formData, "confirmed");

  if (!tripId) return failure("Не указан номер командировки.");
  if (confirmed !== "yes") {
    return failure("Отмена не подтверждена. Поставьте отметку о подтверждении.");
  }
  if (!reason) return failure("Укажите причину отмены.");

  try {
    const outcome = await callMcpTool("cancel_trip", {
      trip_id: tripId,
      reason,
    });
    if (!outcome.ok) return failure(outcome.text);
    revalidatePath(`/trips/${tripId}`);
    revalidatePath("/trips");
    revalidatePath("/");
  } catch (error) {
    return failure(describeMcpError(error));
  }
  redirect(`/trips/${tripId}?cancelled=1`);
}

export async function loadPromptAction(
  name: string,
  args: Record<string, string>,
): Promise<{ ok: boolean; text: string }> {
  try {
    const text = await loadPromptText(name, args);
    return { ok: true, text };
  } catch (error) {
    return { ok: false, text: describeMcpError(error) };
  }
}
