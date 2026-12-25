import { type ReactNode, type SubmitEvent, useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError, errorMessage, type HistoryEvent, type Operator, type Status, type Ticket } from "../api";
import { STATUS_LABELS } from "../format";
import { Assignment } from "./Assignment";
import { History } from "./History";
import { StatusActions } from "./StatusActions";
import { StatusTrack } from "./StatusTrack";
import { focusFirstError, TextField } from "./TextField";

interface Props {
  ticket: Ticket;
  operators: Operator[];
  actor: string;
  onChange: (ticket: Ticket) => void;
  onNotify: (text: string) => void;
  onClose: () => void;
  children: ReactNode;
}

export function TicketPanel({ ticket, operators, actor, onChange, onNotify, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<HistoryEvent[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Also reads the ticket again, because another operator may have changed it since the board loaded.
  const refresh = useCallback(async () => {
    setHistoryError(null);
    try {
      const [freshTicket, events] = await Promise.all([api.getTicket(ticket.id), api.getHistory(ticket.id)]);
      onChange(freshTicket);
      setHistory(events);
    } catch (error) {
      setHistoryError(errorMessage(error));
    }
  }, [ticket.id, onChange]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    void refresh();
  }, [refresh]);

  async function changeStatus(target: Status, comment: string | null) {
    setIsSaving(true);
    setActionError(null);
    try {
      onChange(await api.changeStatus(ticket.id, target, comment, actor));
      onNotify(`Ticket #${ticket.id} moved to ${STATUS_LABELS[target]}`);
    } catch (error) {
      setActionError(
        error instanceof ApiError && error.code === "INVALID_TRANSITION"
          ? "Someone else changed this ticket. You are now seeing its current status."
          : errorMessage(error),
      );
    }
    await refresh();
    setIsSaving(false);
  }

  function confirmAssigned(updated: Ticket) {
    onChange(updated);
    const name = updated.assigned_operator_name;
    onNotify(`Ticket #${updated.id} ${name ? `assigned to ${name}` : "is now unassigned"}`);
    void refresh();
  }

  return (
    <dialog ref={dialog} className="panel" aria-labelledby="ticket-title" onClose={onClose}>
      {children}
      <div>
        <div className="row">
          <span className="id">#{ticket.id}</span>
          <button type="button" className="close" aria-label="Close ticket" onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <path d="m3 3 12 12M15 3 3 15" />
            </svg>
          </button>
        </div>
        <h2 id="ticket-title">{ticket.title}</h2>
        <span className="asset">{ticket.asset_code}</span>
      </div>
      <StatusTrack ticket={ticket} history={history} />
      <div className="actions">
        {actionError ? (
          <p className="field-error" role="alert">
            {actionError}
          </p>
        ) : null}
        {/* The key discards an unfinished form when the status changes. */}
        <StatusActions key={ticket.status} ticket={ticket} isSaving={isSaving} onSubmit={changeStatus} />
      </div>
      <div>
        <h3>Description</h3>
        <p className="text">{ticket.description}</p>
        <p className="help">Reported by {ticket.reported_by}</p>
      </div>
      <Assignment ticket={ticket} operators={operators} actor={actor} onAssigned={confirmAssigned} />
      <div>
        <h3>History</h3>
        <History events={history} error={historyError} onRetry={refresh} />
      </div>
      <CommentForm ticketId={ticket.id} actor={actor} onAdded={refresh} />
    </dialog>
  );
}

function CommentForm({ ticketId, actor, onAdded }: { ticketId: number; actor: string; onAdded: () => Promise<void> }) {
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const comment = String(new FormData(form).get("comment")).trim();
    setError(comment ? undefined : "Write a comment first.");
    if (!comment) return focusFirstError(form);

    setIsSaving(true);
    try {
      await api.addComment(ticketId, comment, actor);
      form.reset();
      await onAdded();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="comment" noValidate onSubmit={submit}>
      <TextField label="Add a comment" name="comment" maxLength={2000} rows={2} error={error} />
      <button className="secondary" disabled={isSaving}>
        {isSaving ? "Adding…" : "Add comment"}
      </button>
    </form>
  );
}
