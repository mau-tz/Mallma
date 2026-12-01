// Pruebas automatizadas del API de Mallma (autenticación, base de datos y bitácora).
// Ejecutar con: npm test   (Node.js 22+)
import test from "node:test";
import assert from "node:assert/strict";
import { makeApi } from "../lib/api.mjs";
import { cycle, today, addMonths } from "../public/finance.js";
const mem=new Map(); let etagN=0;
const store={async getWithMetadata(k){return mem.get(k)??null},async setJSON(k,data,o={}){const old=mem.get(k);if((o.onlyIfNew&&old)||(o.onlyIfMatch&&old?.etag!==o.onlyIfMatch))return{modified:false};const etag=String(++etagN);mem.set(k,{data:structuredClone(data),etag});return{modified:true,etag}},async delete(k){mem.delete(k)}};
const api=makeApi(store);
let cookie="";
async function call(action,data={},ck=cookie,ip="1.1.1.1"){const r=await api(new Request("http://localhost/.netlify/functions/api",{method:"POST",headers:{"content-type":"application/json",cookie:ck},body:JSON.stringify({action,data})}),{ip});const sc=r.headers.get("set-cookie");const b=await r.json();return{status:r.status,body:b,sc}}
const out=[];const T=(id,name,ok,detail)=>out.push([id,name,ok,detail]);
let r=await call("signup",{name:"Ana",store:"Bodega A",email:"a@test.pe",password:"corta"});T("S01","Registro con contraseña < 12",r.status===400,r.status+" "+r.body.error);
r=await call("signup",{name:"Ana",store:"Bodega A",email:"a@test.pe",password:"ClaveSegura2026"});T("S02","Registro de propietario y tienda",r.status===200&&/HttpOnly/.test(r.sc),r.status+" rol="+r.body.user?.role+" cookie HttpOnly");
const auth=[...mem.entries()].find(([k])=>k.startsWith("auth/"))[1].data;T("S03","Contraseña almacenada como hash scrypt+sal",!JSON.stringify(auth).includes("ClaveSegura2026")&&auth.digest.length===128&&auth.salt.length===32,"salt 16 B, digest 64 B, sin texto plano");
r=await call("signup",{name:"X",store:"B",email:"a@test.pe",password:"ClaveSegura2026"});T("S04","Correo duplicado",r.status===400,r.body.error);
r=await call("login",{email:"a@test.pe",password:"ClaveIncorrecta1"});T("S05","Login con contraseña incorrecta",r.status===401,r.status+" "+r.body.error);
r=await call("login",{email:"a@test.pe",password:"ClaveSegura2026"});T("S06","Login correcto",r.status===200,"sesión 8 h");cookie=r.sc.split(";")[0];
r=await call("client",{name:"Sin sesión",limit:100},"");T("S07","Operación sin sesión",r.status===401,r.status+" "+r.body.error);
r=await call("client",{name:"María Torres",dni:"45678912",limit:2500});T("S08","Alta de cliente",r.status===200,"id "+r.body.result?.id?.slice(0,8));const cid=r.body.result.id;
r=await call("client",{name:"Otro",dni:"45678912",limit:100});T("S09","DNI duplicado",r.status===400,r.body.error);
r=await call("product",{name:"Arroz 5kg",kind:"product",cash:120,list:110});T("S10","Precio lista < contado",r.status===400,r.body.error);
r=await call("product",{name:"Arroz 5kg",kind:"product",cash:24,list:25});T("S11","Alta de producto",r.status===200,"");
const purchase=addMonths(today(),-2,10); const c=cycle(purchase,28,15);
r=await call("credit",{version:2,requestId:"q1",clientId:cid,description:"Abarrotes",mode:"account",cash:100,list:100,purchase,cut:c.cut,due:c.due,rate:24,moraRate:50});T("S12","Venta en cuenta corriente",r.status===200,"compra "+purchase+" corte "+c.cut+" pago "+c.due+" total "+r.body.result?.quote?.total);const crid=r.body.result.id;
r=await call("credit",{version:2,requestId:"q2",clientId:cid,description:"Excede",mode:"account",cash:3000,list:3000,purchase,cut:c.cut,due:c.due,rate:24,moraRate:50});T("S13","Venta que excede la línea",r.status===400,r.body.error);
r=await call("credit",{version:2,requestId:"q3",clientId:cid,description:"x",mode:"account",cash:100,list:100,purchase,cut:"2020-01-01",due:c.due,rate:24,moraRate:50});T("S14","Fecha de corte manipulada",r.status===400,r.body.error);
r=await call("payment",{creditId:crid,id:"p1",date:today(),amount:999999});T("S15","Pago mayor al exigible",r.status===400,r.body.error.slice(0,60));
r=await call("payment",{creditId:crid,id:"p2",date:today(),amount:50});T("S16","Registro de pago e imputación",r.status===200,JSON.stringify(r.body.result?.allocation));
r=await call("user",{name:"Lucía",email:"c@test.pe",password:"ClaveCajero2026",role:"cashier"});T("S17","Alta de usuario cajero",r.status===200,"");
r=await call("login",{email:"c@test.pe",password:"ClaveCajero2026"});const ck2=r.sc.split(";")[0];
r=await call("settings",{rate:30,moraRate:50,basis:360,cutDay:28,payDay:15},ck2);T("S18","Cajero intenta cambiar configuración",r.status===400||r.status===403,r.body.error);
r=await call("session",{},ck2);T("S19","Cajero no ve bitácora ni usuarios",r.body.db.audit.length===0&&r.body.db.users.length===0,"audit=[] users=[]");
r=await call("signup",{name:"Beto",store:"Bodega B",email:"b@test.pe",password:"ClaveSegura2026"});const ckB=r.sc.split(";")[0];
r=await call("payment",{creditId:crid,id:"p3",date:today(),amount:1},ckB);T("S20","Aislamiento entre tiendas (multi-tenant)",r.status===400&&r.body.db===undefined,r.body.error);
r=await call("session");const audit=r.body.db.audit;T("S21","Bitácora de operaciones",audit.length>=5,audit.map(a=>a.action).join(", "));
r=await call("logout");r=await call("session");T("S22","Cierre de sesión invalida el token",r.body.user===null,"");
let blocked=false;for(let i=0;i<30;i++){const x=await call("login",{email:"z@test.pe",password:"ClaveIncorrecta1"},"","9.9.9.9");if(x.status===429){blocked=true;break}}T("S23","Límite de intentos (25 por 15 min)",blocked,"HTTP 429");
for (const [id,name,ok,detail] of out) test(id+" · "+name,()=>assert.ok(ok,detail));
