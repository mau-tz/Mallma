import { quote, ledger, cycle } from "./public/finance.js";
const s={basis:360};
// Enunciado-like: compra 2026-10-10 corte 28 pago 15, TEA 34.4888824%, 4 meses
const c=cycle("2026-10-10",28,15);
console.log("cycle",c);
const q=quote({version:2,mode:"installments",cash:560,list:600,purchase:"2026-10-10",cut:c.cut,months:4,rate:34.4888824,moraRate:"",paymentFrequency:"monthly",gracePlan:["S","S","S","S"]},s);
console.log(q.rows.map(r=>[r.due,r.opening,r.interest,r.principal,r.amount,r.balance].join(" | ")).join("\n"));
console.log("graceDays",q.graceDays,"financed",q.financed,"tcea",q.tcea);
const q2=quote({version:2,mode:"installments",cash:560,list:600,purchase:"2026-10-10",cut:c.cut,months:4,rate:34.4888824,moraRate:"",paymentFrequency:"monthly",gracePlan:["T","S","S","S"]},s);
console.log(q2.rows.map(r=>[r.grace,r.due,r.opening,r.interest,r.principal,r.amount,r.balance].join(" | ")).join("\n"));
const a=quote({version:2,mode:"account",cash:100,list:100,purchase:"2026-10-10",cut:c.cut,due:c.due,rate:24,moraRate:12},s);
console.log("account",a.rows[0], a.purchaseToPay);
const cr={quote:a,payments:[]};
console.log("mora 7 dias", ledger(cr,"2026-11-22").mora);
