# Interface Mockup

Prototype of the system's screens, based on the reference in the challenge document. It uses sample
data and saves nothing.

To click through it, open [index.html](index.html) in a browser. The part of the URL after `#` selects
the screen: `#board`, `#new`, `#pending`, `#ticket`, `#resolve`, `#resolved`, `#reopen`, `#states`.

## Desktop

### Board

The form and the three columns keep the layout of the reference.

![Board with the new ticket form and three status columns](01-board.png)

### Pending ticket

The panel offers only the action that is valid for the current status.

![Pending ticket with the Start work action](02-pending-ticket.png)

### Resolving without a diagnosis

![Error asking for the diagnosis](03-resolve-error.png)

### Resolved ticket

The diagnosis is visible, the history has a new event, and a notification confirms the change.

![Resolved ticket with its diagnosis, history and notification](04-resolved.png)

### Reopening

![Form asking for the reason to reopen the ticket](05-reopen.png)

### Loading, empty and error states

![Loading, empty, no results and error states](06-states.png)

## Mobile

| Board | New ticket | Ticket |
|-------|------------|--------|
| ![Mobile board with tabs](07-mobile-board.png) | ![Mobile form](08-mobile-new-ticket.png) | ![Mobile ticket](09-mobile-ticket.png) |

## What we changed from the reference

| Change | Reason |
|--------|--------|
| Ticket panel over the board | The reference does not show how to change a status or read the history |
| Progress line in the panel | Shows where the ticket is and what the next step needs |
| "Reported by" field | There is no login, so the reporter must give a name |
| Operator selector instead of a fixed avatar | Every history event needs to say who acted |
| Status and date filters, ticket count per column | Find tickets faster |
| Assigned operator and age on each card | Shows what is unattended without opening each ticket |
| Neutral color for the equipment code | Color now means status only |
| Tabs instead of columns on mobile | Three columns do not fit on a phone |

## Visual rules

| Use | Value |
|-----|-------|
| Main action | Orange `#ffaa00` with dark text `#3a2600`, one per area |
| Titles and links | Blue `#0a5c87` |
| Page and columns | `#f4f6fa` and `#ebeff5` |
| Pending, In progress, Resolved | Amber, blue and green, always with the status name |
| Typeface | Montserrat, as in the reference |

Text contrast is at least 5.5:1 for the pairs we measured, above the 4.5:1 required by WCAG AA. Status
never depends on color alone, and every control shows a visible keyboard focus.
