/** The container is always present, because screen readers only announce changes inside an existing one. */
export function Toast({ message }: { message: string | undefined }) {
  return (
    <div className="notice" role="status">
      {message ? (
        <p className="toast">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m4 10.5 4 4 8-9" />
          </svg>
          {message}
        </p>
      ) : null}
    </div>
  );
}
