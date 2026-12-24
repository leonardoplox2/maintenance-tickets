import { type SubmitEvent, useState } from "react";

import type { Status, Ticket } from "../api";
import { focusFirstError, TextField } from "./TextField";

interface Action {
  target: Status;
  label: string;
  /** Text the operator must write before this change. */
  comment?: { label: string; help: string; required: string };
}

// The one valid action for each status. The API checks it again.
const ACTIONS: Record<Status, Action> = {
  PENDING: { target: "IN_PROGRESS", label: "Start work" },
  IN_PROGRESS: {
    target: "RESOLVED",
    label: "Resolve ticket",
    comment: {
      label: "Diagnosis",
      help: "What caused the problem and how it was fixed. It is saved in the history.",
      required: "Enter the diagnosis to resolve this ticket.",
    },
  },
  RESOLVED: {
    target: "IN_PROGRESS",
    label: "Reopen ticket",
    comment: {
      label: "Reason for reopening",
      help: "The ticket returns to In progress and will need a new diagnosis. The current one stays in the history.",
      required: "Enter the reason to reopen this ticket.",
    },
  },
};

interface Props {
  ticket: Ticket;
  isSaving: boolean;
  onSubmit: (target: Status, comment: string | null) => void;
}

export function StatusActions({ ticket, isSaving, onSubmit }: Props) {
  const [isWriting, setIsWriting] = useState(false);
  const [error, setError] = useState<string>();
  const { target, label, comment } = ACTIONS[ticket.status];

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("comment")).trim();
    setError(text ? undefined : comment?.required);
    if (text) onSubmit(target, text);
    else focusFirstError(event.currentTarget);
  }

  return (
    <>
      {ticket.diagnosis ? (
        <div className="diagnosis">
          <h3>Diagnosis</h3>
          <p className="text">{ticket.diagnosis}</p>
        </div>
      ) : null}
      {comment && isWriting ? (
        <form noValidate onSubmit={submit}>
          <TextField label={comment.label} name="comment" maxLength={2000} rows={3} error={error} help={comment.help} />
          <div className="buttons">
            <button className="primary" disabled={isSaving}>
              {isSaving ? "Saving…" : label}
            </button>
            <button type="button" className="quiet" disabled={isSaving} onClick={() => setIsWriting(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className={ticket.status === "RESOLVED" ? "secondary" : "primary"}
          disabled={isSaving}
          onClick={() => (comment ? setIsWriting(true) : onSubmit(target, null))}
        >
          {isSaving ? "Saving…" : label}
        </button>
      )}
    </>
  );
}
