// The only module that calls the backend.

export type Status = "PENDING" | "IN_PROGRESS" | "RESOLVED";

export interface Ticket {
  id: number;
  title: string;
  asset_code: string;
  description: string;
  status: Status;
  diagnosis: string | null;
  reported_by: string;
  assigned_operator_id: number | null;
  assigned_operator_name: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface HistoryEvent {
  id: number;
  event_type: "CREATED" | "STATUS_CHANGED" | "COMMENT" | "ASSIGNED";
  from_status: Status | null;
  to_status: Status | null;
  comment: string | null;
  actor: string;
  created_at: string;
}

export interface Operator {
  id: number;
  name: string;
}

/** Empty values mean "no filter". Dates are days, as YYYY-MM-DD. */
export interface TicketFilters {
  status: Status | "";
  date_from: string;
  date_to: string;
}

export type NewTicket = Pick<Ticket, "title" | "asset_code" | "description" | "reported_by">;

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** Message for each invalid field, when the API rejects the input. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const BASE_URL = import.meta.env.VITE_API_URL;

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/api/v1${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("NETWORK_ERROR", "The server cannot be reached. Check your connection and try again.");
  }

  // A proxy in front of the API can answer with something that is not JSON.
  const data = await response.json().catch(() => null);
  if (response.ok && data !== null) return data as T;

  const error = data?.error;
  const details: { field: string; message: string }[] = Array.isArray(error?.details) ? error.details : [];
  throw new ApiError(
    error?.code ?? "UNKNOWN_ERROR",
    error?.message ?? "Something went wrong. Please try again later.",
    Object.fromEntries(details.map((detail) => [detail.field, detail.message])),
  );
}

export const api = {
  listTickets: (filters: TicketFilters) => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    return request<Ticket[]>("GET", query.size > 0 ? `/tickets?${query}` : "/tickets");
  },
  getTicket: (id: number) => request<Ticket>("GET", `/tickets/${id}`),
  getHistory: (id: number) => request<HistoryEvent[]>("GET", `/tickets/${id}/history`),
  listOperators: () => request<Operator[]>("GET", "/operators"),
  createTicket: (ticket: NewTicket) => request<Ticket>("POST", "/tickets", ticket),
  changeStatus: (id: number, to_status: Status, comment: string | null, actor: string) =>
    request<Ticket>("POST", `/tickets/${id}/transitions`, { to_status, comment, actor }),
  assignTicket: (id: number, operator_id: number | null, actor: string) =>
    request<Ticket>("PATCH", `/tickets/${id}/assignment`, { operator_id, actor }),
  addComment: (id: number, comment: string, actor: string) =>
    request<HistoryEvent>("POST", `/tickets/${id}/comments`, { comment, actor }),
};

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Please try again later.";
