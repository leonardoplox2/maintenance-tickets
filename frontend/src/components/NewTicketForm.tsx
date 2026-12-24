import { type SubmitEvent, useEffect, useRef, useState } from "react";

import { api, ApiError, errorMessage, type NewTicket, type Ticket } from "../api";
import { focusFirstError, TextField } from "./TextField";

const REQUIRED: Record<keyof NewTicket, string> = {
  title: "Enter a title.",
  asset_code: "Enter the equipment or site code.",
  description: "Describe the problem.",
  reported_by: "Enter your name.",
};

interface Props {
  isOpen: boolean;
  onCreated: (ticket: Ticket) => void;
  onCancel: () => void;
}

export function NewTicketForm({ isOpen, onCreated, onCancel }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) form.current?.querySelector("input")?.focus();
  }, [isOpen]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const values = Object.fromEntries(new FormData(element)) as unknown as NewTicket;
    const missing = Object.entries(REQUIRED).filter(([name]) => !values[name as keyof NewTicket].trim());
    setErrors(Object.fromEntries(missing));
    setFailure(null);
    if (missing.length > 0) return focusFirstError(element);

    setIsSaving(true);
    try {
      onCreated(await api.createTicket(values));
      element.reset();
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      setErrors(fields);
      setFailure(errorMessage(error));
      focusFirstError(element);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form ref={form} className="new" aria-labelledby="new-title" noValidate onSubmit={submit}>
      <h2 id="new-title">New ticket</h2>
      <TextField label="Title" name="title" maxLength={120} error={errors.title} />
      <TextField
        label="Equipment or site"
        name="asset_code"
        maxLength={30}
        error={errors.asset_code}
        help="For example, ATM-0451"
      />
      <TextField label="Description" name="description" maxLength={2000} rows={4} error={errors.description} />
      <TextField label="Reported by" name="reported_by" maxLength={100} error={errors.reported_by} />
      {failure ? (
        <p className="field-error" role="alert">
          {failure}
        </p>
      ) : null}
      <button className="primary" disabled={isSaving}>
        {isSaving ? "Creating…" : "Create ticket"}
      </button>
      <button type="button" className="quiet close-new" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
