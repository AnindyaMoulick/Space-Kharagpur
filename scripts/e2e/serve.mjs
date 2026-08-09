// Minimal static file server for the `expo export -p web` output.
//
// The export is a static site (app.json sets web.output = "static"), so it
// needs nothing more than correct content types plus an SPA-style fallback:
// expo-router does client-side routing, and a deep link like /seva/123 has no
// matching file on disk.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
};

async function resolveFile(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const candidates = [
    path.join(root, decoded),
    path.join(root, `${decoded}.html`),
    path.join(root, decoded, "index.html"),
    path.join(root, "index.html"), // SPA fallback
  ];
  for (const candidate of candidates) {
    // Refuse anything that escapes the export directory via ../ segments.
    if (!candidate.startsWith(root)) continue;
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

export function startServer({ root, port = 0 }) {
  const absoluteRoot = path.resolve(root);
  const server = createServer(async (req, res) => {
    const file = await resolveFile(absoluteRoot, req.url ?? "/");
    if (!file) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    createReadStream(file).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      const { port: boundPort } = server.address();
      resolve({
        url: `http://127.0.0.1:${boundPort}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

// `node scripts/e2e/serve.mjs [port]` runs it standalone, for poking at the
// built site by hand.
if (import.meta.url === `file://${process.argv[1]}`) {
  const root = path.resolve(import.meta.dirname, "../../apps/mobile/dist");
  const { url } = await startServer({ root, port: Number(process.argv[2] ?? 8080) });
  // eslint-disable-next-line no-console
  console.log(`serving ${root} at ${url}`);
}
