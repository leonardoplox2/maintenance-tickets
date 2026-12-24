import { useCallback, useEffect, useState } from "react";

import { api, errorMessage, type Operator, type Ticket } from "./api";
import { Board } from "./components/Board";
import { Header } from "./components/Header";
import { NewTicketForm } from "./components/NewTicketForm";
import { TicketPanel } from "./components/TicketPanel";

export function App() {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [actor, setActor] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // On small screens the form replaces the board. On large ones both are always visible.
  const [isCreating, setIsCreating] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [ticketList, operatorList] = await Promise.all([api.listTickets(), api.listOperators()]);
      setTickets(ticketList);
      setOperators(operatorList);
      setActor((current) => current || (operatorList[0]?.name ?? ""));
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addTicket = useCallback((ticket: Ticket) => {
    setTickets((current) => [ticket, ...(current ?? [])]);
    setIsCreating(false);
  }, []);

  const replaceTicket = useCallback((ticket: Ticket) => {
    setTickets((current) => current?.map((item) => (item.id === ticket.id ? ticket : item)) ?? null);
  }, []);

  function closePanel() {
    setSelectedId(null);
    // The card may have moved to another column, so the browser cannot return the focus by itself.
    if (selectedId) requestAnimationFrame(() => document.getElementById(`ticket-${selectedId}`)?.focus());
  }

  const selected = tickets?.find((ticket) => ticket.id === selectedId);

  return (
    <>
      <Header operators={operators} actor={actor} onActorChange={setActor} />
      <main className={isCreating ? "creating" : undefined}>
        <NewTicketForm isOpen={isCreating} onCreated={addTicket} onCancel={() => setIsCreating(false)} />
        <section className="work" aria-label="Ticket board">
          <button type="button" className="primary open-new" onClick={() => setIsCreating(true)}>
            New ticket
          </button>
          <Board tickets={tickets} error={loadError} onRetry={load} onSelect={setSelectedId} />
        </section>
      </main>
      {selected ? (
        <TicketPanel key={selected.id} ticket={selected} actor={actor} onChange={replaceTicket} onClose={closePanel} />
      ) : null}
    </>
  );
}
