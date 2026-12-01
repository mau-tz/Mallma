import {
  randomBytes,
  createHash,
  scrypt as scryptCb,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { emptyStore, applyAction } from "../public/model.js";
const scrypt = promisify(scryptCb),
  hash = (v) => createHash("sha256").update(v).digest("hex");
const uuid = () => globalThis.crypto.randomUUID();
function fail(message, status = 400) {
  const e = Error(message);
  e.status = status;
  throw e;
}
function credentials(d) {
  const email = String(d.email || "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180)
    fail("Correo inválido.");
  const password = String(d.password || "");
  if (password.length < 12 || password.length > 128)
    fail("La contraseña debe tener entre 12 y 128 caracteres.");
  return { email, password };
}
async function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  return { salt, digest: (await scrypt(password, salt, 64)).toString("hex") };
}
function publicDb(db, user) {
  const result = structuredClone(db);
  result.users = result.users.map(({ id, name, email, role }) => ({
    id,
    name,
    email,
    role,
  }));
  if (user.role !== "owner") {
    result.users = [];
    result.audit = [];
  }
  return result;
}
export function makeApi(store) {
  async function transact(key, fn) {
    for (let i = 0; i < 8; i++) {
      const old = await store.getWithMetadata(key, { type: "json" });
      const db = old ? structuredClone(old.data) : null;
      const result = await fn(db);
      const write = await store.setJSON(
        key,
        result.data,
        old ? { onlyIfMatch: old.etag } : { onlyIfNew: true },
      );
      if (write.modified) return result.result;
    }
    fail("Otra operación modificó estos datos. Intenta nuevamente.", 409);
  }
  async function throttle(ip) {
    const key =
      "rate/" + hash(ip || "unknown") + "/" + Math.floor(Date.now() / 900000);
    await transact(key, (old) => {
      const n = (old?.n || 0) + 1;
      if (n > 25) fail("Demasiados intentos. Espera 15 minutos.", 429);
      return { data: { n }, result: null };
    });
  }
  async function newSession(user, req) {
    const token = randomBytes(32).toString("hex");
    await store.setJSON("session/" + hash(token), {
      userId: user.id,
      email: user.email,
      tenant: user.tenant,
      expires: Date.now() + 8 * 3600000,
    });
    return (
      "mallma_session=" +
      token +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800" +
      (new URL(req.url).protocol === "https:" ? "; Secure" : "")
    );
  }
  async function current(req) {
    const token = (req.headers.get("cookie") || "").match(
      /(?:^|;\s*)mallma_session=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (!token) return null;
    const session = await store.getWithMetadata("session/" + hash(token), {
      type: "json",
    });
    if (!session || session.data.expires < Date.now()) return null;
    const db = await store.getWithMetadata("tenant/" + session.data.tenant, {
      type: "json",
    });
    const user = db?.data.users.find((u) => u.id === session.data.userId);
    if (!user) return null;
    return {
      user: { ...user, tenant: session.data.tenant },
      db: db.data,
      token,
    };
  }
  return async function handler(req, context = {}) {
    const respond = (value, status = 200, cookie) =>
      new Response(JSON.stringify(value), {
        status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          ...(cookie ? { "Set-Cookie": cookie } : {}),
        },
      });
    try {
      if (req.method !== "POST")
        return respond({ error: "Método no permitido." }, 405);
      const origin = req.headers.get("origin");
      if (origin && origin !== new URL(req.url).origin)
        fail("Origen no autorizado.", 403);
      if (!req.headers.get("content-type")?.startsWith("application/json"))
        fail("Formato no admitido.", 415);
      if (Number(req.headers.get("content-length") || 0) > 32000)
        fail("Solicitud demasiado grande.", 413);
      const raw = await req.text();
      if (raw.length > 32000) fail("Solicitud demasiado grande.", 413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        fail("Solicitud inválida.");
      }
      const { action, data = {} } = body;
      if (["signup", "login"].includes(action)) {
        await throttle(context.ip || "local");
        const { email, password } = credentials(data);
        const authKey = "auth/" + hash(email);
        if (action === "signup") {
          const name = String(data.name || "").trim(),
            storeName = String(data.store || "").trim();
          if (
            !name ||
            name.length > 100 ||
            !storeName ||
            storeName.length > 100
          )
            fail("Ingresa tu nombre y el nombre de la tienda.");
          const tenant = uuid(),
            user = { id: uuid(), name, email, role: "owner", tenant };
          const passwordData = await passwordHash(password);
          const auth = { ...user, ...passwordData };
          const reserved = await store.setJSON(authKey, auth, {
            onlyIfNew: true,
          });
          if (!reserved.modified)
            fail(
              "No se pudo crear la cuenta. Si ya te registraste con ese correo, inicia sesión.",
            );
          const db = emptyStore(storeName);
          db.users.push({ id: user.id, name, email, role: "owner" });
          await store.setJSON("tenant/" + tenant, db, { onlyIfNew: true });
          const cookie = await newSession(user, req);
          return respond({ user, db: publicDb(db, user) }, 200, cookie);
        }
        const found = await store.getWithMetadata(authKey, { type: "json" });
        const expected = found?.data;
        const check = await passwordHash(
          password,
          expected?.salt || "00000000000000000000000000000000",
        );
        if (
          !expected ||
          !timingSafeEqual(
            Buffer.from(check.digest, "hex"),
            Buffer.from(expected.digest, "hex"),
          )
        )
          fail("Correo o contraseña incorrectos.", 401);
        const tenant = await store.getWithMetadata(
          "tenant/" + expected.tenant,
          { type: "json" },
        );
        const member = tenant?.data.users.find((u) => u.id === expected.id);
        if (!member) fail("Acceso no disponible.", 401);
        const user = { ...member, tenant: expected.tenant };
        return respond(
          { user, db: publicDb(tenant.data, user) },
          200,
          await newSession(user, req),
        );
      }
      const session = await current(req);
      if (action === "session")
        return respond(
          session
            ? { user: session.user, db: publicDb(session.db, session.user) }
            : { user: null },
        );
      if (!session) fail("Tu sesión terminó. Vuelve a ingresar.", 401);
      if (action === "logout") {
        await store.delete("session/" + hash(session.token));
        return respond(
          { ok: true },
          200,
          "mallma_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0",
        );
      }
      const { user } = session;
      if (action === "user") {
        if (user.role !== "owner")
          fail("Solo el propietario puede crear usuarios.", 403);
        const { email, password } = credentials(data);
        const name = String(data.name || "").trim();
        if (!name || name.length > 100) fail("Nombre inválido.");
        const role = data.role;
        if (!["owner", "cashier"].includes(role)) fail("Rol inválido.");
        const member = { id: uuid(), email, name, role },
          auth = {
            ...member,
            tenant: user.tenant,
            ...(await passwordHash(password)),
          };
        const written = await store.setJSON("auth/" + hash(email), auth, {
          onlyIfNew: true,
        });
        if (!written.modified) fail("Ese correo ya está registrado.");
        const result = await transact("tenant/" + user.tenant, (db) => {
          if (db.users.length >= 50)
            fail("Se alcanzó el máximo de 50 usuarios por tienda.");
          db.users.push(member);
          db.audit.push({
            id: uuid(),
            action: "user",
            user: user.name,
            date: new Date().toISOString(),
          });
          return {
            data: db,
            result: { result: member, db: publicDb(db, user) },
          };
        });
        return respond(result);
      }
      const result = await transact("tenant/" + user.tenant, (db) => {
        const result = applyAction(db, user, action, data);
        return { data: db, result: { result, db: publicDb(db, user) } };
      });
      return respond(result);
    } catch (err) {
      if (!err.status && !(err instanceof Error))
        return respond({ error: "No se pudo completar la operación." }, 500);
      return respond(
        { error: err.message || "Error inesperado." },
        err.status || 400,
      );
    }
  };
}
