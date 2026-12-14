import "server-only";

import { callMcpTool, readJsonResource, withMcp, type ToolOutcome } from "./mcp";
import type {
  DestinationsResource,
  EmployeesResource,
  NormsResource,
  PromptInfo,
  TripCard,
  TripsResource,
} from "@/types";

export async function getTrips(): Promise<TripsResource> {
  return readJsonResource<TripsResource>("trips://list");
}

export async function getTrip(id: number): Promise<TripCard> {
  return readJsonResource<TripCard>(`trips://${id}`);
}

export async function getDestinations(): Promise<DestinationsResource> {
  return readJsonResource<DestinationsResource>("destinations://list");
}

export async function getNorms(): Promise<NormsResource> {
  return readJsonResource<NormsResource>("per-diem://norms");
}

export async function getEmployees(): Promise<EmployeesResource> {
  return readJsonResource<EmployeesResource>("employees://list");
}

export async function getPrompts(): Promise<PromptInfo[]> {
  return withMcp(async (client) => {
    const result = await client.experimental_listPrompts();
    return result.prompts.map((prompt) => ({
      name: prompt.name,
      title: prompt.title ?? null,
      description: prompt.description ?? null,
      arguments: prompt.arguments ?? null,
    }));
  });
}

export async function getAdvanceReport(tripId: number): Promise<ToolOutcome> {
  return callMcpTool("calculate_advance_report", { trip_id: tripId });
}

export async function loadPromptText(
  name: string,
  args: Record<string, string>,
): Promise<string> {
  return withMcp(async (client) => {
    const result = await client.experimental_getPrompt({ name, arguments: args });
    const parts: string[] = [];
    for (const message of result.messages) {
      if (message.content.type === "text") {
        parts.push(message.content.text);
      }
    }
    if (parts.length === 0) {
      throw new Error("Промпт сервера не содержит текста.");
    }
    return parts.join("\n");
  });
}
