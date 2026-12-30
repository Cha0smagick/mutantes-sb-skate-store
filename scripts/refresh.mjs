#!/usr/bin/env node
// scripts/refresh.mjs — descarga catalogos permitidos (data/sources.json), tipos de cambio y reescribe data/products.json.
// Local: CATALOG_DIR=<carpeta con <id>.json> node scripts/refresh.mjs  (usa catalogos guardados en vez de descargar)
import fs from "node:fs";
import path from "node:path";
import { buildProducts, normalizeShopifyProduct, today } from "./lib.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");
const readJson = f => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));
const retailers = readJson("retailers.json");
const sources = readJson("sources.json");
const cacheDir = process.env.CATALOG_DIR || "";
const UA = "MutantesSBStoreBot/1.0 (+https://cha0smagick.github.io/mutantes-sb-skate-store/)";
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function rawCatalog(src) {
  const base = src.baseUrl.replace(/\/+$/, "");
  if (cacheDir) {
    const f = path.join(cacheDir, src.id + ".json");
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
    throw new Error("sin cache: " + f);
  }
  const out = [];
  // ?currency= fuerza la moneda de presentacion en Shopify (mismo resultado desde cualquier pais).
  const cur = src.currency ? "&currency=" + encodeURIComponent(src.currency) : "";
  for (let page = 1; page <= 60; page++) {
    const res = await fetch(`${base}/products.json?limit=250&page=${page}${cur}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} en ${base}/products.json?page=${page}`);
    const j = await res.json();
    if (!Array.isArray(j.products)) throw new Error("respuesta sin products[]");
    out.push(...j.products);
    if (j.products.length < 250) break;
    await sleep(400);
  }
  return out;
}

// Tipos de cambio: 1 USD = rates[moneda]. Si la API falla se usa data/fx.json (si existe).
async function loadFx(report) {
  const fxFile = path.join(dataDir, "fx.json");
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const j = await res.json();
    if (j.result !== "success" || !j.rates) throw new Error("respuesta fx invalida");
    const fx = { base: "USD", date: today(), source: "open.er-api.com", rates: j.rates };
    fs.writeFileSync(fxFile, JSON.stringify(fx) + "\n");
    report.fx = { ok: true, date: fx.date };
    return fx;
  } catch (e) {
    report.fx = { ok: false, error: String(e.message || e) };
    if (fs.existsSync(fxFile)) return JSON.parse(fs.readFileSync(fxFile, "utf8"));
    return null;
  }
}

const report = { ranAt: new Date().toISOString(), sources: [], products: 0, offers: 0, fx: null };
const fx = await loadFx(report);
const catalogs = {};

for (const src of sources) {
  if (!src.enabled) { report.sources.push({ id: src.id, skipped: "desactivado", count: 0 }); continue; }
  try {
    const raw = await rawCatalog(src);
    const recs = raw.map(p => normalizeShopifyProduct(p, src.baseUrl)).filter(Boolean);
    catalogs[src.id] = recs;
    report.sources.push({ id: src.id, fetched: raw.length, normalized: recs.length });
  } catch (e) {
    report.sources.push({ id: src.id, error: String(e.message || e) });
  }
}

const failed = report.sources.filter(s => s.error);
let products = [];
if (fx) {
  try {
    products = buildProducts(retailers, catalogs, { threshold: 0.8, checkedAt: today(), fx });
  } catch (e) {
    report.error = String(e.message || e);
  }
}
// Un fallo puntual de una fuente no debe vaciar el comparador: si falla alguna o no hay fx, no se toca products.json.
report.products = products.length;
report.offers = products.reduce((n, p) => n + p.offers.length, 0);
report.ok = products.length > 0 && failed.length === 0 && !report.error;
if (failed.length || report.error || !fx) process.exitCode = 1;

if (report.ok) {
  fs.writeFileSync(path.join(dataDir, "products.json"), JSON.stringify(products, null, 1) + "\n");
}
fs.writeFileSync(path.join(dataDir, "sync-report.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
