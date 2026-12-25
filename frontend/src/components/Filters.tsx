import type { FormEvent } from "react";

import type { Status, TicketFilters } from "../api";
import { STATUS_LABELS, STATUSES } from "../format";

export const NO_FILTERS: TicketFilters = { status: "", date_from: "", date_to: "" };

// The API accepts this range.
const DATE_LIMITS = { min: "2000-01-01", max: "2100-01-01" };

export function Filters({ onChange }: { onChange: (filters: TicketFilters) => void }) {
  function apply(event: FormEvent<HTMLFormElement>) {
    // While a date is being typed it is incomplete or has a year like 0002. Wait until it makes sense.
    if (!event.currentTarget.checkValidity()) return;
    const data = new FormData(event.currentTarget);
    onChange({
      status: data.get("status") as Status | "",
      date_from: String(data.get("date_from")),
      date_to: String(data.get("date_to")),
    });
  }

  return (
    <form
      className="filters"
      aria-label="Filters"
      onChange={apply}
      onSubmit={(event) => event.preventDefault()}
      onReset={() => onChange(NO_FILTERS)}
    >
      <label>
        Status
        <select name="status">
          <option value="">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Created from
        <input type="date" name="date_from" {...DATE_LIMITS} />
      </label>
      <label>
        Created to
        <input type="date" name="date_to" {...DATE_LIMITS} />
      </label>
      <button type="reset" className="quiet">
        Clear filters
      </button>
    </form>
  );
}
