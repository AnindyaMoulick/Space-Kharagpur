#!/usr/bin/env node
// One-time setup for the Darshan → Google Drive integration.
//
// Run it on your own machine, signed in as the account that should OWN the
// photos (mrmoulick123@gmail.com). It does three things:
//
//   1. Walks you through Google's consent screen and exchanges the result for
//      a refresh token — the long-lived credential the backend uses.
//   2. Creates the "Darshan Photos" folder in that account's Drive (or finds
//      the one it created last time — it never makes a second).
//   3. Prints the exact `supabase secrets set` line to paste.
//
// Nothing is written to disk. The refresh token is printed once, to your
// terminal, and belongs in Supabase function secrets — not in this repo, not
// in .env of the mobile app, not in a commit.
//
// Usage (PowerShell):
//   $env:GOOGLE_CLIENT_ID="...apps.googleusercontent.com"
//   $env:GOOGLE_CLIENT_SECRET="GOCSPX-..."
//   node scripts/google-drive-setup.mjs
//
// Usage (bash):
//   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node scripts/google-drive-setup.mjs

import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const PORT = Number(process.env.OAUTH_PORT ?? 53682);
const REDIRECT_URI = `http://localhost:${PORT}`;
const FOLDER_NAME = process.env.DARSHAN_DRIVE_FOLDER_NAME ?? "Darshan Photos";

// drive.file: this integration can only touch files and folders it created
// itself. It cannot read the rest of the account's Drive — which is why the
// folder has to be created here rather than by hand in the Drive web UI.
const SCOPE = "https://www.googleapis.com/auth/drive.file";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error(
    "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first (see docs/google-drive-setup.md, step 3).",
  );
  process.exit(1);
}

const state = randomBytes(16).toString("hex");

const authUrl =
  "https://accounts.google.com/o/oauth2/v2/auth?" +
  new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: SCOPE,
    // offline + consent is what makes Google return a refresh token. Without
    // prompt=consent it only issues one the very first time an account
    // approves the app, so a re-run would hand back nothing.
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();

/**
 * Waits for Google to redirect back to localhost with the authorization code.
 *
 * Only a request actually carrying `code` or `error` counts as the callback.
 * Everything else — the browser's automatic /favicon.ico fetch, a preconnect
 * probe, a security tool scanning the open port — is answered with 204 and
 * ignored. Treating any request as the callback made those noise requests
 * fail the state check and abort the whole flow.
 */
function waitForCode() {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, REDIRECT_URI);
      const code = url.searchParams.get("code");
      const error = url.searchParams.get("error");
      const returnedState = url.searchParams.get("state");

      if (!code && !error) {
        res.writeHead(204).end();
        return;
      }

      const ok = Boolean(code) && returnedState === state;
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        `<html><body style="font-family:system-ui;padding:3rem"><h2>${
          ok ? "Done — you can close this tab." : "Authorization failed. Check the terminal."
        }</h2></body></html>`,
      );
      server.close();

      if (error) return reject(new Error(`Google returned: ${error}`));
      // Guards against a link from an older run of this script being clicked:
      // that URL carries a different state and must not be accepted.
      if (returnedState !== state) return reject(new Error("State mismatch — rerun the script and use its newest URL."));
      resolve(code);
    });

    server.on("error", (err) =>
      reject(
        err.code === "EADDRINUSE"
          ? new Error(`Port ${PORT} is already in use — rerun with OAUTH_PORT set to something else.`)
          : err,
      ),
    );

    // Nothing arrives if the URL is never opened; fail with an explanation
    // rather than hanging until the terminal is killed.
    const timeout = setTimeout(
      () => {
        server.close();
        reject(new Error("Timed out after 5 minutes waiting for the Google redirect."));
      },
      5 * 60 * 1000,
    );
    timeout.unref?.();

    server.listen(PORT);
  });
}

async function exchangeCode(code) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`Token exchange failed: ${JSON.stringify(json)}`);
  if (!json.refresh_token) {
    throw new Error(
      "Google did not return a refresh token. Remove this app at " +
        "https://myaccount.google.com/permissions and run the script again.",
    );
  }
  return json;
}

async function findOrCreateFolder(accessToken) {
  const query =
    `name = '${FOLDER_NAME.replace(/'/g, "\\'")}' and ` +
    "mimeType = 'application/vnd.google-apps.folder' and trashed = false";

  const search = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const found = await search.json();
  if (found.files?.length) {
    console.log(`\nFound an existing "${FOLDER_NAME}" folder — reusing it, not creating a second.`);
    return found.files[0].id;
  }

  const created = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  const json = await created.json();
  if (!created.ok) throw new Error(`Folder create failed: ${JSON.stringify(json)}`);
  console.log(`\nCreated "${FOLDER_NAME}" in that account's Drive.`);
  return json.id;
}

console.log("\n1. Open this URL and approve as the account that should own the photos:\n");
console.log(authUrl);
console.log("\n2. Waiting for the redirect back to " + REDIRECT_URI + " …");

const code = await waitForCode();
const tokens = await exchangeCode(code);
const folderId = await findOrCreateFolder(tokens.access_token);

console.log("\n=== Paste this, then delete it from your terminal history ===\n");
console.log(
  [
    "supabase secrets set \\",
    `  GOOGLE_CLIENT_ID="${CLIENT_ID}" \\`,
    '  GOOGLE_CLIENT_SECRET="<the client secret you exported>" \\',
    `  GOOGLE_REFRESH_TOKEN="${tokens.refresh_token}" \\`,
    `  DARSHAN_DRIVE_FOLDER_ID="${folderId}" \\`,
    '  DARSHAN_DRIVE_FOLDER_LAYOUT="year-month"',
  ].join("\n"),
);
console.log("\nThe refresh token above is a credential. It goes to Supabase and nowhere else.\n");
