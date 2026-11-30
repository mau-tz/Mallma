const operacion = {
  precioContado: 500,
  precioLista: 500,
  fechaCompra: "2026-10-05",
  fechaCorte: "2026-10-28",
  fechaPago: "2026-11-15",
  tasaEfectivaAnual: 24, // TEA (%) · solo tasas efectivas
  tasaMoratoriaAnual: 50, // TEA (%) · predeterminada alta
  modalidad: "cuotas",
  cuotas: 4, // mensuales, después de la gracia
};

function convertirTasaAnual(tasaAnual, diasPeriodo, base = 360) {
  return Math.pow(1 + tasaAnual / 100, diasPeriodo / base) - 1;
}

const tasaMensual = convertirTasaAnual(operacion.tasaEfectivaAnual, 30);
const tasaDiariaMora = convertirTasaAnual(operacion.tasaMoratoriaAnual, 1);

function calcularCuotaFrancesa(capital, tasaPeriodica, numeroPeriodos) {
  if (tasaPeriodica === 0) return capital / numeroPeriodos;

  return (
    (capital * (tasaPeriodica * Math.pow(1 + tasaPeriodica, numeroPeriodos))) /
    (Math.pow(1 + tasaPeriodica, numeroPeriodos) - 1)
  );
}

// Gracia total: desde la compra hasta la fecha de pago del ciclo.
// El interés de esos g días se capitaliza antes de calcular la cuota.
function capitalizarGracia(capital, tasaAnual, diasGracia, base = 360) {
  const interes = capital * (Math.pow(1 + tasaAnual / 100, diasGracia / base) - 1);
  return { interes, capitalFinanciado: capital + interes };
}

const diasGracia = 41; // 05/10/2026 → 15/11/2026
const gracia = capitalizarGracia(
  operacion.precioLista,
  operacion.tasaEfectivaAnual,
  diasGracia,
);
const cuotaNormal = calcularCuotaFrancesa(
  gracia.capitalFinanciado,
  tasaMensual,
  operacion.cuotas,
);

function calcularMora(
  capitalVencido,
  tasaMoratoriaAnual,
  diasAtraso,
  base = 360,
) {
  const factor = Math.pow(1 + tasaMoratoriaAnual / 100, diasAtraso / base) - 1;
  return capitalVencido * factor;
}

function aplicarPago(pago, saldo) {
  const pagoMora = Math.min(pago, saldo.mora);
  const restante = pago - pagoMora;
  const pagoInteres = Math.min(restante, saldo.interes);
  const pagoCapital = Math.min(restante - pagoInteres, saldo.capital);

  return {
    mora: pagoMora,
    interes: pagoInteres,
    capital: pagoCapital,
    saldoFinal: saldo.capital - pagoCapital,
  };
}

function calcularTCEA(precioContado, flujos, diasPorAnio = 365) {
  let tasa = 0.1;
  for (let intento = 0; intento < 100; intento += 1) {
    const valorActual = flujos.reduce((suma, flujo) => {
      const factor = Math.pow(1 + tasa, flujo.dias / diasPorAnio);
      return suma + flujo.importe / factor;
    }, -precioContado);
    if (Math.abs(valorActual) < 0.0001) break;
    tasa += valorActual > 0 ? 0.0001 : -0.0001;
  }
  return tasa * 100;
}
