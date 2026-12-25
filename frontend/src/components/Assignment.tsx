import { useState } from "react";

import { api, errorMessage, type Operator, type Ticket } from "../api";

interface Props {
  ticket: Ticket;
  operators: Operator[];
  actor: string;
  onAssigned: (ticket: Ticket) => void;
}

export function Assignment({ ticket, operators, actor, onAssigned }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function assign(value: string) {
    // The list is not disabled while saving, because that would take the keyboard focus away.
    if (isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      onAssigned(await api.assignTicket(ticket.id, value ? Number(value) : null, actor));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div>
      <label className="field">
        Assigned to
        <select
          value={ticket.assigned_operator_id ?? ""}
          aria-busy={isSaving}
          onChange={(event) => assign(event.target.value)}
        >
          <option value="">Unassigned</option>
          {operators.map((operator) => (
            <option key={operator.id} value={operator.id}>
              {operator.name}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
