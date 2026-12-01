// Servidor local de Mallma, para desarrollo y pruebas en tu computadora.
// En producción se usa Netlify: allí la API corre como función con Netlify Blobs
// y los datos son permanentes.
//
// Uso:  npm start   (o: node local-server.mjs)
// Variables de entorno opcionales:
//   PORT   puerto de escucha (por defecto 4173)
//   HOST   dirección de escucha (por defecto 127.0.0.1, solo tu computadora)
// Los datos se guardan en la carpeta .local-data.
import http from "node:http";
import {
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
  mkdirSync,
  unlinkSync,
} from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, relative, isAbsolute, join } from "node:path";
import { createHash } from "node:crypto";
import { makeApi } from "./lib/api.mjs";

const port = Number(process.env.PORT || 4173);
const root = resolve("public");
const dataRoot = resolve(".local-data");
const host = process.env.HOST || "127.0.0.1";
const API_PATHS = new Set(["/.netlify/functions/api", "/api"]);
const MAX_BODY = 32000;

mkdirSync(dataRoot, { recursive: true });

// ---------- Almacenamiento en archivos (misma interfaz que Netlify Blobs) ----------
// Las operaciones son síncronas a propósito: en un solo proceso de Node eso
// garantiza que "solo si es nuevo" y "solo si coincide la versión" sean atómicas.
const file = (k) =>
  join(dataRoot, createHash("sha256").update(k).digest("hex") + ".json");
function read(k) {
  const f = file(k);
  if (!existsSync(f)) return null;
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    console.error("Archivo de datos dañado, se ignora:", f);
    return null;
  }
}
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
    const f = file(k);
    const tmp = f + "." + process.pid + ".tmp";
    // Se escribe en un temporal y se renombra: un corte de luz no deja
    // un archivo a medias.
    writeFileSync(tmp, JSON.stringify({ data, etag }));
    renameSync(tmp, f);
    return { modified: true, etag };
  },
  async delete(k) {
    const f = file(k);
    if (existsSync(f)) unlinkSync(f);
  },
};
const api = makeApi(store);

// ---------- Cabeceras de seguridad (las mismas que netlify.toml) ----------
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

const send = (res, status, body = "", headers = {}) => {
  res.writeHead(status, { ...securityHeaders, ...headers });
  res.end(body);
};
const sendJson = (res, status, value) =>
  send(res, status, JSON.stringify(value), {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });

// IP del visitante, usada por el límite de intentos de acceso.
const clientIp = (req) => req.socket.remoteAddress || "local";

async function readBody(req) {
  if (Number(req.headers["content-length"] || 0) > MAX_BODY) return null;
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function handleApi(req, res, url) {
  const body = req.method === "POST" ? await readBody(req) : undefined;
  if (body === null) return sendJson(res, 413, { error: "Solicitud demasiado grande." });
  const response = await api(
    new Request(url, { method: req.method, headers: req.headers, body }),
    { ip: clientIp(req) },
  );
  const headers = Object.fromEntries(response.headers);
  res.writeHead(response.status, { ...securityHeaders, ...headers });
  res.end(await response.text());
}

// Devuelve la ruta del archivo dentro de public/ o null si intenta salirse.
function resolveStatic(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const target = resolve(root, "." + (decoded === "/" ? "/index.html" : decoded));
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  return target;
}

async function handleStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD")
    return send(res, 405, "Método no permitido.", { Allow: "GET, HEAD, POST" });
  const target = resolveStatic(url.pathname);
  if (!target) return send(res, 403, "Prohibido.");
  let path = target;
  let info = await stat(path).catch(() => null);
  if (info?.isDirectory()) {
    path = join(path, "index.html");
    info = await stat(path).catch(() => null);
  }
  // Como en Netlify (/* → /index.html): las rutas sin extensión devuelven la
  // aplicación; un archivo con extensión que no existe es un 404 real.
  if (!info?.isFile()) {
    if (extname(url.pathname)) return send(res, 404, "No encontrado.");
    path = join(root, "index.html");
  }
  const type = types[extname(path)] || "application/octet-stream";
  const content = await readFile(path);
  send(res, 200, req.method === "HEAD" ? "" : content, {
    "Content-Type": type,
    "Content-Length": content.length,
    // Los archivos de la aplicación se revalidan siempre, para que un
    // despliegue nuevo se vea sin vaciar la caché del navegador.
    "Cache-Control": "no-cache",
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
    if (url.pathname === "/healthz") return sendJson(res, 200, { ok: true });
    if (API_PATHS.has(url.pathname)) return await handleApi(req, res, url);
    return await handleStatic(req, res, url);
  } catch (err) {
    console.error("Error atendiendo", req.method, req.url, err);
    if (!res.headersSent) sendJson(res, 500, { error: "Error interno del servidor." });
    else res.end();
  }
});

server.listen(port, host, () => {
  console.log("Mallma disponible en http://" + (host === "127.0.0.1" ? "localhost" : host) + ":" + port);
  console.log("Datos guardados en: " + dataRoot);
});

for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
