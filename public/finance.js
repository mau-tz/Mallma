export const money = (n) =>
  Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export function date(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) throw Error("Fecha inválida.");
  const d = new Date(s + "T00:00:00Z");
  if (!Number.isFinite(+d) || d.toISOString().slice(0, 10) !== s)
    throw Error("Fecha inválida.");
  return d;
}
export const days = (a, b) => Math.round((date(b) - date(a)) / 86400000);
export function addMonths(s, n, day) {
  const d = date(s),
    y = d.getUTCFullYear(),
    m = d.getUTCMonth() + n;
  return new Date(
    Date.UTC(
      y,
      m,
      Math.min(
        day || d.getUTCDate(),
        new Date(Date.UTC(y, m + 1, 0)).getUTCDate(),
      ),
    ),
  )
    .toISOString()
    .slice(0, 10);
}
export function cycle(purchase, cutDay, payDay) {
  let cut = addMonths(purchase, 0, cutDay);
  if (cut < purchase) cut = addMonths(purchase, 1, cutDay);
  let due = addMonths(cut, 0, payDay);
  if (due <= cut) due = addMonths(cut, 1, payDay);
  return { cut, due };
}
export function number(v, label, min = 0, max = 1e8) {
  const n = Number(v);
  if (v === "" || v == null || !Number.isFinite(n) || n < min || n > max)
    throw Error(`${label}: ingresa un valor entre ${min} y ${max}.`);
  return n;
}
export function effective(type, rate, frequency = 12) {
  const r = number(rate, "Tasa anual", 0, 1000) / 100;
  if (!["TEA", "TNA"].includes(type)) throw Error("Selecciona TNA o TEA.");
  const m = number(frequency, "Capitalizaciones por año", 1, 365);
  return type === "TEA" ? r : Math.pow(1 + r / m, m) - 1;
}
export function costRate(cash, rows, purchase) {
  if (cash <= 0) return null;
  const npv = (r) =>
    rows.reduce(
      (s, x) => s + x.amount / Math.pow(1 + r, days(purchase, x.due) / 365),
      0,
    ) - cash;
  let lo = 0,
    hi = 1;
  if (Math.abs(npv(0)) < 0.000001) return 0;
  if (npv(0) < 0) return null;
  while (npv(hi) > 0 && hi < 1e12) hi *= 2;
  if (npv(hi) > 0) return null;
  for (let k = 0; k < 120; k++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
function legacyQuote(input, settings = {}) {
  const x = { ...input };
  x.cash = money(number(x.cash, "Precio contado", 0.01));
  x.list = money(
    number(x.list === "" || x.list == null ? x.cash : x.list, "Precio lista", x.cash),
  );
  x.rate = number(x.rate, "Tasa efectiva anual (TEA)", 0, 1000);
  x.moraRate = number(x.moraRate, "Tasa moratoria", 0, 1000);
  x.frequency = number(x.frequency ?? 12, "Capitalizaciones", 1, 365);
  x.basis = Number(settings.basis || 360);
  if (![360, 365].includes(x.basis)) throw Error("Base de días inválida.");
  if (!["account", "installments"].includes(x.mode))
    throw Error("Modalidad inválida.");
  date(x.purchase);
  date(x.cut);
  date(x.due);
  if (x.purchase > today()) throw Error("La compra no puede ser futura.");
  if (x.cut < x.purchase || x.due <= x.cut)
    throw Error(
      "El corte debe ser igual o posterior a la compra y el vencimiento posterior al corte.",
    );
  const tea = effective(x.type, x.rate, x.frequency);
  if (settings.maxTea != null && tea * 100 > Number(settings.maxTea) + 1e-9)
    throw Error(
      "La tasa ingresada supera el límite de TEA configurado.",
    );
  if (settings.maxMora != null && x.moraRate > Number(settings.maxMora))
    throw Error("La tasa ingresada supera el límite moratorio configurado.");
  const monthly = Math.pow(1 + tea, 1 / 12) - 1,
    daily = Math.pow(1 + tea, 1 / x.basis) - 1;
  let graceDays = 0,
    graceInterest = 0,
    financed = x.list,
    rows = [];
  if (x.mode === "account") {
    x.months = 1;
    const interest = money(
      x.list * (Math.pow(1 + tea, days(x.purchase, x.due) / x.basis) - 1),
    );
    rows = [
      {
        n: 1,
        due: x.due,
        principal: x.list,
        interest,
        amount: money(x.list + interest),
        balance: 0,
      },
    ];
  } else {
    x.months = number(x.months, "Meses a financiar", 1, 120);
    if (!Number.isInteger(x.months))
      throw Error("Los meses deben ser enteros.");
    date(x.graceEnd);
    if (x.graceEnd < x.purchase)
      throw Error("La gracia no puede terminar antes de la compra.");
    if (x.due !== addMonths(x.graceEnd, 1))
      throw Error("La primera cuota vence un mes después del fin de gracia.");
    graceDays = days(x.purchase, x.graceEnd);
    graceInterest = money(
      x.list * (Math.pow(1 + tea, graceDays / x.basis) - 1),
    );
    financed = money(x.list + graceInterest);
    const payment =
      monthly === 0
        ? financed / x.months
        : (financed * monthly) / (1 - Math.pow(1 + monthly, -x.months));
    let balance = financed;
    for (let k = 1; k <= x.months; k++) {
      const interest = money(balance * monthly);
      const principal =
        k === x.months ? balance : Math.min(balance, money(payment - interest));
      balance = money(balance - principal);
      rows.push({
        n: k,
        due: addMonths(x.due, k - 1),
        interest,
        principal,
        amount: money(principal + interest),
        balance,
      });
    }
  }
  const total = money(rows.reduce((s, r) => s + r.amount, 0));
  const periodic =
    x.mode === "account"
      ? Math.pow(1 + tea, days(x.purchase, x.due) / x.basis) - 1
      : monthly;
  return {
    ...x,
    tea,
    monthly,
    daily,
    periodic,
    graceDays,
    graceInterest,
    financed,
    rows,
    total,
    effectiveInterest: money(total - x.list),
    tcea: costRate(x.cash, rows, x.purchase),
    purchaseToPay: days(x.purchase, x.due),
  };
}
export const addDays = (s, n) =>
  new Date(+date(s) + n * 86400000).toISOString().slice(0, 10);
export function periodDates(purchase, frequency, count) {
  if (!["monthly", "fortnightly"].includes(frequency))
    throw Error("Selecciona frecuencia mensual o quincenal.");
  return Array.from({ length: count }, (_, i) =>
    frequency === "monthly"
      ? addMonths(purchase, i + 1)
      : addDays(purchase, 15 * (i + 1)),
  );
}
export function quote(input, settings = {}) {
  if (Number(input.version) !== 2) return legacyQuote(input, settings);
  const x = { ...input, version: 2, moraMethod: "effective" };
  x.cash = money(number(x.cash, "Precio contado", 0.01));
  x.list = money(
    number(x.list === "" || x.list == null ? x.cash : x.list, "Precio lista", x.cash),
  );
  x.rate = number(x.rate, "Tasa efectiva anual (TEA)", 0, 1000);
  x.moraRate = number(x.moraRate, "TEA moratoria", 0.000001, 1000);
  x.frequency = 12;
  x.basis = Number(settings.basis || 360);
  if (![360, 365].includes(x.basis)) throw Error("Base de días inválida.");
  date(x.purchase);
  date(x.cut);
  if (x.purchase > today()) throw Error("La compra no puede ser futura.");
  if (x.cut < x.purchase)
    throw Error("El corte no puede ser anterior a la compra.");
  x.type = "TEA";
  const tea = x.rate / 100,
    monthly = (1 + tea) ** (30 / x.basis) - 1,
    daily = (1 + tea) ** (1 / x.basis) - 1,
    moraDaily = (1 + x.moraRate / 100) ** (1 / x.basis) - 1;
  if (x.moraRate < x.rate)
    throw Error("La TEA moratoria nunca puede ser menor que la TEA del crédito.");
  if (settings.maxTea != null && tea * 100 > Number(settings.maxTea) + 1e-9)
    throw Error(
      "La tasa ingresada supera el límite de TEA configurado.",
    );
  if (settings.maxMora != null && x.moraRate > Number(settings.maxMora))
    throw Error("La TEA moratoria supera el límite configurado.");
  let rows = [],
    graceInterest = 0,
    graceDays = 0,
    partialDays = 0,
    periodic,
    regularPayment = 0;
  if (x.mode === "account") {
    date(x.due);
    if (x.due <= x.cut)
      throw Error("El vencimiento debe ser posterior al corte.");
    x.months = 1;
    x.periods = 1;
    x.gracePlan = ["S"];
    x.paymentFrequency = "cycle";
    periodic = (1 + tea) ** (days(x.purchase, x.due) / x.basis) - 1;
    const interest = money(x.list * periodic);
    rows = [
      {
        n: 1,
        start: x.purchase,
        due: x.due,
        periodDays: days(x.purchase, x.due),
        grace: "S",
        tea,
        periodic,
        opening: x.list,
        interest,
        capitalized: 0,
        principal: x.list,
        amount: money(x.list + interest),
        balance: 0,
      },
    ];
    regularPayment = rows[0].amount;
  } else if (x.mode === "installments") {
    // Método francés vencido ordinario (enunciado, punto 4): la compra tiene
    // gracia total desde su fecha hasta la fecha de pago del ciclo; el interés
    // de esos días se capitaliza y las cuotas vencen el día de pago de los
    // meses siguientes (meses de 30 días para la TEM).
    x.months = number(x.months, "Número de cuotas", 1, 60);
    if (!Number.isInteger(x.months))
      throw Error("El número de cuotas debe ser un entero.");
    const cyc = cycle(x.purchase, settings.cutDay ?? 28, settings.payDay ?? 15);
    if (x.cut !== cyc.cut)
      throw Error("La fecha de corte no corresponde al ciclo de la tienda.");
    const payDay = Number(settings.payDay ?? date(cyc.due).getUTCDate());
    // Elección explícita: con gracia total o sin gracia ("no").
    x.hasGrace = !["no", "false", false, 0, "0"].includes(x.hasGrace ?? "yes");
    x.paymentFrequency = "monthly";
    x.periods = x.months;
    // Sin gracia el préstamo inicia tal cual lo acordado (saldo inicial = monto
    // acordado) y la primera cuota vence un mes después de la compra.
    x.graceEnd = x.hasGrace ? cyc.due : x.purchase;
    x.gracePlan = x.hasGrace
      ? ["T", ...Array(x.months).fill("S")]
      : Array(x.months).fill("S");
    graceDays = x.hasGrace ? days(x.purchase, x.graceEnd) : 0;
    const graceRate = x.hasGrace ? (1 + tea) ** (graceDays / x.basis) - 1 : 0;
    graceInterest = money(x.list * graceRate);
    const financed = money(x.list + graceInterest);
    periodic = monthly;
    regularPayment = money(
      periodic === 0
        ? financed / x.months
        : (financed * periodic) / (1 - (1 + periodic) ** -x.months),
    );
    if (x.hasGrace)
      rows.push({
        n: 0,
        start: x.purchase,
        due: x.graceEnd,
        periodDays: graceDays,
        grace: "T",
        tea,
        periodic: graceRate,
        opening: x.list,
        interest: graceInterest,
        capitalized: graceInterest,
        principal: 0,
        amount: 0,
        balance: financed,
      });
    let balance = financed;
    for (let k = 1; k <= x.months; k++) {
      const opening = balance,
        interest = money(opening * periodic),
        amount =
          k === x.months
            ? money(opening + interest)
            : Math.min(regularPayment, money(opening + interest)),
        principal = money(amount - interest);
      balance = money(opening - principal);
      rows.push({
        n: k,
        start:
          k === 1 ? x.graceEnd : addMonths(x.graceEnd, k - 1, x.hasGrace ? payDay : undefined),
        due: addMonths(x.graceEnd, k, x.hasGrace ? payDay : undefined),
        periodDays: 30,
        grace: "S",
        tea,
        periodic,
        opening,
        interest,
        capitalized: 0,
        principal,
        amount,
        balance,
      });
    }
    x.due = rows.find((r) => r.grace === "S").due;
  } else throw Error("Modalidad inválida.");
  const total = money(rows.reduce((s, r) => s + r.amount, 0));
  return {
    ...x,
    tea,
    monthly,
    daily,
    moraDaily,
    periodic,
    regularPayment,
    graceDays,
    partialDays,
    graceInterest,
    financed: money(x.list + graceInterest),
    rows,
    total,
    effectiveInterest: money(total - x.list),
    tcea: costRate(x.cash, rows, x.purchase),
    purchaseToPay: days(x.purchase, x.graceEnd || x.due),
    normalPeriods: rows.filter((r) => r.grace === "S").length,
  };
}
export function ledger(credit, asOf = today(), additional) {
  date(asOf);
  const q = credit.quote;
  const rows = q.rows.map((r) => ({
    ...r,
    principalLeft: r.principal,
    interestLeft: r.grace === "T" ? 0 : r.interest,
    moraLeft: 0,
    moraAccrued: 0,
    last: r.due,
  }));
  const receipts = [];
  const accrue = (until) => {
    for (const r of rows) {
      if (until > r.last) {
        const charge =
          q.version === 2
            ? r.principalLeft *
              ((1 + q.moraRate / 100) ** (days(r.due, until) / q.basis) -
                (1 + q.moraRate / 100) ** (days(r.due, r.last) / q.basis))
            : (((r.principalLeft * q.moraRate) / 100) * days(r.last, until)) /
              q.basis;
        r.moraLeft += charge;
        r.moraAccrued += charge;
        r.last = until;
      }
    }
  };
  const payments = [
    ...(credit.payments || []),
    ...(additional ? [additional] : []),
  ]
    .filter((p) => p.date <= asOf)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const p of payments) {
    accrue(p.date);
    let left = p.amount;
    const allocation = { mora: 0, interest: 0, principal: 0 };
    for (const [field, key] of [
      ["moraLeft", "mora"],
      ["interestLeft", "interest"],
      ["principalLeft", "principal"],
    ]) {
      for (const r of rows.filter((r) => r.due <= p.date)) {
        const used = Math.min(left, money(r[field]));
        r[field] = Math.max(0, r[field] - used);
        left = money(left - used);
        allocation[key] = money(allocation[key] + used);
      }
    }
    receipts.push({ ...p, allocation, unapplied: left });
  }
  accrue(asOf);
  rows.forEach((r) => {
    r.moraLeft = money(r.moraLeft);
    r.moraAccrued = money(r.moraAccrued);
    r.remaining = money(r.principalLeft + r.interestLeft + r.moraLeft);
    r.overdueDays = r.remaining > 0.009 && r.due < asOf ? days(r.due, asOf) : 0;
  });
  const sum = (k) => money(rows.reduce((s, r) => s + r[k], 0));
  const balance = money(
    sum("principalLeft") + sum("interestLeft") + sum("moraLeft"),
  );
  const payable = money(
    rows.filter((r) => r.due <= asOf).reduce((s, r) => s + r.remaining, 0),
  );
  return {
    rows,
    receipts,
    balance,
    payable,
    principal: sum("principalLeft"),
    interest: sum("interestLeft"),
    mora: sum("moraLeft"),
    moraAccrued: sum("moraAccrued"),
    overdueDays: Math.max(0, ...rows.map((r) => r.overdueDays)),
    state:
      balance < 0.01
        ? "Pagada"
        : rows.some((r) => r.overdueDays > 0)
          ? "Vencida"
          : "Pendiente",
  };
}
export function registerPayment(credit, payment) {
  payment = { ...payment, amount: money(number(payment.amount, "Pago", 0.01)) };
  date(payment.date);
  if (payment.date > today()) throw Error("El pago no puede ser futuro.");
  const last = credit.payments?.at(-1);
  if (last && payment.date < last.date)
    throw Error("El pago no puede ser anterior al último registrado.");
  const before = ledger(credit, payment.date);
  if (payment.amount > before.payable + 0.001)
    throw Error(
      `El pago supera el importe exigible (${before.payable.toFixed(2)}). Registra pagos desde su vencimiento; el prepago con recálculo no está incluido.`,
    );
  return ledger(credit, payment.date, payment).receipts.at(-1);
}
