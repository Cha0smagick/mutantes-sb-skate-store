#!/usr/bin/env node
// scripts/check.mjs — autochequeo de datos y utilidades. Sale con codigo 1 si algo falla.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { buildAffiliateUrl, matchCatalogs, CATEGORIES, saving } from "./lib.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");
const read = f => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));
let errors = 0;
const fail = msg => { errors++; console.error("FALLO: " + msg); };
const ok = (cond, msg) => { if (!cond) fail(msg); return cond; };

// --- tests unitarios de las utilidades --------------------------------------
try {
  const r0 = { id: "shop", affiliate: { tag: "", template: "" } };
  assert.equal(buildAffiliateUrl(r0, "https://shop.example/products/x"), "https://shop.example/products/x");
  const r1 = { id: "shop", affiliate: { tag: "MIID", template: "https://net.example/r?aff={tag}&to={url}" } };
  assert.equal(buildAffiliateUrl(r1, "https://shop.example/products/x?y=1"), "https://net.example/r?aff=MIID&to=" + encodeURIComponent("https://shop.example/products/x?y=1"));
  assert.throws(() => buildAffiliateUrl({ id: "shop", affiliate: { tag: "MIID", template: "" } }, "https://x"));
  const A = [{ id: "1", title: "Vans Skate Old Skool Shoes Black / White", vendor: "Vans", type: "Shoes" }];
  const B = [
    { id: "2", title: "Vans Skate Old Skool Shoes - Black/White", vendor: "Vans", type: "Skate Shoes" },
    { id: "3", title: "Vans Skate Old Skool Shoes - Black/Black", vendor: "Vans", type: "Skate Shoes" },
    { id: "4", title: "Vans Skate Old Skool Shoes - Navy/White", vendor: "Vans", type: "Shoes" },
  ];
  const m = matchCatalogs(A, B, 0.8);
  assert.equal(m.length, 1);
  assert.equal(m[0].b.id, "2");
  const C = [{ id: "5", title: "Spitfire 54mm Formula Four Wheels 99a", vendor: "Spitfire", type: "Wheels" }];
  const D = [{ id: "6", title: "Spitfire 53mm Formula Four Wheels 99a", vendor: "Spitfire", type: "Wheels" }];
  assert.equal(matchCatalogs(C, D, 0.8).length, 0, "no debe emparejar medidas distintas");
  assert.equal(saving([{ price: 10 }, { price: 20 }]).amount, 10);
  console.log("tests unitarios: OK");
} catch (e) {
  fail("tests unitarios: " + e.message);
}

// --- datos -------------------------------------------------------------------
const retailers = read("retailers.json");
const sources = read("sources.json");
const products = read("products.json");
const fx = read("fx.json");
ok(fx && fx.base === "USD" && fx.rates && Object.keys(fx.rates).length > 0, "fx.json invalido");

ok(Array.isArray(retailers) && retailers.length > 0, "retailers.json vacio");
const rIds = new Set();
for (const r of retailers) {
  ok(typeof r.id === "string" && r.id && !rIds.has(r.id), "retailer id invalido/duplicado: " + r.id);
  rIds.add(r.id);
  ok(/^https:\/\//.test(r.url || ""), `retailer ${r.id}: url invalida`);
  ok(/^[A-Z]{3}$/.test(r.currency || ""), `retailer ${r.id}: currency invalida`);
  ok(r.market, `retailer ${r.id}: falta market`);
  ok(r.affiliate && typeof r.affiliate.tag === "string" && typeof r.affiliate.template === "string", `retailer ${r.id}: falta affiliate {tag, template}`);
}
for (const s of sources) {
  ok(rIds.has(s.id), "source sin retailer: " + s.id);
  ok(s.platform === "shopify", "source platform no soportada: " + s.id);
  ok(/^https:\/\//.test(s.baseUrl || ""), "source baseUrl invalida: " + s.id);
}

ok(Array.isArray(products) && products.length > 0, "products.json vacio");
const slugs = new Set();
let multi = 0, offersTotal = 0;
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
for (const p of products) {
  ok(typeof p.slug === "string" && p.slug && !slugs.has(p.slug), "slug invalido/duplicado: " + p.slug);
  slugs.add(p.slug);
  ok(typeof p.name === "string" && p.name.length > 0, `producto ${p.slug}: sin nombre`);
  ok(CATEGORIES[p.category], `producto ${p.slug}: categoria desconocida ${p.category}`);
  ok(Array.isArray(p.offers) && p.offers.length >= 2, `producto ${p.slug}: menos de 2 ofertas`);
  const seen = new Set();
  for (const o of p.offers) {
    ok(rIds.has(o.retailer), `producto ${p.slug}: retailer desconocido ${o.retailer}`);
    ok(!seen.has(o.retailer), `producto ${p.slug}: oferta repetida de ${o.retailer}`);
    seen.add(o.retailer);
    ok(/^https:\/\//.test(o.url || ""), `producto ${p.slug}: url de oferta invalida`);
    ok(Number.isFinite(o.price) && o.price > 0, `producto ${p.slug}: precio invalido en ${o.retailer}`);
    const r = retailers.find(x => x.id === o.retailer);
    ok(dateRe.test(o.checkedAt || ""), `producto ${p.slug}: checkedAt invalida`);
    ok(!!r && o.currency === r.currency, `producto ${p.slug}: moneda de oferta no coincide con la tienda ${o.retailer}`);
    const rate = fx.rates && fx.rates[o.currency];
    ok(Number.isFinite(rate) && rate > 0, `fx.json sin tasa para ${o.currency}`);
    if (Number.isFinite(rate) && rate > 0) ok(Math.abs((o.usd ?? 0) - Math.round((o.price / rate) * 100) / 100) <= 0.011, `producto ${p.slug}: usd mal calculado en ${o.retailer}`);
    try { buildAffiliateUrl(r, o.url); } catch (e) { fail(`producto ${p.slug}: enlace de afiliado roto en ${o.retailer}: ${e.message}`); }
    offersTotal++;
  }
  if (p.offers.length >= 2) multi++;
  ok(p.currency === p.offers[0].currency, `producto ${p.slug}: currency no es la de la oferta mas barata`);
  const sorted = p.offers.every((o, i) => i === 0 || (p.offers[i - 1].usd ?? p.offers[i - 1].price) <= (o.usd ?? o.price));
  ok(sorted, `producto ${p.slug}: ofertas no ordenadas por precio convertido`);
}

const summary = { productos: products.length, ofertas: offersTotal, conComparativa: multi, tiendas: [...new Set(products.flatMap(p => p.offers.map(o => o.retailer)))].length };
if (errors) { console.error(`check FALLO: ${errors} errores`, summary); process.exit(1); }
console.log("check OK:", JSON.stringify(summary));
