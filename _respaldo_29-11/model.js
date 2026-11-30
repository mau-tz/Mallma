import {
  quote,
  ledger,
  registerPayment,
  number,
  today,
  cycle,
  addMonths,
  money,
} from "./finance.js";
export const uid = () => globalThis.crypto.randomUUID();
export const defaults = {
  rate: 24,
  moraRate: 12,
  type: "TEA",
  frequency: 12,
  basis: 360,
  cutDay: 28,
  payDay: 15,
  maxTea: null,
  maxMora: null,
  limitSource: "",
  limitDate: "",
};
export function emptyStore(name) {
  return {
    name,
    settings: { ...defaults },
    clients: [],
    products: [],
    credits: [],
    users: [],
    audit: [],
  };
}
const text = (s, label, max = 160) => {
  s = String(s || "").trim();
  if (!s || s.length > max)
    throw Error(`${label}: dato requerido (máximo ${max} caracteres).`);
  return s;
};
export function applyAction(db, user, action, data) {
  if (!["owner", "cashier"].includes(user.role))
    throw Error("Acceso no autorizado.");
  if (["settings", "user"].includes(action) && user.role !== "owner")
    throw Error("Solo el propietario puede realizar esta acción.");
  let result;
  if (action === "client") {
    const limit = money(number(data.limit, "Límite", 0));
    const client = {
      id: uid(),
      name: text(data.name, "Nombre"),
      dni: String(data.dni || "").trim(),
      phone: String(data.phone || "")
        .trim()
        .slice(0, 30),
      address: String(data.address || "")
        .trim()
        .slice(0, 200),
      limit,
    };
    if (client.dni && !/^\d{8}$/.test(client.dni))
      throw Error("El DNI debe tener 8 dígitos.");
    if (client.dni && db.clients.some((c) => c.dni === client.dni))
      throw Error("Este DNI ya está registrado.");
    db.clients.push(client);
    result = client;
  } else if (action === "product") {
    const p = {
      id: uid(),
      name: text(data.name, "Nombre"),
      kind: data.kind === "service" ? "service" : "product",
      cash: money(number(data.cash, "Precio contado", 0.01)),
      list: money(number(data.list, "Precio lista", 0.01)),
    };
    if (p.list < p.cash)
      throw Error("El precio lista debe ser igual o mayor al contado.");
    db.products.push(p);
    result = p;
  } else if (action === "credit") {
    const duplicate = db.credits.find((c) => c.requestId === data.requestId);
    if (duplicate) return duplicate;
    const client = db.clients.find((c) => c.id === data.clientId);
    if (!client) throw Error("Selecciona un cliente de esta tienda.");
    const input = { ...data };
    if (Number(input.version) === 2) {
      if (!Number.isFinite(Number(input.rate)) || Number(input.rate) <= 0)
        throw Error("La tasa compensatoria TEA debe ser mayor que cero.");
      if (
        input.moraRate !== "" &&
        input.moraRate != null &&
        Number(input.moraRate) <= 0
      )
        throw Error("La TEA moratoria debe estar vacía o ser mayor que cero.");
      input.type = "TEA";
      input.frequency = 12;
    }
    if (user.role === "cashier") {
      for (const key of ["rate", "type", "frequency", "moraRate"]) {
        if (String(input[key]) !== String(db.settings[key]))
          throw Error("El cajero debe usar las tasas configuradas.");
      }
    }
    const expected = cycle(
      input.purchase,
      db.settings.cutDay,
      db.settings.payDay,
    );
    if (input.cut !== expected.cut)
      throw Error("La fecha de corte no corresponde al ciclo de la tienda.");
    if (input.mode === "account" && input.due !== expected.due)
      throw Error("El vencimiento no corresponde al ciclo de la tienda.");
    const q = quote(input, db.settings);
    const used = money(
      db.credits
        .filter((c) => c.clientId === client.id)
        .reduce((s, c) => s + ledger(c).principal, 0),
    );
    if (q.financed > money(client.limit - used))
      throw Error("La operación supera el límite de crédito disponible.");
    result = {
      id: uid(),
      requestId: text(data.requestId, "Identificador"),
      clientId: client.id,
      description: text(data.description, "Descripción"),
      quote: q,
      payments: [],
      createdBy: user.name,
      createdAt: new Date().toISOString(),
    };
    db.credits.push(result);
  } else if (action === "payment") {
    const c = db.credits.find((c) => c.id === data.creditId);
    if (!c) throw Error("Crédito no encontrado.");
    const previous = c.payments.find((p) => p.id === data.id);
    if (previous) return previous;
    const receipt = registerPayment(c, {
      id: text(data.id, "Identificador"),
      date: data.date,
      amount: data.amount,
      method: text(data.method || "Efectivo", "Medio de pago"),
      createdBy: user.name,
    });
    c.payments.push(receipt);
    result = { ...receipt, creditId: c.id };
  } else if (action === "settings") {
    const s = { ...db.settings };
    s.rate = number(data.rate, "Tasa compensatoria TEA", 0.000001, 1000);
    s.moraRate =
      data.moraRate === "" || data.moraRate == null
        ? 0
        : number(data.moraRate, "TEA moratoria", 0.000001, 1000);
    s.frequency = 12;
    s.basis = number(data.basis, "Base de días", 360, 365);
    if (![360, 365].includes(s.basis))
      throw Error("Selecciona base 360 o 365.");
    for (const key of ["cutDay", "payDay"])
      if (
        !Number.isInteger(Number(data[key])) ||
        Number(data[key]) < 1 ||
        Number(data[key]) > 31
      )
        throw Error("Los días deben estar entre 1 y 31.");
    s.cutDay = Number(data.cutDay);
    s.payDay = Number(data.payDay);
    s.type = "TEA";
    for (const key of ["maxTea", "maxMora"])
      s[key] =
        data[key] === "" || data[key] == null
          ? null
          : number(data[key], key, 0, 1000);
    if (s.maxTea !== null && s.rate > s.maxTea)
      throw Error(
        "La tasa ingresada supera el límite compensatorio configurado.",
      );
    if (s.maxMora !== null && s.moraRate > s.maxMora)
      throw Error("La tasa ingresada supera el límite moratorio configurado.");
    s.limitSource = String(data.limitSource || "").slice(0, 300);
    s.limitDate = String(data.limitDate || "").slice(0, 10);
    db.settings = s;
    result = s;
  } else throw Error("Operación desconocida.");
  db.audit.push({
    id: uid(),
    action,
    user: user.name,
    date: new Date().toISOString(),
  });
  return result;
}
export function demoStore() {
  const db = emptyStore("Bodega Central");
  db.clients = [
    {
      id: "c1",
      name: "María Torres",
      dni: "",
      phone: "",
      address: "",
      limit: 2500,
    },
    {
      id: "c2",
      name: "Luis Mendoza",
      dni: "",
      phone: "",
      address: "",
      limit: 1800,
    },
    {
      id: "c3",
      name: "Ana Rodríguez",
      dni: "",
      phone: "",
      address: "",
      limit: 1200,
    },
    {
      id: "c4",
      name: "Carlos Ramírez",
      dni: "",
      phone: "",
      address: "",
      limit: 1500,
    },
  ];
  db.products = [
    {
      id: "p1",
      name: "Canasta de abarrotes",
      kind: "product",
      cash: 120,
      list: 125,
    },
    {
      id: "p2",
      name: "Arroz extra · saco 5 kg",
      kind: "product",
      cash: 24,
      list: 25,
    },
    {
      id: "p3",
      name: "Servicio de reparto",
      kind: "service",
      cash: 8,
      list: 8,
    },
    {
      id: "p4",
      name: "Aceite vegetal · caja",
      kind: "product",
      cash: 72,
      list: 75,
    },
  ];
  const now = today();
  for (let i = 0; i < 6; i++) {
    const purchase = addMonths(now, -((i % 3) + 1), 7 + i);
    const c = cycle(purchase, 28, 15);
    const mode = i % 2 ? "account" : "installments";
    const graceEnd = c.cut;
    const due = mode === "account" ? c.due : addMonths(graceEnd, 1);
    const q = quote(
      {
        version: 2,
        paymentFrequency: i % 3 ? "monthly" : "fortnightly",
        gracePlan:
          i % 2
            ? undefined
            : i % 3
              ? ["T", "P", "S"]
              : ["T", "P", "S", "S", "S", "S"],
        cash: 120 + i * 35,
        list: 125 + i * 37,
        purchase,
        cut: c.cut,
        due,
        graceEnd,
        mode,
        months: 3,
        type: "TEA",
        rate: 24,
        moraRate: 12,
        frequency: 12,
      },
      db.settings,
    );
    db.credits.push({
      id: "cr" + i,
      requestId: "demo" + i,
      clientId: "c" + ((i % 4) + 1),
      description: i % 2 ? "Compra de abarrotes" : "Canasta familiar",
      quote: q,
      payments: [],
      createdBy: "Demo",
      createdAt: purchase + "T12:00:00Z",
    });
  }
  db.users = [
    {
      id: "demo-owner",
      name: "Gabriel",
      email: "propietario@demo.local",
      role: "owner",
    },
    {
      id: "demo-cashier",
      name: "Lucía",
      email: "cajero@demo.local",
      role: "cashier",
    },
  ];
  return db;
}
