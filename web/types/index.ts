export type TripStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "active"
  | "completed"
  | "cancelled";

export interface Employee {
  id: number;
  full_name: string;
  position: string;
  department: string;
}

export interface Destination {
  id: number;
  city: string;
  country: string;
  currency: string;
  daily_rate: number;
  transport_hint: string;
}

export interface PerDiemNorm {
  id: number;
  category: string;
  daily_rate_rub: number;
  note: string;
}

export interface TripExpense {
  id: number;
  category: "transport" | "hotel" | "meals" | "other";
  amount_rub: number;
  description: string;
}

export interface Trip {
  id: number;
  purpose: string;
  start_date: string;
  end_date: string;
  status: TripStatus;
  advance_rub: number;
  daily_rate_snapshot: number;
  currency_snapshot: string;
  created_at: string;
  reviewed_at: string | null;
  review_comment: string | null;
  departed_at: string | null;
  arrived_at: string | null;
  report_submitted_at: string | null;
  report_comment: string | null;
  cancel_reason: string | null;
  employee_id: number;
  employee_name: string;
  employee_position: string;
  destination_id: number;
  city: string;
  country: string;
  currency: string;
  daily_rate: number;
}

export interface TripCard extends Trip {
  expenses: TripExpense[];
}

export interface TripsResource {
  trips: Trip[];
  count: number;
}

export interface DestinationsResource {
  destinations: Destination[];
}

export interface NormsResource {
  norms: PerDiemNorm[];
}

export interface EmployeesResource {
  employees: Employee[];
}

export interface PromptArgument {
  name: string;
  description?: string | null;
  required?: boolean | null;
}

export interface PromptInfo {
  name: string;
  title?: string | null;
  description?: string | null;
  arguments?: PromptArgument[] | null;
}

export interface ActionResult {
  status: "idle" | "success" | "error";
  message: string;
}

export const INITIAL_ACTION_STATE: ActionResult = { status: "idle", message: "" };
