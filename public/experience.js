import {
  quote,
  ledger,
  registerPayment,
  cycle,
  today,
  periodDates,
  addMonths,
  number,
  money,
  effective,
  days,
} from "./finance.js";
import { uid, DEFAULT_MORA_TEA } from "./model.js";

export function experience(h) {
  const {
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
  } = h;
  const $ = (s) => document.querySelector(s),
    state = h.state;
  let step = 0,
    reviewTab = "schedule",
    debtTab = "schedule",
    configTab = "rates",
    configDraft = null,
    paymentDraft = null,
    lastDebt = "";
  const types = [
    ["S", "Sin gracia · cuota normal"],
    ["T", "Gracia total · pago S/ 0"],
    ["P", "Gracia parcial · solo interés"],
  ];
  const label = (g) =>
    ({ T: "Total", P: "Parcial", S: "Sin gracia" })[g] || "Sin gracia";
  const btn = (text, key, extra = "") =>
    `<button type="button" class="btn secondary" data-v2="${key}" ${extra}>${text}</button>`;
  const empty = (text) => `<div class="empty">${text}</div>`;
  const error = (err) => {
    const box = $("#form-error");
    if (box) {
      box.innerHTML = `<div class="error" role="alert">${esc(err.message)}</div>`;
      box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else toast(err.message);
  };
  const tabs = (items, current, kind) =>
    `<nav class="view-tabs no-print" aria-label="Secciones">${items.map(([v, t]) => `<button type="button" data-tab-kind="${kind}" data-tab="${v}" class="${current === v ? "active" : ""}" aria-current="${current === v ? "page" : "false"}">${t}</button>`).join("")}</nav>`;
  const fold = (title, body, open = false) =>
    `<details class="disclosure" ${open ? "open" : ""}><summary>${title}<span aria-hidden="true">＋</span></summary><div class="disclosure-body">${body}</div></details>`;
  function syncDraft() {
    const { draft, db } = state();
    const f = $("#wizard-form");
    if (f) Object.assign(draft, Object.fromEntries(new FormData(f)));
    draft.version = 2;
    const c = cycle(draft.purchase, db.settings.cutDay, db.settings.payDay);
    draft.cut = c.cut;
    const noGrace = draft.mode === "installments" && draft.hasGrace === "no";
    draft.graceEnd = noGrace ? draft.purchase : c.due;
    draft.due =
      draft.mode === "account"
        ? c.due
        : noGrace
          ? addMonths(draft.purchase, 1)
          : addMonths(c.due, 1, Number(db.settings.payDay));
  }
  function makeDraft(clientId) {
    step = 0;
    reviewTab = "schedule";
    const { db } = state(),
      s = db.settings,
      c = cycle(today(), s.cutDay, s.payDay);
    return {
      version: 2,
      requestId: uid(),
      clientId: clientId || db.clients[0]?.id || "",
      description: "",
      cash: "",
      list: "",
      purchase: today(),
      cut: c.cut,
      due: c.due,
      mode: "account",
      months: 4,
      hasGrace: "yes",
      type: "TEA",
      rate: Number(s.rate) || 24,
      moraRate: Number(s.moraRate) > 0 ? s.moraRate : DEFAULT_MORA_TEA,
      frequency: 12,
    };
  }
  const steps = (active) =>
    `<ol class="wizard-steps" aria-label="Pasos de la venta">${["Compra", "Condiciones", "Gracia y fechas", "Revisión"].map((t, i) => `<li class="${i === active ? "current" : i < active ? "done" : ""}" ${i === active ? 'aria-current="step"' : ""}><span>${i < active ? "✓" : i + 1}</span><b>${t}</b></li>`).join("")}</ol>`;
  function sale() {
    let { draft: d, db, user } = state();
    if (!d) {
      d = makeDraft();
      h.set({ draft: d });
    }
    const c = db.clients.find((c) => c.id === d.clientId);
    const available = c ? money(c.limit - used(c.id)) : 0;
    let body = "";
    if (step === 0)
      body = `<div class="form-grid">${select(
        "clientId",
        "¿Quién compra?",
        db.clients.map((c) => [c.id, c.name]),
        d.clientId,
        "",
        "required",
      )}<div class="field field-action"><label>¿Es un cliente nuevo?</label>${button(icon("plus") + "Registrar cliente", "new-client", "secondary")}</div>${select("productId", "Producto o servicio del catálogo", [["", "Ingresar compra manualmente"], ...db.products.map((p) => [p.id, p.name])], d.productId || "")}${field("purchase", "Fecha de compra", d.purchase, "date", "", 'required max="' + today() + '"')}<div class="span2">${field("description", "¿Qué está comprando?", d.description, "text", "Describe los productos o servicios de esta venta.", 'required maxlength="160" placeholder="Ej.: canasta de abarrotes"')}</div>${field("cash", "Precio al contado (S/)", d.cash, "number", "Importe que pagaría hoy al contado.", 'required min="0.01" step="0.01"')}${field("list", "Precio de lista a crédito (S/) · opcional", d.list, "number", "Base a financiar. Si lo dejas vacío se usa el precio contado; el interés ya se cobra con la TEA.", 'min="0.01" step="0.01"')}</div>`;
    if (step === 1)
      body = `<div class="form-grid"><div class="span2">${select(
        "mode",
        "¿Cómo pagará el cliente?",
        [
          ["account", "Un pago por ciclo de corte"],
          ["installments", "Cuotas periódicas · método francés"],
        ],
        d.mode,
      )}</div>${
        d.mode === "installments"
          ?             field(
              "months",
              "Número de cuotas mensuales",
              d.months,
              "number",
              "Las cuotas vencen el día de pago de cada mes, después de la gracia del ciclo.",
              'required min="1" max="60" step="1"',
            ) +
            select(
              "hasGrace",
              "¿El crédito tiene periodo de gracia?",
              [
                ["yes", "Sí · gracia total hasta la fecha de pago del ciclo"],
                ["no", "No · el préstamo inicia con el monto acordado"],
              ],
              d.hasGrace || "yes",
            )
          : ""
      }</div><div class="inline-facts"><div><span>Fecha de corte</span><b>${fmt(d.cut)}</b></div>${d.mode === "installments" && d.hasGrace === "no" ? "" : `<div><span>${d.mode === "account" ? "Fecha de pago" : "Fin de la gracia total"}</span><b>${fmt(d.graceEnd || d.due)}</b></div>`}${d.mode === "installments" ? `<div><span>Primera cuota</span><b>${fmt(d.due)}</b></div>` : ""}</div><div class="soft-section"><h3>Tasas del crédito</h3><p class="sub">Todas las tasas son efectivas anuales (TEA). La TEA moratoria es obligatoria y viene predeterminada en un valor alto para desincentivar el atraso.</p><div class="form-grid mt">${field("rate", "Tasa efectiva anual TEA (%)", d.rate, "number", "TEA. Valor predeterminado del proyecto: 24 %. Debe ser mayor que cero.", 'required min="0.0001" max="1000" step="0.0001" ' + (user.role === "cashier" ? "readonly" : ""))}${field("moraRate", "TEA moratoria (%)", d.moraRate, "number", "Obligatoria. Nunca puede ser menor que la TEA. Predeterminada: " + DEFAULT_MORA_TEA + " %.", 'required min="' + (Number(d.rate) || 0.0001) + '" max="1000" step="0.0001" ' + (user.role === "cashier" ? "readonly" : ""))}</div></div>`;
    if (step === 2)
      body =
        d.mode === "account"
          ? `<div class="choice-explainer">${icon("calendar")}<h2>Un pago al cierre del ciclo</h2><p>Esta venta vence el <strong>${fmt(d.due)}</strong>. Los intereses se calculan desde la compra hasta ese vencimiento.</p><p class="sub">La gracia por períodos se configura en los créditos en cuotas.</p></div>`
          : `${d.hasGrace === "no" ? `<div class="choice-explainer">${icon("calendar")}<h2>Sin periodo de gracia</h2><p>El préstamo inicia con el monto acordado (saldo inicial = ${sol(Number(d.list) || 0)}), sin sumarle intereses.</p><p>Paga <strong>${esc(String(d.months))} cuotas mensuales</strong> con el método francés vencido ordinario, la primera el <strong>${fmt(d.due)}</strong>.</p>` : `<div class="choice-explainer">${icon("calendar")}<h2>Gracia total hasta la fecha de pago del ciclo</h2><p>Desde la compra (${fmt(d.purchase)}) hasta el <strong>${fmt(d.graceEnd)}</strong> el cliente no paga; el interés de esos días se capitaliza antes de calcular la cuota.</p><p>Luego paga <strong>${esc(String(d.months))} cuotas mensuales</strong> con el método francés vencido ordinario, la primera el <strong>${fmt(d.due)}</strong>.</p>`}</div>`;
    return (
      header(
        "Nueva venta al crédito",
        "Una decisión a la vez. Los datos se conservan al volver entre pasos.",
      ) +
      steps(step) +
      `<div class="wizard-layout"><section class="panel wizard-panel"><div class="panel-head"><div><span class="section-kicker">PASO ${step + 1} DE 4</span><h2>${["Registra la compra", "Define cómo se pagará", "Revisa la gracia y las fechas"][step]}</h2></div></div><form id="wizard-form"><div class="panel-body">${body}<div id="form-error"></div></div><div class="wizard-footer">${step ? btn("← Anterior", "previous") : '<span class="sub">Todos los importes están en soles.</span>'}<button class="btn primary" type="submit" ${!db.clients.length ? "disabled" : ""}>${step === 2 ? "Calcular y revisar" : "Continuar"} ${icon("arrow")}</button></div></form></section><aside class="wizard-aside"><div class="sticky-summary"><div class="eyebrow">ESTA VENTA</div><h2>${esc(c?.name || "Selecciona un cliente")}</h2><p class="sub mt">${esc(d.description || "Aún no ingresaste la compra.")}</p>${row("Precio al contado", d.cash ? sol(d.cash) : "—")}${row("Precio a crédito", d.list ? sol(d.list) : "—")}<hr>${row("Línea total", sol(c?.limit))}${row("Utilizada", sol(c ? used(c.id) : 0))}<div class="available"><span>Crédito disponible</span><strong>${sol(available)}</strong></div><p class="helper">La confirmación verifica también los intereses que se capitalicen durante la gracia.</p></div><div class="side-tip">${icon("shield")}<p>La venta se registra únicamente después de revisar y confirmar el cronograma.</p></div></aside></div>`
    );
  }
  function schedule(q, l) {
    return table(
      [
        "Período",
        "Vencimiento",
        "Gracia",
        "TEA",
        "Tasa del período",
        "Saldo inicial",
        "Interés",
        "Cuota",
        "Amortización",
        "Saldo final",
        ...(l ? ["Pendiente", "Estado"] : []),
      ],
      (l?.rows || q.rows).map((r, i) => {
        const g = r.grace || "S";
        const status =
          g === "T"
            ? "Sin pago"
            : r.remaining < 0.01
              ? "Pagada"
              : r.overdueDays
                ? "Vencida"
                : "Pendiente";
        return [
          String(r.n).padStart(2, "0"),
          fmt(r.due),
          `<span class="grace-badge ${g}">${g} · ${label(g)}</span>`,
          pct(r.tea ?? q.tea),
          pct(r.periodic ?? q.periodic ?? q.monthly),
          sol(r.opening ?? (i ? q.rows[i - 1].balance : q.financed)),
          `${sol(r.interest)}${g === "T" ? '<small class="table-note">Se capitaliza</small>' : ""}`,
          `<strong>${sol(r.amount)}</strong>`,
          sol(r.principal),
          sol(r.balance),
          ...(l ? [sol(r.remaining), badge(status)] : []),
        ];
      }),
    );
  }
  function calculations(q) {
    const french = q.mode === "installments" && q.version === 2 && q.rows[0]?.n === 0;
    return `<div class="detail-grid">${row(q.mode === "account" ? "Días de compra a pago (m)" : "Días de compra al fin de la gracia (g)", q.purchaseToPay + " días")}${row("Días de gracia total", q.graceDays + " días")}${row("TEA (tasa efectiva anual)", pct(q.tea))}${row(q.mode === "account" ? "Tasa efectiva del período (TEP)" : "Tasa efectiva mensual (TEM)", pct(q.periodic ?? q.monthly))}${row("Tasa diaria efectiva", pct(q.daily))}${row("TEA moratoria", q.moraRate + " %")}${row("Tasa diaria moratoria", pct(q.version === 2 ? q.moraDaily : q.moraRate / 100 / q.basis))}${row("Cuotas", q.mode === "account" ? 1 : q.rows.filter((r) => r.grace === "S").length)}${row("Capital (precio de lista)", sol(q.list))}${row("Intereses capitalizados en gracia", sol(q.graceInterest))}${row("Capital financiado (P = Sg)", sol(q.financed))}${french ? row("Cuota constante (R)", sol(q.regularPayment)) : ""}</div><div class="formula-notes"><h3>Cómo se obtiene el resultado</h3><p><b>Equivalencia de tasas:</b> TEP = (1 + TEA)<sup>d / ${q.basis}</sup> − 1. Todas las tasas son efectivas; d = días del plazo (m en cuenta corriente, g en la gracia y 30 para la TEM).</p>${q.mode === "account" ? "<p><b>Cuenta corriente:</b> interés = capital × TEP de m días; total = capital + interés.</p>" : (q.hasGrace === false ? "<p><b>Sin gracia:</b> el saldo inicial es el monto acordado (P = S0); no se capitalizan intereses.</p>" : "<p><b>Gracia total:</b> Sg = S0 × (1 + TEA)<sup>g / " + q.basis + "</sup>; el interés de la gracia se capitaliza.</p>") + "<p><b>Método francés vencido ordinario:</b> R = P × TEM / [1 − (1 + TEM)<sup>−n</sup>]; interés = saldo × TEM; amortización = R − interés. La última cuota ajusta los centavos.</p>"}<p><b>Mora:</b> capital vencido × [(1 + TEA moratoria)<sup>d / ${q.basis}</sup> − 1], con d = días de atraso.</p><p><b>TCEA:</b> tasa anual que iguala el precio al contado con el valor actual de todos los pagos, con fechas reales y 365 días. No incluye mora contingente.</p></div>`;
  }
  function summary() {
    const { currentQuote: q, draft: d } = state();
    if (!q) return empty("Primero calcula una venta.");
    const regular = q.regularPayment ?? q.rows[0].amount;
    return (
      header(
        "Revisa antes de confirmar",
        `${esc(clientName(d.clientId))} · ${esc(d.description)}`,
        button(icon("print") + "Imprimir", "print", "secondary"),
      ) +
      steps(3) +
      `<div class="review-hero"><div><div class="eyebrow">MONTO TOTAL A PAGAR</div><strong>${sol(q.total)}</strong><p>Sin mora · ${q.mode === "account" ? "Un pago por corte" : q.rows.length + " períodos en el cronograma"}</p></div><div><span>${q.mode === "account" ? "Pago del ciclo" : "Cuota en períodos sin gracia"}</span><b>${sol(regular)}</b><small>${q.mode === "account" ? fmt(q.due) : "La última cuota puede ajustar centavos."}</small></div><div><span>TCEA</span><b>${pct7(q.tcea)}</b><small>Costo anual sobre el precio contado.</small></div></div><div class="review-facts">${row("Capital gastado", sol(q.list))}${row("Interés efectivo total", sol(q.effectiveInterest ?? q.total - q.list))}${row("Interés incluido por gracia", sol(q.graceInterest))}</div>${tabs(
        [
          ["schedule", "Cronograma completo"],
          ["conditions", "Condiciones"],
          ["math", "Detalle del cálculo"],
        ],
        reviewTab,
        "review",
      )}<section class="panel"><div class="panel-head"><h2>${{ schedule: "Así se pagará este crédito", conditions: "Condiciones de la operación", math: "Datos intermedios y fórmulas" }[reviewTab]}</h2>${reviewTab === "schedule" ? btn("Descargar CSV", "csv") : ""}</div><div class="tab-section ${reviewTab === "schedule" ? "" : "panel-body"}">${reviewTab === "schedule" ? schedule(q) : reviewTab === "math" ? calculations(q) : `<div class="detail-grid">${row("Cliente", esc(clientName(d.clientId)))}${row("Modalidad", q.mode === "account" ? "Cuenta corriente" : "Método francés vencido")}${row("Precio contado", sol(q.cash))}${row("Fecha de compra", fmt(q.purchase))}${row("Fecha de corte", fmt(q.cut))}${row("Primera fecha programada", fmt(q.due))}${row("Tasa efectiva", q.type + " " + q.rate + " %")}${row("TEA moratoria", q.moraRate + " %")}${row("Frecuencia", q.mode === "account" ? "Por corte" : q.paymentFrequency === "fortnightly" ? "Cada 15 días" : "Mensual")}${row("Base para conversión", q.basis + " días")}${row("Estado al confirmar", ledger({ quote: q, payments: [] }).state)}</div><div class="banner mt">La mora se calcula únicamente sobre capital vencido pendiente. En gracia total no existe una cuota exigible.</div>`}</div></section><div class="confirm-bar no-print"><div><b>¿Las condiciones son correctas?</b><p>Confirma después de revisar el cronograma con el cliente.</p><div id="form-error"></div></div><div class="actions">${btn("← Editar condiciones", "edit")}${button("Confirmar venta " + icon("check"), "confirm-credit")}</div></div>`
    );
  }
  function debt() {
    const { db, selected } = state(),
      c = db.credits.find((c) => c.id === selected);
    if (!c) return empty("Crédito no encontrado.");
    if (lastDebt !== c.id) {
      lastDebt = c.id;
      debtTab = "schedule";
    }
    const q = c.quote,
      l = ledger(c);
    return (
      header(
        esc(clientName(c.clientId)),
        `${esc(c.description)} · ${q.mode === "account" ? "Cuenta corriente" : "Cuotas mensuales"}`,
        btn(icon("print") + "Imprimir", "print-debt") +
          btn(
            "Registrar pago " + icon("plus"),
            "pay",
            `class="primary" ${l.payable <= 0 ? "disabled" : ""}`,
          ),
      ) +
      `<div class="debt-overview"><div><span>Saldo pendiente</span><strong>${sol(l.balance)}</strong>${badge(l.state)}</div><div>${row("Exigible hoy", sol(l.payable))}${row("Capital pendiente", sol(l.principal))}</div><div>${row("Interés pendiente", sol(l.interest))}${row("Mora pendiente", sol(l.mora))}</div></div>${q.version !== 2 ? '<div class="banner warning mb">Crédito anterior: conserva la tasa moratoria simple y las condiciones con las que se registró.</div>' : ""}${l.payable <= 0 && l.balance > 0 ? '<p class="helper">Todavía no hay cuotas exigibles. Puedes consultar todas las fechas en el cronograma.</p>' : ""}${tabs(
        [
          ["schedule", "Cronograma"],
          ["mora", "Detalle de mora"],
          ["payments", "Pagos realizados"],
          ["math", "Cálculos y condiciones"],
        ],
        debtTab,
        "debt",
      )}${panel(
        {
          schedule: "Plan de pagos",
          mora: "Mora al " + fmt(today()),
          payments: "Historial de pagos",
          math: "Cálculos y condiciones originales",
        }[debtTab],
        debtTab === "schedule"
          ? schedule(q, l)
          : debtTab === "mora"
            ? `<div class="panel-body"><div class="inline-facts"><div><span>${q.version === 2 ? "TEA moratoria" : "Tasa anual simple original"}</span><b>${q.moraRate} %</b></div><div><span>Tasa diaria equivalente</span><b>${pct(q.version === 2 ? q.moraDaily : q.moraRate / 100 / q.basis)}</b></div><div><span>Días de atraso máximos</span><b>${l.overdueDays} días</b></div></div><p class="helper">${q.version === 2 ? "Sin abonos: mora = capital vencido × [(1 + TEA moratoria)^(días / " + q.basis + ") − 1]. Con abonos, el capital pagado deja de generar mora desde su fecha; el cálculo conserva los días transcurridos de cada vencimiento." : "Este crédito usa la fórmula original de tasa anual simple."} La mora no se aplica sobre cuotas futuras ni sobre el interés de períodos de gracia parcial.</p></div>${table(
                [
                  "Vencimiento",
                  "Días de atraso pendientes",
                  "Capital vencido pendiente",
                  "Mora acumulada",
                  "Mora pendiente",
                ],
                l.rows
                  .filter((r) => r.due <= today() && r.grace !== "T")
                  .map((r) => [
                    fmt(r.due),
                    r.overdueDays,
                    sol(r.principalLeft),
                    sol(r.moraAccrued),
                    sol(r.moraLeft),
                  ]),
              )}`
            : debtTab === "payments"
              ? table(
                  [
                    "Fecha",
                    "Pago recibido",
                    "A mora",
                    "A interés",
                    "A capital",
                    "Medio",
                  ],
                  c.payments.map((p) => [
                    fmt(p.date),
                    sol(p.amount),
                    sol(p.allocation.mora),
                    sol(p.allocation.interest),
                    sol(p.allocation.principal),
                    esc(p.method),
                  ]),
                  "Aún no se registraron pagos para este crédito.",
                )
              : `<div class="panel-body"><div class="inline-facts"><div><span>Total original sin mora</span><b>${sol(q.total)}</b></div><div><span>TCEA</span><b>${pct7(q.tcea)}</b></div><div><span>Corte de origen</span><b>${fmt(q.cut)}</b></div></div>${calculations(q)}</div>`,
        "",
        debtTab === "schedule" ? btn("Descargar CSV", "csv") : "",
      )}`
    );
  }
  function settings() {
    const { db, user } = state();
    if (user.role !== "owner")
      return empty("Solo el propietario puede configurar las condiciones.");
    configDraft ??= { ...db.settings };
    const s = configDraft;
    let body = "";
    if (configTab === "rates")
      body = `<div class="form-grid">${field("rate", "Tasa efectiva anual TEA (%)", s.rate, "number", "TEA. Valor predeterminado del proyecto: 24 %. Debe ser mayor que cero.", 'required min="0.0001" max="1000" step="0.0001"')}${field("moraRate", "TEA moratoria (%)", Number(s.moraRate) > 0 ? s.moraRate : DEFAULT_MORA_TEA, "number", "Obligatoria. Valor predeterminado: " + DEFAULT_MORA_TEA + " % (alto, para desincentivar el atraso).", 'required min="0.0001" max="1000" step="0.0001"')}${select(
        "basis",
        "Base para la conversión de tasas",
        [
          [360, "360 días · referencia de clase"],
          [365, "365 días"],
        ],
        s.basis,
      )}</div><div class="rate-preview"><span>Tasa moratoria diaria equivalente</span><strong id="daily-rate">${s.moraRate ? pct((1 + Number(s.moraRate) / 100) ** (1 / Number(s.basis)) - 1) : "Sin mora configurada"}</strong><code>(1 + TEA moratoria)^(1 / ${s.basis}) − 1</code></div>`;
    if (configTab === "calendar") {
      const c = cycle(today(), Number(s.cutDay), Number(s.payDay));
      body = `<div class="form-grid">${field("cutDay", "Día de corte mensual", s.cutDay, "number", "Las compras posteriores pasan al siguiente ciclo.", 'required min="1" max="31" step="1"')}${field("payDay", "Día de pago del ciclo", s.payDay, "number", "Se usa la primera fecha de este día posterior al corte.", 'required min="1" max="31" step="1"')}</div><div class="calendar-example"><div class="eyebrow">EJEMPLO CON LA FECHA DE HOY</div><div class="inline-facts"><div><span>Compra</span><b>${fmt(today())}</b></div><div><span>Corte</span><b>${fmt(c.cut)}</b></div><div><span>Pago</span><b>${fmt(c.due)}</b></div></div><p class="helper">Si un día no existe en el mes, se utiliza su último día. Para ventas en cuotas, los vencimientos se generan con la frecuencia elegida en cada operación.</p></div>`;
    }
    if (configTab === "limits")
      body = `<div class="form-grid">${field("maxTea", "Tope de TEA (%)", s.maxTea ?? "", "number", "Vacío: no configurado.", 'min="0" max="1000" step="0.0001"')}${field("maxMora", "Tope moratorio (TEA %)", s.maxMora ?? "", "number", "Vacío: no configurado.", 'min="0" max="1000" step="0.0001"')}${field("limitSource", "Fuente del tope verificado", s.limitSource, "text", "", 'maxlength="300"')}${field("limitDate", "Fecha de verificación", s.limitDate, "date")}</div><div class="banner warning mt">Los topes deben ser verificados por el propietario. El sistema valida los valores configurados, pero no actualiza ni certifica automáticamente límites legales.</div>`;
    return (
      header(
        "Configuración financiera",
        "Ajusta una sección a la vez. Los cambios se aplican a nuevas ventas.",
      ) +
      `<div class="settings-layout"><aside class="settings-nav">${[
        ["rates", "credit", "Tasas de interés", "Efectiva y moratoria"],
        [
          "calendar",
          "calendar",
          "Calendario de corte",
          "Fechas de cuenta corriente",
        ],
        ["limits", "shield", "Topes permitidos", "Fuente y fecha de revisión"],
      ]
        .map(
          ([v, i, t, d]) =>
            `<button data-tab-kind="config" data-tab="${v}" class="${configTab === v ? "active" : ""}">${icon(i)}<span><b>${t}</b><small>${d}</small></span></button>`,
        )
        .join(
          "",
        )}</aside><section class="panel"><div class="panel-head"><h2>${{ rates: "Tasas de interés", calendar: "Calendario de corte", limits: "Topes de tasas" }[configTab]}</h2></div><form id="configuration-form"><div class="panel-body">${body}<div id="form-error"></div></div><div class="wizard-footer"><span class="sub">Los créditos existentes conservan sus condiciones.</span><button type="submit" class="btn primary">Guardar configuración</button></div></form></section></div>`
    );
  }
  function paymentModal() {
    const { db, selected } = state(),
      c = db.credits.find((c) => c.id === selected),
      l = ledger(c);
    paymentDraft ??= {
      id: uid(),
      creditId: c.id,
      date: today(),
      amount: l.payable,
      method: "Efectivo",
    };
    const d = paymentDraft;
    const overlay = document.createElement("div");
    overlay.className = "modal";
    overlay.innerHTML = `<section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="pay-title"><div class="modal-head"><div><div class="eyebrow">REGISTRAR PAGO</div><h2 id="pay-title">${esc(clientName(c.clientId))}</h2></div><button data-close-pay aria-label="Cerrar">✕</button></div><form id="payment-v2"><div class="form-grid">${field("date", "Fecha real de pago", d.date, "date", "", 'required max="' + today() + '"')}${field("amount", "Importe recibido (S/)", d.amount, "number", "", 'required min="0.01" step="0.01"')}<div class="span2">${select(
      "method",
      "Medio de pago",
      [
        ["Efectivo", "Efectivo"],
        ["Transferencia", "Transferencia"],
        ["Yape / Plin", "Yape / Plin"],
      ],
      d.method,
    )}</div></div><div id="payment-allocation"></div><div id="payment-error" role="alert"></div><div class="form-actions"><button type="button" data-close-pay class="btn secondary">Cancelar</button><button class="btn primary" type="submit">Confirmar pago</button></div><p class="helper">Se admiten pagos parciales de importes exigibles. Los adelantos con recálculo requieren una liquidación distinta.</p></form></section>`;
    document.body.append(overlay);
    const form = $("#payment-v2"),
      close = () => {
        overlay.remove();
        paymentDraft = null;
      };
    overlay
      .querySelectorAll("[data-close-pay]")
      .forEach((b) => (b.onclick = close));
    overlay.onkeydown = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const n = [...overlay.querySelectorAll("input,select,button")];
        if (e.shiftKey && document.activeElement === n[0]) {
          e.preventDefault();
          n.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === n.at(-1)) {
          e.preventDefault();
          n[0].focus();
        }
      }
    };
    const preview = () => {
      Object.assign(d, Object.fromEntries(new FormData(form)));
      try {
        const p = registerPayment(c, d),
          before = ledger(c, d.date);
        $("#payment-allocation").innerHTML =
          `<div class="allocation-card"><h3>Aplicación del pago</h3>${row("Exigible en esta fecha", sol(before.payable))}${row("1 · Mora", sol(p.allocation.mora))}${row("2 · Interés efectivo", sol(p.allocation.interest))}${row("3 · Capital", sol(p.allocation.principal))}${row("Saldo después del pago", sol(money(before.balance - p.amount)))}</div>`;
        $("#payment-error").innerHTML = "";
      } catch (err) {
        $("#payment-allocation").innerHTML = "";
        $("#payment-error").innerHTML =
          `<div class="error">${esc(err.message)}</div>`;
      }
    };
    form.oninput = preview;
    preview();
    form.querySelector("input")?.focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      Object.assign(d, Object.fromEntries(new FormData(form)));
      e.submitter.disabled = true;
      try {
        registerPayment(c, d);
        const p = await mutate("payment", { ...d, creditId: c.id });
        h.set({ lastReceipt: { ...p, creditId: c.id } });
        close();
        h.navigate("receipt");
      } catch (err) {
        $("#payment-error").innerHTML =
          `<div class="error">${esc(err.message)}</div>`;
        e.submitter.disabled = false;
      }
    };
  }
  function exportCSV() {
    const { page, currentQuote, db, selected } = state(),
      q =
        page === "summary"
          ? currentQuote
          : db.credits.find((c) => c.id === selected)?.quote;
    if (!q) return;
    const cells = [
      [
        "Periodo",
        "Vencimiento",
        "Gracia",
        "TEA porcentaje",
        "Tasa periodo porcentaje",
        "Saldo inicial",
        "Interes",
        "Cuota",
        "Amortizacion",
        "Saldo final",
      ],
      ...q.rows.map((r, i) => [
        r.n,
        r.due,
        r.grace || "S",
        (q.tea * 100).toFixed(8),
        ((r.periodic ?? q.periodic ?? q.monthly) * 100).toFixed(8),
        r.opening ?? (i ? q.rows[i - 1].balance : q.financed),
        r.interest,
        r.amount,
        r.principal,
        r.balance,
      ]),
    ];
    const blob = new Blob(
        [
          "\ufeff" +
            cells
              .map((r) =>
                r
                  .map((c) => '"' + String(c).replace(/"/g, '""') + '"')
                  .join(";"),
              )
              .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "Mallma-cronograma.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function printCredit() {
    const { page, currentQuote, db, selected, draft } = state(),
      q =
        page === "summary"
          ? currentQuote
          : db.credits.find((c) => c.id === selected)?.quote;
    if (!q) {
      window.print();
      return;
    }
    const id =
      page === "summary"
        ? draft.clientId
        : db.credits.find((c) => c.id === selected).clientId;
    const print = document.createElement("section");
    print.id = "credit-print";
    print.innerHTML = `<h1>Mallma · Hoja resumen y cronograma</h1><p>${esc(db.name)} · ${esc(clientName(id))}</p><div class="detail-grid">${row("Precio contado", sol(q.cash))}${row("Capital gastado", sol(q.list))}${row("Intereses efectivos", sol(q.effectiveInterest ?? q.total - q.list))}${row("Monto total a pagar", sol(q.total))}${row("TCEA", pct7(q.tcea))}${row(q.version === 2 ? "TEA moratoria" : "Tasa moratoria anual original", q.moraRate + " %")}</div>${schedule(q)}${calculations(q)}`;
    document.body.append(print);
    document.body.classList.add("printing-credit");
    const cleanup = () => {
      print.remove();
      document.body.classList.remove("printing-credit");
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
    setTimeout(cleanup, 1000);
  }
  function bind() {
    document.querySelectorAll("[data-tab-kind]").forEach(
      (b) =>
        (b.onclick = () => {
          if (b.dataset.tabKind === "review") reviewTab = b.dataset.tab;
          if (b.dataset.tabKind === "debt") debtTab = b.dataset.tab;
          if (b.dataset.tabKind === "config") {
            const f = $("#configuration-form");
            if (f) {
              if (!f.reportValidity()) return;
              Object.assign(configDraft, Object.fromEntries(new FormData(f)));
            }
            configTab = b.dataset.tab;
          }
          h.render();
        }),
    );
    document.querySelectorAll("[data-v2]").forEach(
      (b) =>
        (b.onclick = () => {
          try {
            const a = b.dataset.v2;
            if (a === "previous") {
              syncDraft();
              step = Math.max(0, step - 1);
              h.render();
            }
            if (a === "edit") {
              step = 1;
              h.navigate("sale");
            }
            if (a === "csv") exportCSV();
            if (a === "pay") paymentModal();
            if (a === "print-debt") printCredit();
            if (a.startsWith("grace-")) {
              syncDraft();
              const d = state().draft;
              if (a === "grace-reset") d.gracePlan.fill("S");
              else if (d.gracePlan.length > 1)
                d.gracePlan[0] = a === "grace-first-total" ? "T" : "P";
              else
                throw Error(
                  "El único período debe cancelar el crédito. Amplía el plazo para agregar gracia.",
                );
              h.render();
            }
          } catch (err) {
            error(err);
          }
        }),
    );
    if (["summary", "debt"].includes(state().page))
      document
        .querySelectorAll('[data-action="print"]')
        .forEach((b) => (b.onclick = printCredit));
    const f = $("#wizard-form");
    if (f) {
      f.oninput = () => {
        Object.assign(state().draft, Object.fromEntries(new FormData(f)));
      };
      f.onchange = (e) => {
        try {
          if (e.target.dataset.graceIndex !== undefined) {
            state().draft.gracePlan[Number(e.target.dataset.graceIndex)] =
              e.target.value;
            return;
          }
          const name = e.target.name;
          syncDraft();
          if (name === "productId") {
            const p = state().db.products.find((p) => p.id === e.target.value);
            if (p) {
              Object.assign(state().draft, {
                cash: p.cash,
                list: p.list,
                description: p.name,
              });
            }
          }
          if (
            [
              "clientId",
              "productId",
              "purchase",
              "type",
              "mode",
              "months",
              "paymentFrequency",
            ].includes(name)
          ) {
            h.render();
          }
        } catch (err) {
          error(err);
        }
      };
      f.onsubmit = (e) => {
        e.preventDefault();
        try {
          syncDraft();
          const { draft: d, db } = state();
          if (step === 0) {
            if (!db.clients.some((c) => c.id === d.clientId))
              throw Error("Selecciona un cliente.");
            number(d.cash, "Precio contado", 0.01);
            if (d.list === "" || d.list == null) d.list = d.cash;
            number(d.list, "Precio lista", Number(d.cash));
            if (
              Number(d.list) >
              db.clients.find((c) => c.id === d.clientId).limit -
                used(d.clientId)
            )
              throw Error(
                "La operación supera el límite de crédito disponible.",
              );
          }
          if (step === 1) {
            number(d.rate, "Tasa efectiva anual (TEA)", 0.000001, 1000);
            number(d.moraRate, "TEA moratoria", 0.000001, 1000);
            if (
              d.mode === "installments" &&
              (!Number.isInteger(Number(d.months)) ||
                d.months < 1 ||
                d.months > 60)
            )
              throw Error("Ingresa entre 1 y 60 cuotas enteras.");
          }
          if (step < 2) {
            step++;
            h.render();
            window.scrollTo(0, 0);
          } else {
            const q = quote(d, db.settings),
              c = db.clients.find((c) => c.id === d.clientId);
            if (q.financed > money(c.limit - used(c.id)))
              throw Error(
                "El capital con los intereses de gracia supera la línea disponible. Reduce el monto.",
              );
            h.set({ currentQuote: q });
            reviewTab = "schedule";
            h.navigate("summary");
          }
        } catch (err) {
          error(err);
        }
      };
    }
    const config = $("#configuration-form");
    if (config) {
      config.oninput = () => {
        Object.assign(configDraft, Object.fromEntries(new FormData(config)));
        const rate = $("#daily-rate");
        if (rate)
          rate.textContent = pct(
            (1 + Number(configDraft.moraRate) / 100) **
              (1 / Number(configDraft.basis)) -
              1,
          );
      };
      config.onchange = (e) => {
        if (e.target.name === "type" || e.target.name === "basis") {
          Object.assign(configDraft, Object.fromEntries(new FormData(config)));
          h.render();
        }
      };
      config.onsubmit = async (e) => {
        e.preventDefault();
        e.submitter.disabled = true;
        try {
          Object.assign(configDraft, Object.fromEntries(new FormData(config)));
          await mutate("settings", configDraft);
          configDraft = null;
          h.render();
          toast("Configuración guardada para nuevas ventas.");
        } catch (err) {
          error(err);
          e.submitter.disabled = false;
        }
      };
    }
  }
  function reset() {
    step = 0;
    configDraft = null;
    paymentDraft = null;
    lastDebt = "";
  }
  return {
    sale,
    summary,
    debt,
    settings,
    schedule,
    calculations,
    makeDraft,
    bind,
    reset,
  };
}
