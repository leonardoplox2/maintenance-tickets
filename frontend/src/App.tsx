import { useCallback, useEffect, useRef, useState } from "react";

import { api, errorMessage, type Operator, type Ticket, type TicketFilters } from "./api";
import { Board } from "./components/Board";
import { Filters, NO_FILTERS } from "./components/Filters";
import { Header } from "./components/Header";
import { NewTicketForm } from "./components/NewTicketForm";
import { TicketPanel } from "./components/TicketPanel";
import { Toast } from "./components/Toast";

const NOTICE_MS = 5000;

export function App() {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [actor, setActor] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // On small screens the form replaces the board. On large ones both are always visible.
  const [isCreating, setIsCreating] = useState(false);

  // An object, so that the same text twice in a row still restarts the timer.
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const latestLoad = useRef(0);

  const isDateRangeValid = !filters.date_from || !filters.date_to || filters.date_from <= filters.date_to;

  const load = useCallback(async () => {
    // Answers can arrive out of order. Only the last one asked for matches the filters on screen.
    const current = ++latestLoad.current;
    setLoadError(null);
    try {
      const [ticketList, operatorList] = await Promise.all([api.listTickets(filters), api.listOperators()]);
      if (current !== latestLoad.current) return;
      setTickets(ticketList);
      setOperators(operatorList);
      setActor((name) => name || (operatorList[0]?.name ?? ""));
    } catch (error) {
      if (current === latestLoad.current) setLoadError(errorMessage(error));
    }
  }, [filters]);

  useEffect(() => {
    if (isDateRangeValid) void load();
  }, [load, isDateRangeValid]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const notify = useCallback((text: string) => setNotice({ text }), []);

  function changeFilters(next: TicketFilters) {
    setFilters(next);
    // The previous list does not answer the new filters, so show the loading state instead.
    setTickets(null);
  }

  function confirmCreated(ticket: Ticket) {
    setIsCreating(false);
    notify(`Ticket #${ticket.id} created`);
    // The filters may hide the new ticket, and only the API knows.
    if (isDateRangeValid) void load();
  }

  const replaceTicket = useCallback((ticket: Ticket) => {
    setTickets((current) => current?.map((item) => (item.id === ticket.id ? ticket : item)) ?? null);
  }, []);

  function closePanel() {
    setSelectedId(null);
    // The card may have moved to another column, so the browser cannot return the focus by itself.
    if (selectedId) requestAnimationFrame(() => document.getElementById(`ticket-${selectedId}`)?.focus());
  }

  const selected = tickets?.find((ticket) => ticket.id === selectedId);
  // An open dialog covers the page and disables it, so the notification has to be inside.
  const toast = <Toast message={notice?.text} />;

  return (
    <>
      <Header operators={operators} actor={actor} onActorChange={setActor} />
      <main className={isCreating ? "creating" : undefined}>
        <NewTicketForm isOpen={isCreating} onCreated={confirmCreated} onCancel={() => setIsCreating(false)} />
        <section className="work" aria-label="Ticket board">
          <button type="button" className="primary open-new" onClick={() => setIsCreating(true)}>
            New ticket
          </button>
          <Filters onChange={changeFilters} />
          {isDateRangeValid ? (
            <Board filters={filters} tickets={tickets} error={loadError} onRetry={load} onSelect={setSelectedId} />
          ) : (
            <p className="field-error" role="alert">
              The first date must be before the last one.
            </p>
          )}
        </section>
      </main>
      {selected ? (
        <TicketPanel
          key={selected.id}
          ticket={selected}
          operators={operators}
          actor={actor}
          onChange={replaceTicket}
          onNotify={notify}
          onClose={closePanel}
        >
          {toast}
        </TicketPanel>
      ) : (
        toast
      )}
    </>
  );
}
