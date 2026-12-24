// Draws the mockup screens from sample data. The URL hash selects the screen:
// #board, #new, #pending, #ticket, #resolve, #resolved, #reopen, #states.
const LABELS = { pending: "Pending", progress: "In progress", resolved: "Resolved" };
const STEPS = Object.keys(LABELS);

const TICKETS = [
  { id: 1045, title: "Pipe leak on the 2nd floor", asset: "SEDE-LIM", status: "pending", age: "35 min ago" },
  { id: 1042, title: "ATM out of service", asset: "ATM-0451", status: "pending", age: "2 h ago" },
  { id: 1039, title: "UPS alarm", asset: "SEDE-ARE", status: "progress", owner: "Ana Torres", age: "Yesterday" },
  { id: 1031, title: "Card reader replacement", asset: "ATM-0210", status: "resolved", owner: "Luis Vega", age: "Dec 21" },
  { id: 1028, title: "Air conditioning failure", asset: "SEDE-LIM", status: "resolved", owner: "Marta Rojas", age: "Dec 19" },
];

const DIAGNOSIS = "Battery bank at the end of its life. Replaced two batteries and tested the UPS under load.";

const PENDING_TICKET = {
  id: 1042, title: "ATM out of service", asset: "ATM-0451", owner: "Unassigned", status: "pending",
  description: "The screen does not respond and the card slot is blocked.",
  notes: ["Dec 24, 09:30", "", "Needs a diagnosis"],
  history: [{ title: "Reported by Carla Medina", time: "Dec 24, 09:30" }],
};

const ACTIVE_TICKET = {
  id: 1039, title: "UPS alarm", asset: "SEDE-ARE", owner: "Ana Torres", status: "progress",
  description: "The UPS in the server room beeps every 30 seconds and shows a battery warning.",
  notes: ["Dec 23, 17:55", "Dec 24, 09:12", "Needs a diagnosis"],
  history: [
    { title: "Comment by Ana Torres", time: "Dec 24, 09:40", text: "Spare batteries requested from the warehouse." },
    { title: "Ana Torres moved it from Pending to In progress", time: "Dec 24, 09:12" },
    { title: "Luis Vega assigned it to Ana Torres", time: "Dec 24, 09:05" },
    { title: "Reported by Jorge Salas", time: "Dec 23, 17:55" },
  ],
};

const RESOLVED_TICKET = {
  ...ACTIVE_TICKET,
  status: "resolved",
  notes: ["Dec 23, 17:55", "Dec 24, 09:12", "Dec 24, 11:26"],
  history: [
    { title: "Ana Torres moved it from In progress to Resolved", time: "Dec 24, 11:26", text: DIAGNOSIS },
    ...ACTIVE_TICKET.history,
  ],
};

const DIAGNOSIS_BOX = `<div class="diagnosis"><h3>Diagnosis</h3><p>${DIAGNOSIS}</p></div>`;

const SCREENS = {
  pending: { ticket: PENDING_TICKET, action: `<a class="primary" href="#ticket">Start work</a>` },
  ticket: { ticket: ACTIVE_TICKET, action: `<a class="primary" href="#resolve">Resolve ticket</a>` },
  resolve: {
    ticket: ACTIVE_TICKET,
    action: `
      <label>Diagnosis
        <textarea rows="3" class="invalid" aria-invalid="true" aria-describedby="diagnosis-error"></textarea>
      </label>
      <p class="field-error" id="diagnosis-error">Enter the diagnosis to resolve this ticket.</p>
      <p class="help">What caused the problem and how it was fixed. It is saved in the history.</p>
      <div class="buttons"><a class="primary" href="#resolved">Resolve ticket</a><a class="quiet" href="#ticket">Cancel</a></div>`,
  },
  resolved: {
    ticket: RESOLVED_TICKET,
    action: `${DIAGNOSIS_BOX}<a class="secondary" href="#reopen">Reopen ticket</a>`,
  },
  reopen: {
    ticket: RESOLVED_TICKET,
    action: `
      ${DIAGNOSIS_BOX}
      <label>Reason for reopening <textarea rows="3">The alarm started again one hour later.</textarea></label>
      <p class="help">The ticket returns to In progress and will need a new diagnosis. The current one stays in the history.</p>
      <div class="buttons"><a class="primary" href="#ticket">Reopen ticket</a><a class="quiet" href="#resolved">Cancel</a></div>`,
  },
};

const card = (t) => `
  <a class="card" href="#${{ pending: "pending", progress: "ticket", resolved: "resolved" }[t.status]}">
    <span class="id">#${t.id}</span>
    <strong>${t.title}</strong>
    <span class="asset">${t.asset}</span>
    <span class="meta"><span>${t.owner ?? "Unassigned"}</span><span>${t.age}</span></span>
  </a>`;

const column = (status, tickets) => `
  <section class="column ${status}">
    <h3><span class="chip">${LABELS[status]}</span><span class="count">${tickets.length}</span></h3>
    ${tickets.map(card).join("")}
  </section>`;

const step = (ticket) => (status, i) => {
  const current = STEPS.indexOf(ticket.status);
  const state = i < current ? "done" : i === current ? `now ${status}` : "";
  return `<li class="${state}" ${i === current ? 'aria-current="step"' : ""}>${LABELS[status]}<small>${ticket.notes[i]}</small></li>`;
};

const event = (e) => `<li><b>${e.title}</b>${e.text ? `<p>${e.text}</p>` : ""}<time>${e.time}</time></li>`;

const operators = (selected) => ["Unassigned", "Ana Torres", "Luis Vega", "Marta Rojas"]
  .map((name) => `<option ${name === selected ? "selected" : ""}>${name}</option>`).join("");

const panel = ({ ticket, action }) => `
  <div>
    <div class="row"><span class="id">#${ticket.id}</span>
      <a class="close" href="#board" aria-label="Close ticket"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="m3 3 12 12M15 3 3 15"/></svg></a></div>
    <h2 id="ticket-title">${ticket.title}</h2>
    <span class="asset">${ticket.asset}</span>
  </div>
  <ol class="track" aria-label="Ticket progress">${STEPS.map(step(ticket)).join("")}</ol>
  <div class="actions">${action}</div>
  <div><h3>Description</h3><p>${ticket.description}</p></div>
  <div><label>Assigned to <select>${operators(ticket.owner)}</select></label></div>
  <div><h3>History</h3><ol class="history">${ticket.history.map(event).join("")}</ol></div>
  <div class="comment"><label>Add a comment <textarea rows="2"></textarea></label><button class="secondary" type="button">Add comment</button></div>`;

function show() {
  const name = location.hash.slice(1) || "board";
  const screen = SCREENS[name];
  document.body.dataset.screen = name;
  // The open ticket must appear in the matching column behind the panel.
  const tickets = TICKETS.map((t) => (t.id === screen?.ticket.id ? { ...t, status: screen.ticket.status } : t));
  const board = STEPS.map((status) => column(status, tickets.filter((t) => t.status === status)));
  document.querySelector("#board-columns").innerHTML = board.join("");
  if (screen) document.querySelector(".panel").innerHTML = panel(screen);
  document.querySelector(".toast span").textContent = "Ticket #1039 moved to Resolved";
}

addEventListener("hashchange", show);
show();
