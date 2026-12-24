import { useId } from "react";

interface Props {
  label: string;
  name: string;
  maxLength: number;
  error?: string;
  help?: string;
  /** Number of lines. Without it the field is a single line input. */
  rows?: number;
}

export function TextField({ label, name, maxLength, error, help, rows }: Props) {
  const id = useId();
  const field = {
    id,
    name,
    maxLength,
    autoComplete: "off",
    "aria-required": true,
    "aria-invalid": Boolean(error),
    "aria-describedby": `${id}-error ${id}-help`,
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {rows ? <textarea rows={rows} {...field} /> : <input {...field} />}
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
      {help ? (
        <p className="help" id={`${id}-help`}>
          {help}
        </p>
      ) : null}
    </div>
  );
}

/** Focuses the first field marked as invalid, once React has rendered the errors. */
export function focusFirstError(form: HTMLFormElement) {
  requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
}
