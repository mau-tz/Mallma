import { experience } from "./experience.js";
import {
  money,
  today,
  quote,
  ledger,
  registerPayment,
  cycle,
  addMonths,
} from "./finance.js";
import { demoStore, emptyStore, applyAction, uid } from "./model.js";
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const sol = (v) =>
    new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: "PEN",
    }).format(v || 0),
  pct = (v) =>
    v == null
      ? "No calculable"
      : (v * 100).toLocaleString("es-PE", { maximumFractionDigits: 4 }) + " %",
  pct7 = (v) =>
    v == null
      ? "No calculable"
      : (v * 100).toLocaleString("es-PE", {
          minimumFractionDigits: 7,
          maximumFractionDigits: 7,
        }) + " %",
  fmt = (d) => (d ? d.split("-").reverse().join("/") : "—"),
  initials = (n) =>
    n
      .split(" ")
      .slice(0, 2)
      .map((s) => s[0])
      .join("");
const paths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  box: "m12 3 9 5-9 5-9-5 9-5 M3 8v9l9 5 9-5V8 M12 13v9 M7.5 5.5l9 5",
  credit: "M3 5h18v14H3z M3 10h18 M6 15h4",
  calendar: "M3 5h18v16H3z M7 3v4 M17 3v4 M3 11h18 M7 15h3 M14 15h3",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
  plus: "M12 5v14 M5 12h14",
  arrow: "M5 12h14 M14 7l5 5-5 5",
  check: "m5 12 4 4 10-10",
  wallet: "M3 5h17v15H3z M15 10h7v6h-7z",
  clock: "M12 8v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  shield: "m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6z m-4 10 3 3 5-6",
  logout: "M9 3H3v18h6 M10 12h12 M17 7l5 5-5 5",
  print: "M6 8V3h12v5 M6 17H3V8h18v9h-3 M6 14h12v8H6z",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  trend: "m3 17 6-6 4 4 8-10 M15 5h6v6",
  search: "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  file: "M14 2H4v20h16V8z M14 2v6h6 M8 12h8 M8 16h8",
};
const icon = (n) =>
  `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${paths[n] || paths.file}"/></svg></span>`;
let db,
  user,
  mode = "server",
  page = "dashboard",
  selected = "",
  draft = null,
  currentQuote = null,
  lastReceipt = null,
  loginView = "login",
  demoIndex = 0,
  query = "",
  statusFilter = "all";
const demoDbs = [demoStore(), emptyStore("Tienda Los Olivos")];
demoDbs[1].users = demoDbs[0].users;
const titles = {
  dashboard: "Vista general",
  clients: "Clientes",
  client: "Detalle del cliente",
  products: "Productos / servicios",
  sale: "Nueva venta al crédito",
  summary: "Hoja resumen del crédito",
  credits: "Créditos y cuentas por cobrar",
  cycles: "Ciclos de corte",
  debt: "Detalle del crédito",
  receipt: "Pago registrado",
  settings: "Configuración financiera",
  users: "Usuarios y tienda",
  privacy: "Privacidad y seguridad",
};
const button = (label, action, cls = "primary", extra = "") =>
  `<button type="button" class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;
const badge = (s) => `<span class="badge ${esc(s)}">${esc(s)}</span>`;
const row = (label, value) =>
  `<div class="summary-line"><span>${label}</span><b>${value}</b></div>`;
const panel = (title, body, sub = "", action = "") =>
  `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${action}</div>${body}</section>`;
const stat = (label, value, note, i = "wallet", cls = "") =>
  `<div class="stat ${cls}"><div class="stat-top">${label}${icon(i)}</div><b>${value}</b><small>${note}</small></div>`;
const field = (name, label, value = "", type = "text", help = "", attrs = "") =>
  `<div class="field"><label for="${name}">${label}</label>${
    type === "password"
      ? `<div class="pass-wrap"><input id="${name}" name="${name}" type="password" value="${esc(value)}" ${attrs}><button type="button" class="pass-toggle" data-toggle-pass="${name}" aria-label="Mostrar contraseña" aria-pressed="false"><svg class="eye-on" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg><svg class="eye-off" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-7 0-11-7-11-7a19.8 19.8 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a19.8 19.8 0 0 1-3.17 4.19M1 1l22 22"/></svg></button></div>`
      : `<input id="${name}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`
  }${help ? `<small>${help}</small>` : ""}</div>`;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-toggle-pass]");
  if (!b) return;
  const input = document.getElementById(b.dataset.togglePass);
  if (!input) return;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  b.setAttribute("aria-pressed", String(show));
  b.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
  b.querySelector(".eye-on").hidden = show;
  b.querySelector(".eye-off").hidden = !show;
});
const select = (name, label, options, value, help = "", attrs = "") =>
  `<div class="field"><label for="${name}">${label}</label><select id="${name}" name="${name}" ${attrs}>${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>${help ? `<small>${help}</small>` : ""}</div>`;
const table = (heads, rows, empty = "Todavía no hay registros.") =>
  rows.length
    ? `<div class="table-wrap"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<div class="empty">${empty}</div>`;
const clientName = (id) =>
  db.clients.find((c) => c.id === id)?.name || "Cliente";
const clientCredits = (id) => db.credits.filter((c) => c.clientId === id);
const used = (id) =>
  money(clientCredits(id).reduce((s, c) => s + ledger(c).principal, 0));
function toast(s) {
  $("#toast").textContent = s;
  $("#toast").style.display = "block";
  setTimeout(() => ($("#toast").style.display = "none"), 4200);
}
async function api(action, data = {}) {
  let response;
  try {
    response = await fetch("/.netlify/functions/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, data }),
    });
  } catch {
    throw Error(
      "No se pudo conectar. Revisa tu conexión e inténtalo otra vez.",
    );
  }
  let r;
  try {
    r = await response.json();
  } catch {
    throw Error(
      "El servidor no está disponible. Puedes entrar a la demostración.",
    );
  }
  if (!response.ok)
    throw Error(r.error || "No se pudo completar la operación.");
  return r;
}
async function mutate(action, data) {
  if (mode === "demo") {
    if (action === "user") {
      if (user.role !== "owner")
        throw Error("Solo el propietario puede crear usuarios.");
      const u = {
        id: uid(),
        name: data.name,
        email: data.email,
        role: data.role,
      };
      db.users.push(u);
      return u;
    }
    return applyAction(db, user, action, data);
  }
  const result = await api(action, data);
  db = result.db;
  return result.result;
}
function navigate(next, id = "") {
  page = next;
  selected = id;
  query = "";
  statusFilter = "all";
  render();
  window.scrollTo(0, 0);
}
function header(title, sub, actions = "") {
  return `<div class="page-head"><div><div class="eyebrow">Mallma / ${esc(titles[page] || "Gestión comercial")}</div><h1>${title}</h1><p class="sub">${sub}</p></div><div class="actions">${actions}</div></div>`;
}
function render() {
  if (!user) {
    renderLogin();
    return;
  }
  const nav = [
    ["dashboard", "grid", "Vista general"],
    ["clients", "users", "Clientes"],
    ["products", "box", "Productos / servicios"],
    ["sale", "plus", "Nueva venta"],
    ["credits", "credit", "Cuentas por cobrar"],
    ["cycles", "calendar", "Ciclos de corte"],
  ];
  $("#app").innerHTML =
    `<div class="layout"><aside class="sidebar"><div class="logo"><img src="/favicon.svg" alt="">mallma<small></small></div><div class="store-label">Tienda activa</div><div class="store-name">${esc(db.name)} ${icon("box")}</div><div class="navlabel">TU NEGOCIO</div><nav class="nav" aria-label="Navegación principal">${nav.map(([key, i, label]) => `<button data-nav="${key}" class="${page === key ? "active" : ""}">${icon(i)}${label}</button>`).join("")}<div class="navlabel">ADMINISTRACIÓN</div>${user.role === "owner" ? `<button data-nav="settings" class="${page === "settings" ? "active" : ""}">${icon("settings")}Configuración</button><button data-nav="users" class="${page === "users" ? "active" : ""}">${icon("users")}Usuarios y tienda</button>` : ""}<button data-nav="privacy">${icon("shield")}Privacidad</button></nav><div class="sidebar-bottom"><div class="security-note">${icon("shield")} Tu negocio, en orden.<br>Crédito comercial con claridad.</div><nav class="nav"><button data-action="logout">${icon("logout")}Cerrar sesión</button></nav></div></aside><div class="main"><header class="topbar"><button class="mobile-menu" data-action="menu" aria-label="Abrir menú">${icon("menu")}</button><span class="breadcrumb">Mi negocio <span aria-hidden="true"> / </span> <strong>${esc(titles[page])}</strong></span><div class="topright"><span class="badge green">● ${mode === "demo" ? "Demostración" : "Tienda conectada"}</span><span class="avatar">${esc(initials(user.name))}</span><div class="identity">${esc(user.name)}<small>${user.role === "owner" ? "Propietario" : "Cajero"}</small></div></div></header>${mode === "demo" ? `<div class="banner demo">Datos ficticios · Los cambios duran esta sesión. <button class="link" data-action="switch-demo">Cambiar tienda</button><button class="link" data-action="switch-role">Probar rol ${user.role === "owner" ? "Cajero" : "Propietario"}</button></div>` : ""}<main class="content"><div class="print-title">MALLMA · ${esc(db.name)}</div>${content()}</main></div></div>`;
  bind();
}
function renderLogin() {
  const signup = loginView === "signup";
  $("#app").innerHTML =
    `<div class="login"><section class="login-art"><div class="logo"><img src="/favicon.svg" alt="">mallma</div><h1>Vende a crédito.<br>Cobra con <em>control.</em></h1><p>Tu negocio merece más que un cuaderno. Organiza tus clientes, créditos y pagos en un solo lugar.</p><div class="benefit">${icon("check")}Cada compra y cada pago, registrados.</div><div class="benefit">${icon("check")}Cuotas, intereses y fechas claras.</div><div class="benefit">${icon("check")}La información de tu tienda, separada.</div><footer>HECHO PARA EL DÍA A DÍA DE TU NEGOCIO</footer></section><section class="login-form"><div class="login-box"><div class="login-kicker"><span class="status-dot"></span><span>Acceso seguro</span><small>Sesión protegida</small></div><div class="eyebrow">BIENVENIDO A MALLMA</div><h1>${signup ? "Empieza con tu tienda" : "Qué bueno verte de nuevo"}</h1><p class="sub">${signup ? "Crea tu acceso de propietario y registra tu negocio." : "Ingresa para tener tus cuentas bajo control."}</p><form id="auth-form">${signup ? field("name", "Tu nombre", "", "text", "", 'required maxlength="100"') + field("store", "Nombre de tu tienda", "", "text", "", 'required maxlength="100"') : ""}${field("email", "Correo electrónico", "", "email", "", 'required autocomplete="username"')}${field("password", "Contraseña", "", "password", signup ? "Usa al menos 12 caracteres." : "", 'required minlength="12" maxlength="128" autocomplete="' + (signup ? "new-password" : "current-password") + '"')}<div id="form-error"></div><button class="btn primary" type="submit">${signup ? "Crear mi tienda" : "Ingresar a mi tienda"} ${icon("arrow")}</button></form><p class="center sub mt">${signup ? "¿Ya tienes una cuenta?" : "¿Tu primera vez aquí?"} <button class="link" data-action="auth-toggle">${signup ? "Inicia sesión" : "Crea tu tienda"}</button></p><div class="divider">CONOCE CÓMO FUNCIONA</div>${button("Explorar demostración", "demo", "secondary")}<p class="footer-note center">La demostración utiliza información ficticia.<br>Tus contraseñas se protegen mediante hash; nunca se guardan en texto plano.</p></div></section></div>`;
  bind();
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter;
    b.disabled = true;
    try {
      const r = await api(
        signup ? "signup" : "login",
        Object.fromEntries(new FormData(e.target)),
      );
      db = r.db;
      user = r.user;
      mode = "server";
      navigate("dashboard");
    } catch (err) {
      $("#form-error").innerHTML =
        `<div class="error">${esc(err.message)}</div>`;
      b.disabled = false;
    }
  };
}
function content() {
  return (
    {
      dashboard,
      clients,
      client: clientDetail,
      products,
      sale,
      summary,
      credits,
      cycles,
      debt,
      receipt,
      settings,
      users,
      privacy,
    }[page] || dashboard
  )();
}
function creditRows(items) {
  return items.map((c) => {
    const l = ledger(c);
    return [
      `<div class="person"><span class="avatar">${esc(initials(clientName(c.clientId)))}</span><div><b>${esc(clientName(c.clientId))}</b><small>${esc(c.description)}</small></div></div>`,
      c.quote.mode === "account" ? "Cuenta corriente" : "En cuotas",
      fmt(c.quote.cut),
      sol(l.principal),
      sol(l.interest),
      sol(l.mora),
      `<strong>${sol(l.balance)}</strong>`,
      badge(l.state),
      `<button class="link" data-nav="debt" data-id="${c.id}">Ver detalle →</button>`,
    ];
  });
}
function dashboard() {
  const all = db.credits.map((c) => ({ ...ledger(c), credit: c }));
  const balance = money(all.reduce((s, l) => s + l.balance, 0)),
    mora = money(all.reduce((s, l) => s + l.mora, 0)),
    payments = money(
      db.credits
        .flatMap((c) => c.payments)
        .filter((p) => p.date.slice(0, 7) === today().slice(0, 7))
        .reduce((s, p) => s + p.amount, 0),
    ),
    overdue = all.filter((l) => l.state === "Vencida");
  const months = Array.from({ length: 6 }, (_, i) =>
    addMonths(today(), i - 5, 1),
  );
  const values = months.map((m) =>
    db.credits
      .filter((c) => c.quote.purchase.slice(0, 7) === m.slice(0, 7))
      .reduce((s, c) => s + c.quote.list, 0),
  );
  const max = Math.max(1, ...values);
  return (
    header(
      `Tu negocio, de un vistazo`,
      `Bienvenido, ${esc(user.name.split(" ")[0])}. Esto es lo que sucede con tus créditos.`,
      button(icon("plus") + "Nueva venta", "new-sale"),
    ) +
    `<div class="stats">${stat("Saldo por cobrar", sol(balance), "Capital + intereses pendientes", "wallet")}${stat("Cobrado este mes", sol(payments), "Pagos registrados en el período", "trend")}${stat("Créditos vencidos", overdue.length, `${sol(mora)} de interés moratorio`, "clock", "red")}${stat("Clientes registrados", db.clients.length, "Tu cartera de clientes", "users", "blue")}</div><div class="split">${panel("Ventas al crédito", '<div class="panel-body"><div class="chart">' + values.map((v, i) => `<div class="bar-wrap"><span>${sol(v)}</span><div class="bar ${i === 5 ? "" : "alt"}" data-height="${Math.max(1, (v / max) * 130)}"></div><small>${new Date(months[i] + "T12:00:00").toLocaleDateString("es-PE", { month: "short" })}</small></div>`).join("") + '</div><div class="legend"><span><i class="dot"></i>Capital de compras al crédito</span><span>Últimos 6 meses</span></div></div>', "La actividad de tu negocio, mes a mes", badge("PEN · S/"))}${panel(
      "Requieren tu atención",
      `<div class="panel-body">${
        overdue.length
          ? overdue
              .slice(0, 3)
              .map(
                (l) =>
                  `<div class="mini-list"><div><strong>${esc(clientName(l.credit.clientId))}</strong><p>${l.overdueDays} días de atraso · ${sol(l.balance)}</p></div><button class="link" data-nav="debt" data-id="${l.credit.id}">Revisar →</button></div>`,
              )
              .join("")
          : '<div class="empty">Todo al día. No hay créditos vencidos.</div>'
      }</div>`,
      "Seguimiento de pagos vencidos",
    )}</div>${panel("Créditos recientes", table(["Cliente", "Modalidad", "Corte", "Capital pendiente", "Interés pendiente", "Mora", "Saldo total", "Estado", ""], creditRows([...db.credits].reverse().slice(0, 5))), "Las últimas operaciones de tu tienda", '<button class="link" data-nav="credits">Ver todos →</button>')}<div class="banner">${icon("shield")}<div><strong>Más claridad en cada venta.</strong> Revisa la hoja resumen y el cronograma con tu cliente antes de confirmar un crédito.</div></div>`
  );
}
function clients() {
  return (
    header(
      "Tus clientes",
      "Conoce su historial y mantén su línea de crédito bajo control.",
      button(icon("plus") + "Nuevo cliente", "new-client"),
    ) +
    panel(
      "Cartera de clientes",
      `<div class="panel-body toolbar"><input id="search" type="search" aria-label="Buscar cliente" placeholder="Buscar por nombre o DNI…" value="${esc(query)}"></div><div id="results">${clientTable()}</div>`,
      `${db.clients.length} clientes registrados`,
    )
  );
}
function clientTable() {
  return table(
    [
      "Cliente",
      "DNI",
      "Línea total",
      "Utilizada",
      "Disponible",
      "Créditos",
      "",
    ],
    db.clients
      .filter((c) =>
        (c.name + " " + c.dni).toLowerCase().includes(query.toLowerCase()),
      )
      .map((c) => [
        `<div class="person"><span class="avatar">${esc(initials(c.name))}</span><b>${esc(c.name)}</b></div>`,
        esc(c.dni) || "—",
        sol(c.limit),
        sol(used(c.id)),
        `<strong>${sol(c.limit - used(c.id))}</strong>`,
        clientCredits(c.id).length,
        `<button class="link" data-nav="client" data-id="${c.id}">Ver cliente →</button>`,
      ]),
  );
}
function clientDetail() {
  const c = db.clients.find((c) => c.id === selected);
  if (!c) return '<div class="empty">Cliente no encontrado.</div>';
  const cc = clientCredits(c.id),
    payments = cc.flatMap((cr) =>
      cr.payments.map((p) => ({ ...p, creditId: cr.id })),
    );
  return (
    header(
      esc(c.name),
      "Historial crediticio y disponibilidad de su línea.",
      button(
        icon("plus") + "Nueva venta",
        "new-sale",
        "primary",
        `data-client="${c.id}"`,
      ),
    ) +
    `<div class="stats">${stat("Línea total", sol(c.limit), "Límite autorizado", "credit")}${stat("Línea utilizada", sol(used(c.id)), "Principal pendiente, incluida gracia", "wallet")}${stat("Disponible", sol(c.limit - used(c.id)), "Para nuevas compras", "check")}${stat("Créditos vencidos", cc.filter((cr) => ledger(cr).state === "Vencida").length, "Al día de hoy", "clock", "red")}</div>${panel("Información del cliente", `<div class="panel-body detail-grid">${row("DNI", esc(c.dni) || "No registrado")}${row("Teléfono", esc(c.phone) || "No registrado")}${row("Dirección", esc(c.address) || "No registrada")}</div>`)}${panel("Historial de créditos", table(["Cliente", "Modalidad", "Corte", "Capital pendiente", "Interés pendiente", "Mora", "Saldo", "Estado", ""], creditRows(cc)))}${panel(
      "Pagos realizados",
      table(
        ["Fecha", "Importe", "Mora", "Interés", "Capital", "Medio"],
        payments.map((p) => [
          fmt(p.date),
          sol(p.amount),
          sol(p.allocation.mora),
          sol(p.allocation.interest),
          sol(p.allocation.principal),
          esc(p.method),
        ]),
      ),
    )}`
  );
}
function products() {
  return (
    header(
      "Productos y servicios",
      "Precios claros para ventas al contado y al crédito.",
      button(icon("plus") + "Nuevo producto / servicio", "new-product"),
    ) +
    panel(
      "Catálogo",
      table(
        [
          "Producto / servicio",
          "Tipo",
          "Precio contado",
          "Precio lista a crédito",
          "Diferencia",
        ],
        db.products.map((p) => [
          `<strong>${esc(p.name)}</strong>`,
          badge(p.kind === "service" ? "Servicio" : "Producto"),
          sol(p.cash),
          sol(p.list),
          sol(p.list - p.cash),
        ]),
      ),
      `${db.products.length} registros`,
    )
  );
}
function makeDraft(clientId) {
  return upgraded.makeDraft(clientId);
}
function sale() {
  return upgraded.sale();
}
function schedule(q, actual) {
  return upgraded.schedule(q, actual);
}
function calculations(q) {
  return upgraded.calculations(q);
}
function summary() {
  return upgraded.summary();
}
function credits() {
  return (
    header(
      "Créditos y cuentas por cobrar",
      "Consulta saldos, vencimientos y pagos de cada operación.",
      button(icon("plus") + "Nueva venta", "new-sale"),
    ) +
    panel(
      "Todas las operaciones",
      `<div class="panel-body toolbar"><input id="search" aria-label="Buscar crédito por cliente" placeholder="Buscar cliente…" type="search" value="${esc(query)}"><select id="status-filter" aria-label="Filtrar por estado"><option value="all">Todos los estados</option>${["Pendiente", "Pagada", "Vencida"].map((s) => `<option ${s === statusFilter ? "selected" : ""}>${s}</option>`).join("")}</select></div><div id="results">${creditTable()}</div>`,
    )
  );
}
function creditTable() {
  return table(
    [
      "Cliente",
      "Modalidad",
      "Corte",
      "Capital pendiente",
      "Interés pendiente",
      "Mora",
      "Saldo total",
      "Estado",
      "",
    ],
    creditRows(
      db.credits.filter(
        (c) =>
          clientName(c.clientId).toLowerCase().includes(query.toLowerCase()) &&
          (statusFilter === "all" || ledger(c).state === statusFilter),
      ),
    ),
  );
}
function cycles() {
  const groups = new Map();
  for (const c of db.credits.filter((c) => c.quote.mode === "account")) {
    const key = c.clientId + c.quote.cut;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  return (
    header(
      "Ciclos de corte y estado de cuenta",
      "Compras en cuenta corriente agrupadas por cliente y fecha de corte.",
      button(icon("print") + "Imprimir", "print", "secondary"),
    ) +
    `<div class="banner">${icon("calendar")}Corte: día ${db.settings.cutDay} · Pago: día ${db.settings.payDay}. Las compras posteriores al corte pasan al siguiente ciclo.</div><div class="mt">${
      groups.size
        ? [...groups.values()]
            .sort((a, b) => b[0].quote.cut.localeCompare(a[0].quote.cut))
            .map((cc) => {
              const first = cc[0],
                cap = cc.reduce((s, c) => s + c.quote.list, 0),
                interest = cc.reduce((s, c) => s + (c.quote.effectiveInterest ?? c.quote.total - c.quote.list), 0),
                mora = cc.reduce((s, c) => s + ledger(c).mora, 0),
                balance = cc.reduce((s, c) => s + ledger(c).balance, 0);
              return `<details class="cycle-card"><summary><span>${esc(clientName(first.clientId))} · Corte ${fmt(first.quote.cut)}</span><span>${sol(balance)}</span></summary><p class="sub mt">Vencimiento ${fmt(first.quote.due)} · ${cc.length} compras</p>${table(
                [
                  "Compra",
                  "Descripción",
                  "Capital gastado",
                  "Interés",
                  "Mora pendiente",
                  "Saldo",
                  "",
                ],
                cc.map((c) => [
                  fmt(c.quote.purchase),
                  esc(c.description),
                  sol(c.quote.list),
                  sol((c.quote.effectiveInterest ?? c.quote.total - c.quote.list)),
                  sol(ledger(c).mora),
                  sol(ledger(c).balance),
                  `<button class="link" data-nav="debt" data-id="${c.id}">Detalle →</button>`,
                ]),
              )}<div class="detail-grid">${row("Capital del ciclo", sol(cap))}${row("Interés efectivo previsto", sol(interest))}${row("Mora pendiente", sol(mora))}${row("Total previsto sin mora", sol(cap + interest))}${row("Saldo actual del ciclo", sol(balance))}</div></details>`;
            })
            .join("")
        : '<div class="empty">Registra una venta en cuenta corriente para crear el primer ciclo.</div>'
    }</div>${panel(
      "Cuotas con vencimiento",
      table(
        [
          "Cliente",
          "Corte de origen",
          "Cuota",
          "Fecha de pago",
          "Pendiente",
          "Estado",
        ],
        db.credits
          .filter((c) => c.quote.mode === "installments")
          .flatMap((c) =>
            ledger(c)
              .rows.filter((r) => r.grace !== "T")
              .map((r) => [
              esc(clientName(c.clientId)),
              fmt(c.quote.cut),
              r.n,
              fmt(r.due),
              sol(r.remaining),
              badge(
                r.grace === "T"
                  ? "Sin pago"
                  : r.remaining < 0.01
                    ? "Pagada"
                    : r.overdueDays
                      ? "Vencida"
                      : "Pendiente",
              ),
            ]),
          ),
      ),
      "Las cuotas conservan su cronograma individual.",
    )}`
  );
}
function debt() {
  return upgraded.debt();
}
function receipt() {
  if (!lastReceipt)
    return '<div class="empty">No hay un pago seleccionado.</div>';
  const p = lastReceipt,
    c = db.credits.find((c) => c.id === p.creditId);
  return `<div class="receipt panel"><div class="panel-body"><div class="success-mark">✓</div><div class="eyebrow">PAGO REGISTRADO</div><h1>Todo queda en orden.</h1><p class="sub">${esc(clientName(c.clientId))} · ${fmt(p.date)}</p><div class="summary-total"><small>Importe recibido</small><b>${sol(p.amount)}</b></div><h3 class="mt">Así se aplicó el pago</h3>${row("1. Interés moratorio", sol(p.allocation.mora))}${row("2. Interés efectivo", sol(p.allocation.interest))}${row("3. Capital", sol(p.allocation.principal))}${row("Saldo actualizado", sol(ledger(c).balance))}${row("Medio de pago", esc(p.method))}<div class="actions mt no-print">${button("Volver al crédito", "receipt-back", "primary")}${button(icon("print") + "Imprimir constancia", "print", "secondary")}</div><p class="footer-note">Constancia interna de pago · ${esc(p.id)}</p></div></div>`;
}
function settings() {
  return upgraded.settings();
}
function users() {
  if (user.role !== "owner")
    return '<div class="empty">Acceso exclusivo del propietario.</div>';
  return (
    header(
      "Usuarios y tienda",
      "Acceso por rol y datos separados para cada negocio.",
      button(icon("plus") + "Crear usuario", "new-user"),
    ) +
    panel(
      "Tienda activa",
      `<div class="panel-body">${row("Nombre del negocio", esc(db.name))}${row("Acceso actual", "Propietario")}<div class="banner">${icon("shield")}Cada cuenta pertenece a una tienda. El servidor determina la tienda y el rol a partir de la sesión.</div></div>`,
    ) +
    panel(
      "Equipo de trabajo",
      table(
        ["Nombre", "Correo", "Rol", "Permisos"],
        db.users.map((u) => [
          esc(u.name),
          esc(u.email),
          badge(u.role === "owner" ? "Propietario" : "Cajero"),
          u.role === "owner"
            ? "Ventas, pagos, usuarios y configuración"
            : "Clientes, catálogo, ventas y pagos",
        ]),
      ),
    ) +
    panel(
      "Actividad reciente",
      `<div class="audit">${table(
        ["Fecha", "Usuario", "Acción"],
        [...db.audit]
          .reverse()
          .slice(0, 50)
          .map((a) => [
            new Date(a.date).toLocaleString("es-PE"),
            esc(a.user),
            esc(
              {
                client: "Registro de cliente",
                product: "Registro de producto",
                credit: "Crédito confirmado",
                payment: "Pago registrado",
                settings: "Configuración actualizada",
                user: "Usuario creado",
              }[a.action] || a.action,
            ),
          ]),
      )}</div>`,
    )
  );
}
function privacy() {
  return (
    header(
      "Privacidad y seguridad",
      "Información sobre el tratamiento de datos en esta aplicación.",
    ) +
    panel(
      "Información de la tienda",
      `<div class="panel-body privacy"><h3>Finalidad</h3><p>Esta tienda registra clientes, datos de contacto, compras, créditos y pagos para gestionar sus ventas y cuentas por cobrar. Registra únicamente información necesaria para esa finalidad.</p><h3>Acceso y separación</h3><p>El propietario administra usuarios y condiciones financieras. El cajero registra operaciones sin cambiar la configuración. Las consultas y operaciones del servidor se limitan a la tienda de la sesión.</p><h3>Protección de credenciales</h3><p>Las contraseñas se almacenan como hashes con sal y scrypt. La sesión usa una cookie HttpOnly que caduca después de 8 horas. No se muestran contraseñas a otros usuarios.</p><h3>Datos y alojamiento</h3><p>En el modo conectado, los registros se guardan en el alojamiento de la aplicación. El propietario debe informar a sus clientes el responsable del tratamiento, su contacto, el plazo de conservación y el procedimiento para ejercer sus derechos antes de utilizar datos reales. Esta pantalla describe el sistema y no sustituye ese aviso personalizado.</p><h3>Demostración</h3><p>La demostración usa personas ficticias y memoria temporal del navegador. Sus cambios se pierden al recargar. No ingreses información personal real en ella.</p></div>`,
    )
  );
}
function showModal(title, body, submit) {
  const el = document.createElement("div");
  el.className = "modal";
  el.innerHTML = `<section class="modal-card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h2>${title}</h2><button data-action="close-modal" aria-label="Cerrar">✕</button></div><form id="modal-form"><div class="form-grid">${body}</div><div id="modal-error"></div><div class="form-actions">${button("Cancelar", "close-modal", "secondary", 'type="button"')}<button type="submit" class="btn primary">Guardar</button></div></form></section>`;
  document.body.append(el);
  el.querySelector("input,select")?.focus();
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape") el.remove();
    if (e.key === "Tab") {
      const nodes = [...el.querySelectorAll("button,input,select")];
      if (e.shiftKey && document.activeElement === nodes[0]) {
        e.preventDefault();
        nodes.at(-1).focus();
      } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
        e.preventDefault();
        nodes[0].focus();
      }
    }
  });
  el.querySelectorAll('[data-action="close-modal"]').forEach(
    (b) => (b.onclick = () => el.remove()),
  );
  $("#modal-form").onsubmit = async (e) => {
    e.preventDefault();
    e.submitter.disabled = true;
    try {
      await submit(Object.fromEntries(new FormData(e.target)));
      el.remove();
      render();
      toast("Registro guardado.");
    } catch (err) {
      $("#modal-error").innerHTML =
        `<div class="error">${esc(err.message)}</div>`;
      e.submitter.disabled = false;
    }
  };
}
function readDraft() {
  const form = $("#sale-form");
  if (!form) return;
  draft = { ...draft, ...Object.fromEntries(new FormData(form)) };
}
function bind() {
  document
    .querySelectorAll("[data-height]")
    .forEach((el) => (el.style.height = el.dataset.height + "px"));
  document
    .querySelectorAll("[data-nav]")
    .forEach(
      (b) => (b.onclick = () => navigate(b.dataset.nav, b.dataset.id || "")),
    );
  document
    .querySelectorAll("[data-action]")
    .forEach((b) => (b.onclick = () => action(b.dataset.action, b)));
  const search = $("#search");
  if (search)
    search.oninput = () => {
      query = search.value;
      $("#results").innerHTML =
        page === "clients" ? clientTable() : creditTable();
      $("#results")
        .querySelectorAll("[data-nav]")
        .forEach(
          (b) => (b.onclick = () => navigate(b.dataset.nav, b.dataset.id)),
        );
    };
  const filter = $("#status-filter");
  if (filter)
    filter.onchange = () => {
      statusFilter = filter.value;
      $("#results").innerHTML = creditTable();
      $("#results")
        .querySelectorAll("[data-nav]")
        .forEach(
          (b) => (b.onclick = () => navigate(b.dataset.nav, b.dataset.id)),
        );
    };
  const pf = $("#payment-form");
  if (pf) {
    const preview = () => {
      const c = db.credits.find((c) => c.id === selected);
      try {
        const p = registerPayment(c, {
          date: $("#paymentDate").value,
          amount: $("#amount").value,
        });
        $("#allocation-preview").innerHTML =
          row("Mora", sol(p.allocation.mora)) +
          row("Interés", sol(p.allocation.interest)) +
          row("Capital", sol(p.allocation.principal));
      } catch (err) {
        $("#allocation-preview").innerHTML =
          `<p class="sub">${esc(err.message)}</p>`;
      }
    };
    pf.oninput = preview;
    preview();
    pf.onsubmit = async (e) => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(pf));
        const receipt = await mutate("payment", {
          id: uid(),
          creditId: selected,
          date: data.paymentDate,
          amount: data.amount,
          method: data.method,
        });
        lastReceipt = { ...receipt, creditId: selected };
        navigate("receipt");
      } catch (err) {
        $("#form-error").innerHTML =
          `<div class="error">${esc(err.message)}</div>`;
        e.submitter.disabled = false;
      }
    };
  }
  upgraded.bind();
  const config = $("#settings-form");
  if (config)
    config.onsubmit = async (e) => {
      e.preventDefault();
      e.submitter.disabled = true;
      try {
        await mutate("settings", Object.fromEntries(new FormData(config)));
        render();
        toast("Configuración actualizada.");
      } catch (err) {
        $("#form-error").innerHTML =
          `<div class="error">${esc(err.message)}</div>`;
        e.submitter.disabled = false;
      }
    };
}
async function action(key, b) {
  if (key === "demo") {
    mode = "demo";
    db = demoDbs[demoIndex];
    user = { ...demoDbs[0].users[0] };
    navigate("dashboard");
  }
  if (key === "auth-toggle") {
    loginView = loginView === "login" ? "signup" : "login";
    render();
  }
  if (key === "logout") {
    if (mode === "server")
      try {
        await api("logout");
      } catch (err) {
        toast(err.message);
        return;
      }
    user = null;
    draft = null;
    currentQuote = null;
    upgraded.reset();
    render();
  }
  if (key === "menu") $(".sidebar").classList.toggle("open");
  if (key === "print") window.print();
  if (key === "switch-demo") {
    upgraded.reset();
    demoIndex = 1 - demoIndex;
    db = demoDbs[demoIndex];
    draft = null;
    navigate("dashboard");
  }
  if (key === "switch-role") {
    upgraded.reset();
    user = { ...demoDbs[0].users[user.role === "owner" ? 1 : 0] };
    draft = null;
    navigate("dashboard");
  }
  if (key === "new-sale") {
    draft = makeDraft(b.dataset.client);
    currentQuote = null;
    navigate("sale");
  }
  if (key === "edit-sale") navigate("sale");
  if (key === "receipt-back") navigate("debt", lastReceipt.creditId);
  if (key === "confirm-credit") {
    b.disabled = true;
    try {
      const c = await mutate("credit", draft);
      draft = null;
      currentQuote = null;
      navigate("debt", c.id);
      toast("Venta confirmada. El crédito ya está registrado.");
    } catch (err) {
      $("#form-error").innerHTML =
        `<div class="error">${esc(err.message)}</div>`;
      b.disabled = false;
    }
  }
  if (key === "new-client")
    showModal(
      "Nuevo cliente",
      field(
        "name",
        "Nombre completo",
        "",
        "text",
        "",
        'required maxlength="100"',
      ) +
        field(
          "dni",
          "DNI (opcional)",
          "",
          "text",
          "",
          'pattern="[0-9]{8}" maxlength="8"',
        ) +
        field("phone", "Teléfono (opcional)", "", "tel", "", 'maxlength="30"') +
        field(
          "limit",
          "Límite de crédito (S/)",
          500,
          "number",
          "",
          'required min="0" step="0.01"',
        ) +
        field(
          "address",
          "Dirección (opcional)",
          "",
          "text",
          "",
          'maxlength="200"',
        ),
      async (d) => {
        const c = await mutate("client", d);
        if (page === "sale") draft.clientId = c.id;
      },
    );
  if (key === "new-product")
    showModal(
      "Nuevo producto / servicio",
      field("name", "Nombre", "", "text", "", 'required maxlength="160"') +
        select(
          "kind",
          "Tipo",
          [
            ["product", "Producto"],
            ["service", "Servicio"],
          ],
          "product",
        ) +
        field(
          "cash",
          "Precio contado (S/)",
          "",
          "number",
          "",
          'required min="0.01" step="0.01"',
        ) +
        field(
          "list",
          "Precio lista a crédito (S/) · opcional",
          "",
          "number",
          "Si lo dejas vacío, se usa el precio contado (el interés ya se cobra con la TEA).",
          'min="0.01" step="0.01"',
        ),
      (d) => mutate("product", d),
    );
  if (key === "new-user")
    showModal(
      "Crear usuario",
      field("name", "Nombre", "", "text", "", 'required maxlength="100"') +
        field("email", "Correo", "", "email", "", "required") +
        select(
          "role",
          "Rol",
          [
            ["cashier", "Cajero"],
            ["owner", "Propietario"],
          ],
          "cashier",
        ) +
        field(
          "password",
          "Contraseña inicial",
          "",
          "password",
          "Mínimo 12 caracteres.",
          'required minlength="12" maxlength="128"',
        ),
      (d) => mutate("user", d),
    );
}

const upgraded = experience({
  esc,
  sol,
  pct,
  pct7,
  fmt,
  icon,
  button,
  field,
  select,
  row,
  panel,
  table,
  stat,
  badge,
  header,
  clientName,
  used,
  mutate,
  toast,
  render,
  navigate,
  state: () => ({
    db,
    user,
    mode,
    page,
    selected,
    draft,
    currentQuote,
    lastReceipt,
  }),
  set: (values) => {
    if ("draft" in values) draft = values.draft;
    if ("currentQuote" in values) currentQuote = values.currentQuote;
    if ("lastReceipt" in values) lastReceipt = values.lastReceipt;
  },
});
render();
try {
  const r = await api("session");
  if (r.user) {
    user = r.user;
    db = r.db;
    render();
  }
} catch {
  /* Login and demo remain usable when no session or service is present. */
}
const modelContext = document.modelContext;
if (modelContext?.registerTool) {
  try {
    Promise.resolve(
      modelContext.registerTool({
        name: "mallma_resumen_tienda",
        description:
          "Consulta los totales de créditos de la tienda en la sesión actual.",
        inputSchema: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: async (input) => {
          if (input && Object.keys(input).length)
            throw Error("Esta consulta no admite parámetros.");
          if (!user) throw Error("Inicia sesión primero.");
          return {
            tienda: db.name,
            clientes: db.clients.length,
            creditos: db.credits.length,
            saldo: money(db.credits.reduce((s, c) => s + ledger(c).balance, 0)),
          };
        },
      }),
    ).catch(() => {});
  } catch {
    /* Optional browser capability. */
  }
}
