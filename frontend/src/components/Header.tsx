import type { Operator } from "../api";

const Triangle = () => (
  <svg viewBox="0 0 20 18" aria-hidden="true">
    <path d="M10 3 17 15.5H3z" />
  </svg>
);

interface Props {
  operators: Operator[];
  actor: string;
  onActorChange: (name: string) => void;
}

export function Header({ operators, actor, onActorChange }: Props) {
  return (
    <header className="top">
      <div className="brand" role="img" aria-label="Fractal">
        <span>FR</span>
        <Triangle />
        <span>CT</span>
        <Triangle />
        <span>L</span>
      </div>
      <h1>Maintenance tickets</h1>
      <label className="acting">
        Acting as
        <select value={actor} disabled={operators.length === 0} onChange={(event) => onActorChange(event.target.value)}>
          {operators.map((operator) => (
            <option key={operator.id}>{operator.name}</option>
          ))}
        </select>
      </label>
    </header>
  );
}
