import { existsSync } from "node:fs";

import { defineConfig, devices } from "@playwright/test";

process.loadEnvFile("../.env");

const WEB = "http://localhost:5174";
const API = "http://localhost:8001";
const venv = ["../backend/.venv/Scripts/python.exe", "../backend/.venv/bin/python"].find(existsSync);
const python = venv ? venv.replace("../backend/", "").replaceAll("/", process.platform === "win32" ? "\\" : "/") : "python";

// Starts its own API and frontend on other ports, connected to the disposable database, so the tests
// never touch development data.
export default defineConfig({
  testDir: "e2e",
  // The tests share one database, so each one creates its own ticket with a unique title.
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  use: { baseURL: WEB, screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: `${python} -m app.install_db && ${python} -m uvicorn app.main:app --port 8001`,
      cwd: "../backend",
      url: `${API}/health`,
      env: { DB_PORT: process.env.TEST_DB_PORT!, FRONTEND_ORIGIN: WEB },
    },
    { command: "npx vite --port 5174", url: WEB, env: { VITE_API_URL: API } },
  ],
});
