import { randomUUID } from "node:crypto";

import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const API = "http://localhost:8001/api/v1/tickets";

/** On small screens only one column is visible, so open its tab first. */
async function column(page: Page, name: string) {
  const tab = page.getByRole("navigation", { name: "Columns" }).getByRole("button", { name });
  if (await tab.isVisible()) await tab.click();
  return page.getByRole("region", { name, exact: true });
}

const card = async (page: Page, columnName: string, title: string) =>
  (await column(page, columnName)).getByRole("button", { name: title });

async function openForm(page: Page) {
  await page.goto("/");
  const button = page.getByRole("button", { name: "New ticket" });
  if (await button.isVisible()) await button.click();
}

async function createByApi(request: APIRequestContext, title: string, ...moves: object[]) {
  const data = { title, asset_code: "SEDE-ARE", description: "It beeps.", reported_by: "Jorge Salas" };
  const ticket = await (await request.post(API, { data })).json();
  for (const move of moves) await request.post(`${API}/${ticket.id}/transitions`, { data: { actor: "Luis Vega", ...move } });
  return ticket.id as number;
}

const START = { to_status: "IN_PROGRESS" };
const RESOLVE = { to_status: "RESOLVED", comment: "First diagnosis" };

let title: string;
let consoleErrors: string[];

test.beforeEach(({ page }) => {
  title = `Ticket ${randomUUID()}`;
  consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("console", (message) => {
    // The browser logs every 4xx response. Those are expected here.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      consoleErrors.push(message.text());
    }
  });
});

test.afterEach(() => expect(consoleErrors).toEqual([]));

test("a ticket goes from pending to resolved and keeps its history", async ({ page }, info) => {
  await openForm(page);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Equipment or site").fill("ATM-0451");
  await page.getByLabel("Description").fill("The screen does not respond and the card slot is blocked.");
  await page.getByLabel("Reported by").fill("Carla Medina");
  await page.getByRole("button", { name: "Create ticket" }).click();

  await expect(await card(page, "Pending", title)).toBeVisible();
  await page.screenshot({ path: info.outputPath("1-board.png") });
  await (await card(page, "Pending", title)).click();

  const panel = page.getByRole("dialog", { name: title });
  // Resolving is not offered while the ticket is pending.
  await expect(panel.getByRole("button", { name: "Resolve ticket" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Start work" }).click();

  await panel.getByRole("button", { name: "Resolve ticket" }).click();
  await panel.getByRole("button", { name: "Resolve ticket" }).click();
  await expect(panel.getByText("Enter the diagnosis to resolve this ticket.")).toBeVisible();
  await expect(panel.getByLabel("Diagnosis")).toBeFocused();
  await page.screenshot({ path: info.outputPath("2-missing-diagnosis.png") });

  await panel.getByLabel("Diagnosis").fill("Replaced the card reader.");
  await panel.getByRole("button", { name: "Resolve ticket" }).click();
  await expect(panel.getByRole("button", { name: "Reopen ticket" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(/^Ticket #\d+ moved to Resolved$/);

  const events = panel.locator(".history li");
  await expect(events).toHaveText([
    /Ana Torres moved it from In progress to Resolved.*Replaced the card reader\./,
    /Ana Torres moved it from Pending to In progress/,
    /Reported by Carla Medina/,
  ]);
  await page.screenshot({ path: info.outputPath("3-resolved.png") });

  await page.reload();
  await (await card(page, "Resolved", title)).click();
  await expect(events).toHaveCount(3);
});

test("the form explains what is missing and keeps what was written", async ({ page }, info) => {
  await openForm(page);
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Create ticket" }).click();

  await expect(page.getByText("Enter the equipment or site code.")).toBeVisible();
  await expect(page.getByText("Describe the problem.")).toBeVisible();
  await expect(page.getByLabel("Equipment or site")).toBeFocused();
  await expect(page.getByLabel("Title")).toHaveValue(title);
  await page.screenshot({ path: info.outputPath("form-errors.png") });
});

test("reopening needs a reason and keeps the previous diagnosis in the history", async ({ page, request }) => {
  await createByApi(request, title, START, RESOLVE);
  await page.goto("/");
  await (await card(page, "Resolved", title)).click();

  const panel = page.getByRole("dialog", { name: title });
  await panel.getByRole("button", { name: "Reopen ticket" }).click();
  await panel.getByRole("button", { name: "Reopen ticket" }).click();
  await expect(panel.getByText("Enter the reason to reopen this ticket.")).toBeVisible();
  await panel.getByLabel("Reason for reopening").fill("The alarm is back.");
  await panel.getByRole("button", { name: "Reopen ticket" }).click();

  await expect(panel.getByRole("button", { name: "Resolve ticket" })).toBeVisible();
  await expect(panel.locator(".diagnosis")).toHaveCount(0);
  await expect(panel.locator(".history")).toContainText("First diagnosis");
});

test("comments are added with the selected operator", async ({ page, request }) => {
  await createByApi(request, title);
  await page.goto("/");
  await page.getByLabel("Acting as").selectOption("Marta Rojas");
  await (await card(page, "Pending", title)).click();

  const panel = page.getByRole("dialog", { name: title });
  await panel.getByRole("button", { name: "Add comment" }).click();
  await expect(panel.getByText("Write a comment first.")).toBeVisible();
  await panel.getByLabel("Add a comment").fill("Parts requested.");
  await panel.getByRole("button", { name: "Add comment" }).click();

  await expect(panel.locator(".history li").first()).toHaveText(/Comment by Marta Rojas.*Parts requested\./);
  await expect(panel.getByLabel("Add a comment")).toHaveValue("");
});

test("an outdated screen shows the current status instead of overwriting it", async ({ page, request }) => {
  const id = await createByApi(request, title, START);
  await page.goto("/");
  await (await card(page, "In progress", title)).click();
  const panel = page.getByRole("dialog", { name: title });
  // Opening the panel reads the ticket again. The screen is only outdated if that read finished first.
  await expect(panel.locator(".history li")).toHaveCount(2);
  await panel.getByRole("button", { name: "Resolve ticket" }).click();
  await panel.getByLabel("Diagnosis").fill("Second diagnosis");

  await request.post(`${API}/${id}/transitions`, { data: { actor: "Luis Vega", ...RESOLVE } });
  await panel.getByRole("button", { name: "Resolve ticket" }).click();

  await expect(panel.getByRole("alert")).toHaveText(/Someone else changed this ticket/);
  await expect(panel.locator(".diagnosis")).toContainText("First diagnosis");
  await expect(panel.locator(".history")).not.toContainText("Second diagnosis");
});

test("a failed connection is explained and can be retried", async ({ page, request }) => {
  await createByApi(request, title);
  await page.route("**/api/v1/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("The server cannot be reached");

  await page.unroute("**/api/v1/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(await card(page, "Pending", title)).toBeVisible();
});

test("a ticket can be opened, worked on and closed with the keyboard", async ({ page, request }) => {
  await createByApi(request, title);
  await page.goto("/");
  await (await card(page, "Pending", title)).focus();
  await page.keyboard.press("Enter");

  const panel = page.getByRole("dialog", { name: title });
  await panel.getByRole("button", { name: "Start work" }).focus();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("button", { name: "Resolve ticket" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  const moved = await card(page, "In progress", title);
  if (page.viewportSize()!.width > 640) await expect(moved).toBeFocused();
});

test("no screen scrolls sideways, even with long text", async ({ page, request }) => {
  const longTitle = randomUUID().replaceAll("-", "").repeat(4).slice(0, 120);
  await createByApi(request, longTitle, START, { to_status: "RESOLVED", comment: "y".repeat(500) });
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await (await card(page, "Resolved", longTitle)).click();
    await expect(page.locator(".history li")).toHaveCount(3);
    const overflow = await page.evaluate(() =>
      [document.documentElement, document.querySelector("dialog")!].map((e) => e.scrollWidth - e.clientWidth),
    );
    expect(overflow, `width ${width}`).toEqual([0, 0]);
  }
});

test("a ticket is assigned to an operator and released again", async ({ page, request }, info) => {
  const id = await createByApi(request, title);
  await page.goto("/");
  await (await card(page, "Pending", title)).click();
  const panel = page.getByRole("dialog", { name: title });
  const assignee = panel.getByLabel("Assigned to");
  const events = panel.locator(".history li");

  await assignee.selectOption("Luis Vega");
  await expect(page.getByRole("status")).toHaveText(`Ticket #${id} assigned to Luis Vega`);
  await expect(events.first()).toHaveText(/Assignment changed by Ana Torres.*Assigned to Luis Vega/);
  await page.screenshot({ path: info.outputPath("assigned.png") });

  await page.keyboard.press("Escape");
  await expect(await card(page, "Pending", title)).toContainText("Luis Vega");

  await (await card(page, "Pending", title)).click();
  await assignee.selectOption("Unassigned");
  await expect(page.getByRole("status")).toHaveText(`Ticket #${id} is now unassigned`);
  await expect(events).toHaveCount(3);
});

test("a failed assignment keeps the previous operator and says why", async ({ page, request }) => {
  await createByApi(request, title);
  await page.route("**/assignment", (route) => route.abort());
  await page.goto("/");
  await (await card(page, "Pending", title)).click();

  const panel = page.getByRole("dialog", { name: title });
  await panel.getByLabel("Assigned to").selectOption("Luis Vega");
  await expect(panel.getByRole("alert")).toContainText("The server cannot be reached");
  await expect(panel.getByLabel("Assigned to").locator("option:checked")).toHaveText("Unassigned");
});

test("the status filter shows one column and can be cleared", async ({ page, request }) => {
  await createByApi(request, title, START);
  await page.goto("/");
  const board = page.getByRole("region", { name: "Ticket board" });

  await board.getByLabel("Status").selectOption("In progress");
  await expect(page.getByRole("region", { name: "In progress" }).getByRole("button", { name: title })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pending" })).toHaveCount(0);

  await board.getByRole("button", { name: "Clear filters" }).click();
  await expect(board.getByLabel("Status").locator("option:checked")).toHaveText("All statuses");
  await expect(page.getByRole("region", { name: "Resolved", includeHidden: true })).toHaveCount(1);
});

test("the date filter uses the day in Lima, both ends included", async ({ page, request }, info) => {
  await createByApi(request, title);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format();
  await page.goto("/");
  await expect(await card(page, "Pending", title)).toBeVisible();

  await page.getByLabel("Created to").fill("2020-01-31");
  await expect(page.getByText("No tickets match the filters").first()).toBeVisible();

  await page.getByLabel("Created from").fill(today);
  await expect(page.getByRole("alert")).toHaveText("The first date must be before the last one.");

  await page.getByLabel("Created to").fill(today);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(await card(page, "Pending", title)).toBeVisible();
  await page.screenshot({ path: info.outputPath("filters.png") });
});

test("a slow answer to an old filter does not replace the current one", async ({ page, request }) => {
  await createByApi(request, title, START);
  await page.goto("/");
  await expect(await card(page, "In progress", title)).toBeVisible();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/tickets?status=PENDING", async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });

  const status = page.getByRole("region", { name: "Ticket board" }).getByLabel("Status");
  await status.selectOption("Pending");
  await status.selectOption("In progress");
  await expect(await card(page, "In progress", title)).toBeVisible();
  const late = page.waitForResponse("**/tickets?status=PENDING");
  release();
  await late;
  await page.waitForTimeout(200);
  await expect(await card(page, "In progress", title)).toBeVisible();
});

test("a ticket hidden by the filters is still confirmed when it is created", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region", { name: "Ticket board" }).getByLabel("Status").selectOption("Resolved");
  const button = page.getByRole("button", { name: "New ticket" });
  if (await button.isVisible()) await button.click();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Equipment or site").fill("ATM-0451");
  await page.getByLabel("Description").fill("No power.");
  await page.getByLabel("Reported by").fill("Carla Medina");
  await page.getByRole("button", { name: "Create ticket" }).click();

  await expect(page.getByRole("status")).toHaveText(/^Ticket #\d+ created$/);
  await expect(page.getByRole("button", { name: title })).toHaveCount(0);
});

test("the board does not look empty while a new filter is loading", async ({ page, request }) => {
  await createByApi(request, title, START);
  await page.goto("/");
  const status = page.getByRole("region", { name: "Ticket board" }).getByLabel("Status");
  await status.selectOption("Resolved");
  await expect(page.locator(".board")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(".skeleton")).toHaveCount(0);

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/tickets?status=IN_PROGRESS", async (route) => {
    await held;
    await route.continue();
  });
  await status.selectOption("In progress");
  await expect(page.locator(".board")).toHaveAttribute("aria-busy", "true");
  await expect(page.getByText("No tickets in progress")).toHaveCount(0);
  release();
  await expect(await card(page, "In progress", title)).toBeVisible();
});
