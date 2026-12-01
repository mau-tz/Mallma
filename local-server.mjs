import http from "node:http";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  unlinkSync,
} from "node:fs";
import { resolve, extname } from "node:path";
import { createHash } from "node:crypto";
import { makeApi } from "./lib/api.mjs";
const port = Number(process.env.PORT || 4173);
const root = resolve("public"),
  dataRoot = resolve(".local-data");
mkdirSync(dataRoot, { recursive: true });
const file = (k) =>
  resolve(dataRoot, createHash("sha256").update(k).digest("hex") + ".json");
const read = (k) =>
  existsSync(file(k)) ? JSON.parse(readFileSync(file(k), "utf8")) : null;
const store = {
  async getWithMetadata(k) {
    return read(k);
  },
  async setJSON(k, data, opts = {}) {
    const old = read(k);
    if (
      (opts.onlyIfNew && old) ||
      (opts.onlyIfMatch && old?.etag !== opts.onlyIfMatch)
    )
      return { modified: false };
    const etag = globalThis.crypto.randomUUID();
    writeFileSync(file(k), JSON.stringify({ data, etag }));
    return { modified: true, etag };
  },
  async delete(k) {
    if (existsSync(file(k))) unlinkSync(file(k));
  },
};
const api = makeApi(store),
  types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
  };
const server = http.createServer(async (req, res) => {
  try {
const url = new URL(
  req.url,
  process.env.RENDER_EXTERNAL_URL || "http://localhost:" + port
);    if (url.pathname === "/.netlify/functions/api") {
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 32000) {
          res.writeHead(413);
          res.end();
          return;
        }
        chunks.push(chunk);
      }
      const response = await api(
        new Request(url, {
          method: req.method,
          headers: req.headers,
          body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
        }),
        { ip: req.socket.remoteAddress },
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    const path = resolve(
      root,
      "." +
        decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!path.startsWith(root + "\\") && !path.startsWith(root + "/")) {
      res.writeHead(403);
      res.end();
      return;
    }
    const body = readFileSync(path);
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("No encontrado");
  }
});
server.listen(port, "0.0.0.0", () =>
  console.log("Mallma disponible en el puerto " + port),
);