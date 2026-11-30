import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
for (const path of [
  "public/index.html",
  "public/style.css",
  "public/app.js",
  "public/finance.js",
  "public/model.js",
  "public/favicon.svg",
  "netlify/functions/api.mjs",
])
  if (!existsSync(path)) throw Error("Archivo faltante: " + path);
for (const path of [
  "public/app.js",
  "public/experience.js",
  "public/finance.js",
  "public/model.js",
  "lib/api.mjs",
  "netlify/functions/api.mjs",
])
  execFileSync(process.execPath, ["--check", path]);
const html = readFileSync("public/index.html", "utf8");
for (const match of html.matchAll(/(?:src|href)="(\/[^"#]+)"/g))
  if (!existsSync("public" + match[1]))
    throw Error("Recurso faltante: " + match[1]);
console.log(
  "Mallma validado: aplicación pública y función API listas para Netlify.",
);
