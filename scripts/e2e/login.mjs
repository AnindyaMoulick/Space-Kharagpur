// End-to-end smoke test: build output -> local server -> Chromium -> signed in.
//
// Usage:
//   node scripts/e2e/login.mjs              # non-admin devotee account
//   node scripts/e2e/login.mjs --admin      # admin account
//   E2E_HEADED=1 node scripts/e2e/login.mjs # watch it happen (needs a display)
//
// Assumes `pnpm --filter mobile exec expo export -p web --output-dir dist`
// has already run; see docs/TESTING.md.
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { startServer } from "./serve.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const DIST = path.join(REPO_ROOT, "apps/mobile/dist");
const ARTIFACTS = path.join(REPO_ROOT, "apps/mobile/.e2e-artifacts");

// Passwords are deliberately not stored in the repo — see docs/TESTING.md for
// how to set one on a test account before running this.
const ACCOUNTS = {
  devotee: {
    email: process.env.E2E_EMAIL ?? "claude-devotee@example.com",
    password: process.env.E2E_PASSWORD,
  },
  admin: {
    email: process.env.E2E_ADMIN_EMAIL ?? "claude-admin@example.com",
    password: process.env.E2E_ADMIN_PASSWORD ?? process.env.E2E_PASSWORD,
  },
};

const isAdmin = process.argv.includes("--admin");
const account = isAdmin ? ACCOUNTS.admin : ACCOUNTS.devotee;

if (!account.password) {
  console.error(
    `No password for ${account.email}.\n` +
      `Set ${isAdmin ? "E2E_ADMIN_PASSWORD" : "E2E_PASSWORD"} — see docs/TESTING.md.`,
  );
  process.exit(1);
}

if (!existsSync(path.join(DIST, "index.html"))) {
  console.error(
    `No web export at ${DIST}.\n` +
      "Run: pnpm --filter mobile exec expo export -p web --output-dir dist",
  );
  process.exit(1);
}

await mkdir(ARTIFACTS, { recursive: true });

const server = await startServer({ root: DIST });
const browser = await chromium.launch({
  // The container ships Chromium at a fixed path and blocks the usual
  // `playwright install` download, so point at it explicitly.
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH ?? "/opt/pw-browsers/chromium",
  headless: !process.env.E2E_HEADED,
  args: ["--no-sandbox"],
});

const consoleErrors = [];
const failedRequests = [];
let exitCode = 0;

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("requestfailed", (request) => {
    failedRequests.push(`${request.method()} ${request.url()} — ${request.failure()?.errorText}`);
  });

  await page.goto(server.url, { waitUntil: "domcontentloaded" });

  // The login screen is what an unauthenticated visitor gets at "/", via the
  // <Stack.Protected> guards in src/app/_layout.tsx.
  await page.getByPlaceholder("Email").waitFor({ timeout: 30_000 });
  await page.screenshot({ path: path.join(ARTIFACTS, "01-login.png") });

  await page.getByPlaceholder("Email").fill(account.email);
  await page.getByPlaceholder("Password").fill(account.password);

  // "Sign in" appears twice: the sign-in/create-account segmented control and
  // the submit button below the password field. The submit button is last.
  await page.getByText("Sign in", { exact: true }).last().click();

  // Signed in: the drawer home screen greets the devotee and asks this.
  await page.getByText("What would you like to do?").waitFor({ timeout: 30_000 });
  await page.screenshot({ path: path.join(ARTIFACTS, "02-home.png") });

  console.log(`signed in as ${account.email}`);
  console.log(`screenshots in ${ARTIFACTS}`);
} catch (error) {
  exitCode = 1;
  console.error(`FAILED: ${error.message}`);
  if (failedRequests.length) console.error(`failed requests:\n  ${failedRequests.join("\n  ")}`);
  if (consoleErrors.length) console.error(`console errors:\n  ${consoleErrors.join("\n  ")}`);
} finally {
  await browser.close();
  await server.close();
}

process.exit(exitCode);
