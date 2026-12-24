import type { HistoryEvent } from "../api";
import { formatDateTime, STATUS_LABELS } from "../format";

function describe(event: HistoryEvent) {
  switch (event.event_type) {
    case "CREATED":
      return `Reported by ${event.actor}`;
    case "STATUS_CHANGED":
      return `${event.actor} moved it from ${STATUS_LABELS[event.from_status!]} to ${STATUS_LABELS[event.to_status!]}`;
    case "COMMENT":
      return `Comment by ${event.actor}`;
    case "ASSIGNED":
      return `Assignment changed by ${event.actor}`;
  }
}

interface Props {
  events: HistoryEvent[] | null;
  error: string | null;
  onRetry: () => void;
}

export function History({ events, error, onRetry }: Props) {
  return (
    <>
      {error ? (
        <div className="alert" role="alert">
          <b>The history could not be updated</b>
          <span>{error}</span>
          <button type="button" className="secondary" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : null}
      {events ? (
        <ol className="history">
          {events.toReversed().map((event) => (
            <li key={event.id}>
              <b>{describe(event)}</b>
              {event.comment ? <p className="text">{event.comment}</p> : null}
              <time dateTime={event.created_at}>{formatDateTime(event.created_at)}</time>
            </li>
          ))}
        </ol>
      ) : error ? null : (
        <p className="help">Loading history…</p>
      )}
    </>
  );
}
