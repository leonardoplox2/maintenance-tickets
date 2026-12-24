import type { HistoryEvent, Status, Ticket } from "../api";
import { formatDateTime, STATUS_LABELS, STATUSES } from "../format";

export function StatusTrack({ ticket, history }: { ticket: Ticket; history: HistoryEvent[] | null }) {
  const current = STATUSES.indexOf(ticket.status);
  const startedAt = history?.findLast((event) => event.to_status === "IN_PROGRESS")?.created_at;

  const notes: Record<Status, string | undefined> = {
    PENDING: formatDateTime(ticket.created_at),
    IN_PROGRESS: startedAt && formatDateTime(startedAt),
    RESOLVED: ticket.resolved_at ? formatDateTime(ticket.resolved_at) : "Needs a diagnosis",
  };

  return (
    <ol className="track" aria-label="Ticket progress">
      {STATUSES.map((status, index) => (
        <li
          key={status}
          className={index < current ? "done" : index === current ? `now ${status}` : undefined}
          aria-current={index === current ? "step" : undefined}
        >
          {STATUS_LABELS[status]}
          <small>{notes[status]}</small>
        </li>
      ))}
    </ol>
  );
}
