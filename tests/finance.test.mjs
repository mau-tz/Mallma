// Pruebas del motor financiero con los casos de la sección 6.4 del informe.
// Ejecutar con: npm test   (Node.js 22+)
import test from "node:test";
import assert from "node:assert/strict";
import { quote, ledger, cycle } from "../public/finance.js";
import { defaults, DEFAULT_MORA_TEA } from "../public/model.js";

const S = { basis: 360, cutDay: 28, payDay: 15 };
const make = (inp) => {
  const c = cycle(inp.purchase, S.cutDay, S.payDay);
  return quote({ version: 2, cut: c.cut, due: c.due, ...inp }, S);
};
const near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("F01 · Prueba 1: cuotas con gracia total (TEA 30 %, 4 cuotas)", () => {
  const q = make({ mode: "installments", cash: 560, list: 600, purchase: "2026-10-10", months: 4, rate: 30, moraRate: 50 });
  assert.equal(q.graceEnd, "2026-11-15");
  assert.equal(q.graceDays, 36);
  near(q.monthly, 0.0221045, 0.0000001);
  assert.equal(q.financed, 615.95);
  assert.equal(q.regularPayment, 162.59);
  assert.deepEqual(q.rows.slice(1).map((r) => r.due), ["2026-12-15", "2027-01-15", "2027-02-15", "2027-03-15"]);
  assert.deepEqual(q.rows.slice(1).map((r) => r.amount), [162.59, 162.59, 162.59, 162.6]);
  assert.equal(q.rows.at(-1).balance, 0);
  assert.equal(q.total, 650.37);
  near(q.tcea, 0.635589, 0.000001);
});

test("F02 · Prueba 1-D: mora de 7 días sobre la cuota 1 (TEA moratoria 50 %)", () => {
  const q = make({ mode: "installments", cash: 560, list: 600, purchase: "2026-10-10", months: 4, rate: 30, moraRate: 50 });
  const l = ledger({ quote: q, payments: [] }, "2026-12-22");
  assert.equal(l.rows[1].moraAccrued, 1.18);
  assert.equal(l.rows[1].remaining, 163.77);
  assert.equal(ledger({ quote: q, payments: [] }, "2026-12-15").mora, 0);
});

test("F03 · Prueba 2: compra posterior al corte pasa al ciclo siguiente", () => {
  const q = make({ mode: "installments", cash: 340, list: 360, purchase: "2026-10-30", months: 3, rate: 36, moraRate: 50 });
  assert.equal(q.cut, "2026-11-28");
  assert.equal(q.graceEnd, "2026-12-15");
  assert.equal(q.graceDays, 46);
  assert.equal(q.financed, 374.43);
  assert.equal(q.regularPayment, 131.34);
  assert.equal(q.total, 394.03);
  near(q.tcea, 0.656959, 0.000001);
});

test("F04 · Cuenta corriente: interés con la TEP de m días", () => {
  const q = make({ mode: "account", cash: 100, list: 100, purchase: "2026-10-10", rate: 24, moraRate: 50 });
  assert.equal(q.purchaseToPay, 36);
  assert.equal(q.rows[0].interest, 2.17);
  assert.equal(q.total, 102.17);
  assert.equal(ledger({ quote: q, payments: [] }, "2026-11-25").mora, 1.13);
});

test("F05 · La TEA moratoria es obligatoria", () => {
  assert.throws(() => make({ mode: "account", cash: 100, list: 100, purchase: "2026-10-10", rate: 24, moraRate: "" }));
});

test("F06 · TEA moratoria predeterminada alta (mayor que 12 %)", () => {
  assert.equal(DEFAULT_MORA_TEA, 50);
  assert.ok(defaults.moraRate > 12);
});

test("F07 · Número de cuotas no válido", () => {
  for (const months of [0, 2.5])
    assert.throws(() => make({ mode: "installments", cash: 100, list: 100, purchase: "2026-10-10", months, rate: 24, moraRate: 50 }));
});

test("F08 · Solo tasas efectivas: una TNA se trata como TEA", () => {
  const q = make({ mode: "account", cash: 100, list: 100, purchase: "2026-10-10", rate: 24, moraRate: 50, type: "TNA" });
  assert.equal(q.type, "TEA");
  assert.equal(q.tea, 0.24);
});

test("F09 · La TEA moratoria nunca es menor que la TEA", () => {
  assert.throws(
    () => make({ mode: "installments", cash: 100, list: 100, purchase: "2026-10-10", months: 3, rate: 60, moraRate: 50 }),
    /moratoria/,
  );
  assert.doesNotThrow(() => make({ mode: "account", cash: 100, list: 100, purchase: "2026-10-10", rate: 24, moraRate: 24 }));
});

test("F10 · Sin gracia: el saldo inicial es el monto acordado y no se capitaliza", () => {
  const q = make({ mode: "installments", hasGrace: "no", cash: 560, list: 600, purchase: "2026-10-10", months: 4, rate: 30, moraRate: 50 });
  assert.equal(q.hasGrace, false);
  assert.equal(q.graceInterest, 0);
  assert.equal(q.financed, 600);
  assert.equal(q.rows[0].opening, 600);
  assert.equal(q.rows.length, 4);
  assert.ok(q.rows.every((r) => r.grace === "S"));
  assert.equal(q.rows[0].due, "2026-11-10");
  assert.equal(q.rows.at(-1).balance, 0);
});

test("F11 · Con gracia (opción por defecto) el saldo acordado se muestra intacto en la fila de gracia", () => {
  const q = make({ mode: "installments", hasGrace: "yes", cash: 560, list: 600, purchase: "2026-10-10", months: 4, rate: 30, moraRate: 50 });
  assert.equal(q.hasGrace, true);
  assert.equal(q.rows[0].opening, 600);
  assert.equal(q.financed, 615.95);
});

test("F12 · TCEA con 7 decimales (en porcentaje)", () => {
  const q = make({ mode: "installments", cash: 560, list: 600, purchase: "2026-10-10", months: 4, rate: 30, moraRate: 50 });
  const txt = (q.tcea * 100).toLocaleString("es-PE", { minimumFractionDigits: 7, maximumFractionDigits: 7 });
  assert.match(txt, /^\d+\.\d{7}$/);
});

test("F13 · Precio lista opcional: vacío equivale al precio contado", () => {
  const a = make({ mode: "installments", cash: 100, list: "", purchase: "2026-10-10", months: 3, rate: 24, moraRate: 50 });
  const b = make({ mode: "installments", cash: 100, list: 100, purchase: "2026-10-10", months: 3, rate: 24, moraRate: 50 });
  assert.equal(a.list, 100);
  assert.equal(a.total, b.total);
  assert.throws(() => make({ mode: "account", cash: 100, list: 90, purchase: "2026-10-10", rate: 24, moraRate: 50 }));
});
