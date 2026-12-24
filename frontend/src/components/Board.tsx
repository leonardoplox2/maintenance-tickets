import { useState } from "react";

import type { Status, Ticket } from "../api";
import { formatAge, STATUS_LABELS, STATUSES } from "../format";

const EMPTY: Record<Status, { title: string; hint: string }> = {
  PENDING: { title: "No pending tickets", hint: "New tickets appear here." },
  IN_PROGRESS: { title: "No tickets in progress", hint: "Open a pending ticket and start work on it." },
  RESOLVED: { title: "No resolved tickets", hint: "Tickets appear here once they have a diagnosis." },
};

interface Props {
  tickets: Ticket[] | null;
  error: string | null;
  onRetry: () => void;
  onSelect: (id: number) => void;
}

export function Board({ tickets, error, onRetry, onSelect }: Props) {
  // Small screens show one column at a time.
  const [visible, setVisible] = useState<Status>("PENDING");

  if (error) {
    return (
      <div className="alert" role="alert">
        <b>Tickets could not be loaded</b>
        <span>{error}</span>
        <button type="button" className="secondary" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  const columns = STATUSES.map((status) => ({
    status,
    tickets: tickets?.filter((ticket) => ticket.status === status),
  }));

  return (
    <>
      <nav className="tabs" aria-label="Columns">
        {columns.map((column) => (
          <button
            key={column.status}
            type="button"
            aria-pressed={column.status === visible}
            onClick={() => setVisible(column.status)}
          >
            {STATUS_LABELS[column.status]} <b>{column.tickets?.length}</b>
          </button>
        ))}
      </nav>
      <div className="board" aria-busy={tickets === null}>
        {columns.map((column) => (
          <section
            key={column.status}
            className={`column ${column.status} ${column.status === visible ? "visible" : ""}`}
            aria-label={STATUS_LABELS[column.status]}
          >
            <h2>
              <span className="chip">{STATUS_LABELS[column.status]}</span>
              <span className="count">{column.tickets?.length}</span>
            </h2>
            {column.tickets === undefined ? (
              <>
                <div className="card skeleton" />
                <div className="card skeleton" />
              </>
            ) : column.tickets.length === 0 ? (
              <p className="empty">
                <b>{EMPTY[column.status].title}</b>
                {EMPTY[column.status].hint}
              </p>
            ) : (
              column.tickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} onSelect={onSelect} />)
            )}
          </section>
        ))}
      </div>
    </>
  );
}

function TicketCard({ ticket, onSelect }: { ticket: Ticket; onSelect: (id: number) => void }) {
  return (
    <button type="button" className="card" id={`ticket-${ticket.id}`} onClick={() => onSelect(ticket.id)}>
      <span className="id">#{ticket.id}</span>
      <strong>{ticket.title}</strong>
      <span className="asset">{ticket.asset_code}</span>
      <span className="meta">
        <span>{ticket.assigned_operator_name ?? "Unassigned"}</span>
        <span>{formatAge(ticket.created_at)}</span>
      </span>
    </button>
  );
}
