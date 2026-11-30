const operacion = {
  precioContado: 500,
  precioLista: 500,
  fechaCompra: "2026-10-05",
  fechaCorte: "2026-10-28",
  fechaPago: "2026-11-15",
  tasaCompensatoriaAnual: 24, // TEA (%)
  tasaMoratoriaAnual: 12, // TEA (%)
  modalidad: "cuotas",
  frecuencia: "mensual",
  meses: 4,
  periodoGracia: ["T", "P", "S", "S"],
};

function convertirTasaAnual(tasaAnual, diasPeriodo, base = 360) {
  return Math.pow(1 + tasaAnual / 100, diasPeriodo / base) - 1;
}

const tasaMensual = convertirTasaAnual(operacion.tasaCompensatoriaAnual, 30);
const tasaDiariaMora = convertirTasaAnual(operacion.tasaMoratoriaAnual, 1);

function calcularCuotaFrancesa(capital, tasaPeriodica, numeroPeriodos) {
  if (tasaPeriodica === 0) return capital / numeroPeriodos;

  return (
    (capital * (tasaPeriodica * Math.pow(1 + tasaPeriodica, numeroPeriodos))) /
    (Math.pow(1 + tasaPeriodica, numeroPeriodos) - 1)
  );
}

const cuotaNormal = calcularCuotaFrancesa(
  operacion.precioLista,
  tasaMensual,
  operacion.meses,
);

function aplicarGracia(saldoInicial, tasa, cuota, tipoGracia) {
  const interes = saldoInicial * tasa;

  if (tipoGracia === "T") {
    return {
      interes,
      cuota: 0,
      amortizacion: 0,
      saldoFinal: saldoInicial + interes,
    };
  }

  if (tipoGracia === "P") {
    return {
      interes,
      cuota: interes,
      amortizacion: 0,
      saldoFinal: saldoInicial,
    };
  }

  const amortizacion = cuota - interes;
  return {
    interes,
    cuota,
    amortizacion,
    saldoFinal: saldoInicial - amortizacion,
  };
}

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
