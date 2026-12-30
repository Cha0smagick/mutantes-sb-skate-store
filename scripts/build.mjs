#!/usr/bin/env node
// scripts/build.mjs — genera el sitio estatico (es + en) en dist/ a partir de data/*.json. Sin dependencias.
import fs from "node:fs";
import path from "node:path";
import { buildAffiliateUrl, CATEGORIES, money, saving } from "./lib.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");
const publicDir = path.join(root, "public");
const dist = path.join(root, "dist");
const BASE = "https://cha0smagick.github.io/mutantes-sb-skate-store";
const ISSUES = "https://github.com/Cha0smagick/mutantes-sb-skate-store/issues";

const retailers = JSON.parse(fs.readFileSync(path.join(dataDir, "retailers.json"), "utf8"));
const products = JSON.parse(fs.readFileSync(path.join(dataDir, "products.json"), "utf8"));
const fx = JSON.parse(fs.readFileSync(path.join(dataDir, "fx.json"), "utf8"));
const fxDate = fmtDate(fx.date, "es");
const hasMixed = products.some(p => p.offers.some(o => o.currency !== p.offers[0].currency));
const retailerById = new Map(retailers.map(r => [r.id, r]));

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function fmtDate(iso, lang) {
  const d = new Date(iso + "T00:00:00Z");
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}

const T = {
  es: {
    htmlLang: "es", switchLabel: "English", switchCode: "en",
    home: "Inicio", how: "Cómo funciona", affiliates: "Afiliados", privacy: "Privacidad",
    kicker: "Comparador de precios de deporte y skate",
    heroTitle: "Tu equipo, al precio más bajo. Verificado.",
    heroLead: (n, m, d) => `Comparamos ${n} productos en ${m} tiendas y te decimos en cuál están más baratos. Precios verificados el ${d}.`,
    searchPlaceholder: "Busca marca, modelo o producto…",
    searchLabel: "Buscar productos",
    all: "Todo",
    summary: "Mostrando {n} productos",
    from: "desde",
    shopsN: n => (n === 1 ? "1 tienda" : `${n} tiendas`),
    save: (amount, pct) => `Ahorra ${amount} (${pct}%)`,
    verifiedOn: d => `Precios verificados el ${d}`,
    updated: "Actualizado",
    cheapest: "Más barato",
    viewAt: shop => `Ver en ${shop}`,
    priceTable: "Comparativa de precios",
    shopCol: "Tienda",
    priceCol: "Precio",
    disclosureShort: "Divulgación: enlaces de afiliado. Si compras a través de ellos, ganamos una comisión sin coste extra para ti.",
    fullDisclosure: "Más información",
    priceNote: "Precio del artículo en la tienda, sin envío ni impuestos. Puede haber cambiado desde la verificación.",
    fxNote: d => `Las ofertas en otra moneda se convierten a USD con la tasa del ${d} (open.er-api.com). Sin envío ni impuestos.`,
    matchNote: "Emparejado por modelo: una de las tiendas es la tienda de la marca y el color o la variante puede variar entre tiendas.",
    footerAbout: "Mutantes SB store no vende ni despacha: compara precios de skate y deporte y enlaza a tiendas oficiales.",
    noProducts: "Todavía no hay productos comparados.",
    backHome: "Volver al comparador",
    otherOffers: "También lo venden estas tiendas",
    seeCategory: "Ver todos",
    issue: "¿Ves un error? Avísanos",
  },
  en: {
    htmlLang: "en", switchLabel: "Español", switchCode: "es",
    home: "Home", how: "How it works", affiliates: "Affiliates", privacy: "Privacy",
    kicker: "Sports & skate price comparison",
    heroTitle: "Your gear, at the lowest price. Verified.",
    heroLead: (n, m, d) => `We compare ${n} products across ${m} shops and tell you where they cost less. Prices checked on ${d}.`,
    searchPlaceholder: "Search brand, model or product…",
    searchLabel: "Search products",
    all: "All",
    summary: "Showing {n} products",
    from: "from",
    shopsN: n => (n === 1 ? "1 shop" : `${n} shops`),
    save: (amount, pct) => `Save ${amount} (${pct}%)`,
    verifiedOn: d => `Prices checked on ${d}`,
    updated: "Updated",
    cheapest: "Cheapest",
    viewAt: shop => `View at ${shop}`,
    priceTable: "Price comparison",
    shopCol: "Shop",
    priceCol: "Price",
    disclosureShort: "Disclosure: affiliate links. If you buy through them, we earn a commission at no extra cost to you.",
    fullDisclosure: "Read more",
    priceNote: "Item price at the shop, excluding shipping and taxes. It may have changed since it was checked.",
    fxNote: d => `Offers in another currency are converted to USD at the ${d} rate (open.er-api.com). Excluding shipping and taxes.`,
    matchNote: "Matched by model: one of the shops is the brand's own store, so colour or variant may differ between shops.",
    footerAbout: "Mutantes SB store does not sell or ship anything: it compares skate and sports prices and links to official shops.",
    noProducts: "No products compared yet.",
    backHome: "Back to the comparison",
    otherOffers: "Also sold by these shops",
    seeCategory: "See all",
    issue: "Spotted a mistake? Tell us",
  },
};

// Rutas relativas a la raiz del sitio (las URLs de Pages cuelgan de /mutantes-sb-skate-store/)
const route = {
  home: l => (l === "es" ? "index.html" : "en/index.html"),
  product: (l, slug) => (l === "es" ? `p/${slug}.html` : `en/p/${slug}.html`),
  category: (l, cat) => (l === "es" ? `c/${cat}.html` : `en/c/${cat}.html`),
  how: l => (l === "es" ? "como-funciona.html" : "en/how-it-works.html"),
  affiliates: l => (l === "es" ? "afiliados.html" : "en/affiliate-disclosure.html"),
  privacy: l => (l === "es" ? "privacidad.html" : "en/privacy.html"),
};
const relOf = p => "../".repeat(p.split("/").length - 1);
const publicPath = p => (p === "index.html" ? "" : p === "en/index.html" ? "en/" : p);
const publicUrl = p => `${BASE}/${publicPath(p)}`;

function shell({ lang, path: p, title, desc, image, jsonLd, body, ogType = "website" }) {
  const L = T[lang];
  const rel = relOf(p);
  const other = lang === "es" ? "en" : "es";
  const altPath = p.startsWith("en/") ? p.slice(3) : "en/" + p;
  const canonical = publicUrl(p);
  const og = image ? (image.startsWith("http") ? image : `${BASE}/${rel}${image}`) : `${BASE}/${rel}assets/logo.png`;
  return `<!doctype html>
<html lang="${L.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="fo-verify" content="0b10bdc3-eefe-4081-83fa-83e0e5f47828">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="${lang}" href="${esc(canonical)}">
<link rel="alternate" hreflang="${other}" href="${esc(publicUrl(altPath))}">
<link rel="alternate" hreflang="x-default" href="${esc(publicUrl(p.startsWith("en/") ? p.slice(3) : p))}">
<link rel="icon" href="${rel}assets/favicon.png" type="image/png">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Mutantes SB store">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(og)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${rel}styles.css">
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
<header class="top">
  <div class="top-in">
    <a class="logo" href="${rel}${route.home(lang)}"><img src="${rel}assets/logo.png" alt="Mutantes SB store" width="118" height="45"></a>
    <nav>
      <a href="${rel}${route.how(lang)}">${esc(L.how)}</a>
      <a href="${rel}${route.affiliates(lang)}">${esc(L.affiliates)}</a>
      <a class="lang" href="${rel}${altPath}" hreflang="${other}" lang="${other}">${esc(L.switchLabel)}</a>
    </nav>
  </div>
</header>
${body}
<footer class="foot">
  <div class="foot-in">
    <p class="foot-logo">MUTANTES SB STORE</p>
    <p>${esc(L.footerAbout)}</p>
    <p class="foot-links">
      <a href="${rel}${route.how(lang)}">${esc(L.how)}</a> ·
      <a href="${rel}${route.affiliates(lang)}">${esc(L.affiliates)}</a> ·
      <a href="${rel}${route.privacy(lang)}">${esc(L.privacy)}</a> ·
      <a href="${ISSUES}" rel="noopener">${esc(L.issue)}</a>
    </p>
  </div>
</footer>
<script src="${rel}app.js" defer></script>
<script type="text/javascript">var vglnk = {key: '8b661b82531195985354c42fd335ecf9'}; (function(d, t) {var s = d.createElement(t); s.type = 'text/javascript'; s.async = true; s.src = '//cdn.viglink.com/api/vglnk.js'; var r = d.getElementsByTagName(t)[0]; r.parentNode.insertBefore(s, r); }(document, 'script'));</script>
</body>
</html>
`;
}

// --- piezas compartidas ------------------------------------------------------
const catLabel = (cat, lang) => (CATEGORIES[cat] ? CATEGORIES[cat][lang] : cat);
const shopName = id => retailerById.get(id)?.name || id;

function cardHtml(lang, p) {
  const L = T[lang];
  const rel = relOf(route.product(lang, p.slug)) || "";
  const s = saving(p.offers);
  const o0 = p.offers[0];
  const q = `${p.name} ${p.brand} ${catLabel(p.category, lang)} ${p.offers.map(o => shopName(o.retailer)).join(" ")}`.toLowerCase();
  const img = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" decoding="async">`
    : `<span class="ph" aria-hidden="true">${esc((p.brand || p.name || "?").slice(0, 1).toUpperCase())}</span>`;
  return `<a class="card" href="${route.product(lang, p.slug)}" data-cat="${p.category}" data-q="${esc(q)}">
  <div class="card-img">${img}</div>
  <div class="card-body">
    <span class="brand">${esc(p.brand)}</span>
    <h3>${esc(p.name)}</h3>
    <div class="price-row"><span class="from">${esc(L.from)}</span> <strong>${esc(money(o0.price, o0.currency, lang))}</strong>${o0.currency !== "USD" ? ` <span class="conv">≈ ${esc(money(o0.usd, "USD", lang))}</span>` : ""}</div>
    <div class="meta">${esc(shopName(o0.retailer))} · ${esc(L.shopsN(p.offers.length))}</div>
    ${s ? `<span class="badge">${esc(L.save(money(s.amount, s.currency, lang), s.pct))}</span>` : ""}
  </div>
</a>`;
}

function gridHtml(lang, list) {
  return `<div class="grid" id="grid">\n${list.map(p => cardHtml(lang, p)).join("\n")}\n</div>`;
}

// --- paginas -----------------------------------------------------------------
function homePage(lang) {
  const L = T[lang];
  const p = route.home(lang);
  const rel = relOf(p);
  const shops = new Set(products.flatMap(x => x.offers.map(o => o.retailer)));
  const date = products.flatMap(x => x.offers.map(o => o.checkedAt)).sort().pop() || "";
  const sortKey = x => { const s = saving(x.offers); return s ? s.pct : 0; };
  const list = [...products].sort((a, b) => sortKey(b) - sortKey(a) || a.name.localeCompare(b.name));
  const cats = Object.keys(CATEGORIES).map(c => ({ c, n: products.filter(x => x.category === c).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
  const chips = [`<button class="chip on" type="button" data-cat="">${esc(L.all)}</button>`,
    ...cats.map(x => `<button class="chip" type="button" data-cat="${x.c}">${esc(catLabel(x.c, lang))} <sup>${x.n}</sup></button>`)].join("\n");
  const body = `<main class="wrap">
  <section class="hero">
    <p class="kicker">${esc(L.kicker)}</p>
    <h1>${esc(L.heroTitle)}</h1>
    <p class="lead">${esc(L.heroLead(products.length, shops.size, fmtDate(date, lang)))}</p>
    <div class="searchbox">
      <label class="sr" for="q">${esc(L.searchLabel)}</label>
      <input id="q" type="search" placeholder="${esc(L.searchPlaceholder)}" autocomplete="off">
    </div>
    <div class="chips" role="group" aria-label="${esc(L.searchLabel)}">
      ${chips}
    </div>
  </section>
  <p class="count" id="count" data-template="${esc(L.summary)}">${esc(L.summary.replace("{n}", String(list.length)))}</p>
  ${hasMixed ? `<p class="note">${esc(L.fxNote(fmtDate(fx.date, lang)))}</p>` : ""}
  ${gridHtml(lang, list)}
  ${products.length === 0 ? `<p class="empty">${esc(L.noProducts)}</p>` : ""}
</main>`;
  const jsonLd = { "@context": "https://schema.org", "@type": "WebSite", name: "Mutantes SB store", url: `${BASE}/${p}`, inLanguage: L.htmlLang };
  return shell({ lang, path: p, title: `Mutantes SB store — ${L.kicker}`, desc: L.heroLead(products.length, shops.size, fmtDate(date, lang)), jsonLd, body });
}

function categoryPage(lang, cat) {
  const L = T[lang];
  const p = route.category(lang, cat);
  const rel = relOf(p);
  const list = products.filter(x => x.category === cat).sort((a, b) => (saving(b.offers)?.pct || 0) - (saving(a.offers)?.pct || 0) || a.name.localeCompare(b.name));
  const label = catLabel(cat, lang);
  const body = `<main class="wrap">
  <nav class="crumbs"><a href="${rel}${route.home(lang)}">${esc(L.home)}</a> / <span>${esc(label)}</span></nav>
  <h1 class="page-title">${esc(label)}</h1>
  <p class="count">${esc(L.summary.replace("{n}", String(list.length)))}</p>
  ${gridHtml(lang, list)}
</main>`;
  return shell({ lang, path: p, title: `${label} — Mutantes SB store`, desc: `${label}: ${L.summary.replace("{n}", String(list.length))}. ${L.kicker}.`, body });
}

function productPage(lang, p) {
  const L = T[lang];
  const routeP = route.product(lang, p.slug);
  const rel = relOf(routeP);
  const s = saving(p.offers);
  const cat = catLabel(p.category, lang);
  const date = p.offers.map(o => o.checkedAt).sort().pop();
  const rows = p.offers.map((o, i) => {
    const r = retailerById.get(o.retailer);
    const href = buildAffiliateUrl(r, o.url);
    return `<tr class="${i === 0 ? "best" : ""}">
      <td class="shop"><strong>${esc(r.name)}</strong>${i === 0 ? ` <span class="badge badge-sm">${esc(L.cheapest)}</span>` : ""}<span class="ship">${esc(r.country)}</span></td>
      <td class="num"><strong>${esc(money(o.price, o.currency, lang))}</strong>${o.compareAt ? ` <s>${esc(money(o.compareAt, o.currency, lang))}</s>` : ""}${o.currency !== "USD" ? `<span class="ship">≈ ${esc(money(o.usd, "USD", lang))}</span>` : ""}</td>
      <td class="go"><a class="btn${i === 0 ? " btn-best" : ""}" href="${esc(href)}" target="_blank" rel="sponsored nofollow noopener">${esc(L.viewAt(r.name))} →</a></td>
    </tr>`;
  }).join("\n");
  const img = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" decoding="async">`
    : `<span class="ph ph-big" aria-hidden="true">${esc((p.brand || "?").slice(0, 1).toUpperCase())}</span>`;
  const body = `<main class="wrap">
  <nav class="crumbs"><a href="${rel}${route.home(lang)}">${esc(L.home)}</a> / <a href="${rel}${route.category(lang, p.category)}">${esc(cat)}</a> / <span>${esc(p.brand)}</span></nav>
  <article class="product">
    <div class="product-img">${img}</div>
    <div class="product-info">
      <p class="kicker">${esc(p.brand)} · ${esc(cat)}</p>
      <h1>${esc(p.name)}</h1>
      <p class="lead-price"><span class="from">${esc(L.from)}</span> <strong>${esc(money(p.offers[0].price, p.offers[0].currency, lang))}</strong> <span class="at">${esc(shopName(p.offers[0].retailer))}</span></p>
      ${s ? `<p><span class="badge">${esc(L.save(money(s.amount, s.currency, lang), s.pct))}</span></p>` : ""}
      <h2 class="h2">${esc(L.priceTable)}</h2>
      <div class="table-wrap">
      <table class="offers">
        <thead><tr><th>${esc(L.shopCol)}</th><th>${esc(L.priceCol)}</th><th><span class="sr">${esc(L.viewAt(""))}</span></th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
      </div>
      <p class="note">${esc(L.priceNote)} <strong>${esc(fmtDate(date, lang))}</strong>.</p>
      ${p.match === "model" ? `<p class="note">${esc(L.matchNote)}</p>` : ""}
      ${p.offers.some(o => o.currency !== p.offers[0].currency) ? `<p class="note">${esc(L.fxNote(fmtDate(fx.date, lang)))}</p>` : ""}
      <p class="disclosure">${esc(L.disclosureShort)} <a href="${rel}${route.affiliates(lang)}">${esc(L.fullDisclosure)}</a></p>
    </div>
  </article>
</main>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, brand: { "@type": "Brand", name: p.brand || undefined },
    image: p.image ? [p.image] : undefined, category: cat,
    offers: p.offers.map(o => ({
      "@type": "Offer", url: o.url, price: String(o.price), priceCurrency: o.currency,
      availability: "https://schema.org/InStock", seller: { "@type": "Organization", name: shopName(o.retailer) },
    })),
  };
  const desc = `${p.name}: ${L.from} ${money(p.offers[0].price, p.offers[0].currency, lang)} ${L.viewAt(shopName(p.offers[0].retailer))}. ${p.offers.length} ${lang === "es" ? "tiendas comparadas" : "shops compared"}.`;
  return shell({ lang, path: routeP, title: `${p.name} — ${L.from} ${money(p.offers[0].price, p.offers[0].currency, lang)} | Mutantes SB store`, desc, image: p.image || "", jsonLd, body, ogType: "product" });
}

function legalPage(lang, kind) {
  const L = T[lang];
  const p = route[kind](lang);
  const rel = relOf(p);
  const C = legalCopy[lang][kind];
  const body = `<main class="wrap legal">
  <nav class="crumbs"><a href="${rel}${route.home(lang)}">${esc(L.home)}</a> / <span>${esc(C.title)}</span></nav>
  <h1 class="page-title">${esc(C.title)}</h1>
  ${C.html}
</main>`;
  return shell({ lang, path: p, title: `${C.title} — Mutantes SB store`, desc: C.desc, body });
}

const legalCopy = {
  es: {
    how: {
      title: "Cómo funciona",
      desc: "Cómo Mutantes SB store compara precios de skate y cómo gana dinero.",
      html: `
<p><strong>Mutantes SB store es un comparador de precios de skateboarding y deporte.</strong> No vendemos, no tenemos stock y no despachamos pedidos: reunimos el precio de un mismo artículo en varias tiendas, te decimos dónde está más barato y te llevamos a la tienda oficial para que compres allí.</p>
<h2>Qué es "lo más barato"</h2>
<ul>
<li>Comparamos el <strong>mismo artículo</strong>: misma marca, modelo, medida y color, dentro del mismo mercado y la misma moneda. No comparamos un producto con otro parecido.</li>
<li>El precio es el del artículo en la tienda, <strong>sin envío, sin impuestos ni aduanas</strong>. El precio final lo marca la tienda al pagar.</li>
<li>Si un producto aparece en tiendas con monedas distintas, las ofertas se convierten a USD con el tipo de cambio del día (open.er-api.com) solo para ordenar y comparar; el precio válido es siempre el de la tienda en su moneda.</li>
<li>Solo mostramos tiendas con programa de afiliado o de creadores, y ofertas con stock disponible en el momento de la verificación.</li>
<li>Solo mostramos ofertas con stock disponible en el momento de la verificación. Si una tienda se queda sin stock o cambia el precio, el dato puede quedar desactualizado hasta la siguiente comprobación: cada precio lleva su fecha.</li>
<li>Las tablas se ordenan por precio, de menor a mayor. La comisión nunca cambia el orden.</li>
</ul>
<h2>Cómo ganamos dinero</h2>
<p>Cuando compras en una tienda a través de nuestro enlace, esa tienda puede pagarnos una <strong>comisión de afiliado</strong>. El precio para ti es el mismo que entrando directamente. Algunas tiendas no tienen programa de afiliado: sus enlaces son normales y no nos pagan nada.</p>
<h2>Cómo emparejamos productos</h2>
<p>Emparejamos automáticamente por marca, modelo, medidas y color, y revisamos que coincidan. Si detectas un emparejamiento incorrecto, escríbenos en <a href="${ISSUES}" rel="noopener">las incidencias del repositorio</a>.</p>
<h2>Límites</h2>
<p>Solo comparamos las tiendas incluidas en la portada. No somos asesoría de compra ni garantizamos la disponibilidad de la tienda.</p>`,
    },
    affiliates: {
      title: "Divulgación de afiliados",
      desc: "Cómo se financia Mutantes SB store: comisiones de afiliado sin coste para el comprador.",
      html: `
<p>En esta web los enlaces salientes hacia tiendas llevan el atributo <code>rel="sponsored nofollow noopener"</code>. Algunos de esos enlaces incluyen un identificador de afiliado: si compras después de hacer clic, la tienda puede pagarnos una comisión.</p>
<ul>
<li><strong>No te cuesta más.</strong> Pagas el mismo precio que comprando directamente en la tienda.</li>
<li><strong>No vendemos nada.</strong> Somos un comparador independiente; el vendedor es la tienda.</li>
<li><strong>El orden es por precio.</strong> Promocionamos primero lo barato, tenga o no programa de afiliado.</li>
<li><strong>Identificador activo solo cuando lo hay.</strong> Si una tienda no tiene programa de afiliado, su enlace va directo a la tienda sin seguimiento.</li>
<li><strong>Conversión automática con Sovrn Commerce.</strong> La web carga el script de Sovrn Commerce (VigLink), que convierte los enlaces de salida a tiendas asociadas en enlaces de afiliado.</li>
</ul>
<p>La tienda puede guardar una cookie de seguimiento cuando haces clic para atribuir la venta. Consulta la política de privacidad y cookies de cada tienda.</p>
<p>¿Dudas? Abre una incidencia en <a href="${ISSUES}" rel="noopener">GitHub</a>.</p>`,
    },
    privacy: {
      title: "Privacidad",
      desc: "Qué datos usa Mutantes SB store: ninguno propio, sin cookies ni analítica.",
      html: `
<p><strong>Mutantes SB store no recoge datos personales:</strong> no tiene formularios, ni cuentas, ni analítica, ni cookies propias.</p>
<h2>Script de Sovrn Commerce</h2>
<p>La web carga el script de Sovrn Commerce (VigLink) para convertir los enlaces de salida a tiendas asociadas en enlaces de afiliado. Ese script puede guardar cookies en tu navegador para atribuir la compra. Si lo bloqueas, la comparación de precios funciona igual.</p>
<h2>Cuando haces clic en una tienda</h2>
<p>La tienda de destino y, si la hay, su red de afiliados pueden usar cookies para atribuir la venta y medir la visita. Esas cookies se rigen por las políticas de cada tienda.</p>
<h2>Imágenes y alojamiento</h2>
<p>Las fotos de producto se cargan desde el servidor de cada tienda. El sitio se aloja en GitHub Pages; GitHub puede registrar direcciones IP en sus registros de servicio, según su propia política.</p>
<h2>Si nos escribes</h2>
<p>Si abres una incidencia en <a href="${ISSUES}" rel="noopener">GitHub</a>, tu usuario y tu mensaje serán públicos conforme a las condiciones de GitHub.</p>`,
    },
  },
  en: {
    how: {
      title: "How it works",
      desc: "How Mutantes SB store compares skateboard prices and makes money.",
      html: `
<p><strong>Mutantes SB store is a skateboarding and sports price comparison site.</strong> We do not sell, hold stock or ship orders: we collect the price of the same item across several shops, tell you where it is cheaper and send you to the official shop to buy it there.</p>
<h2>What "cheapest" means</h2>
<ul>
<li>We compare the <strong>same item</strong>: same brand, model, size and colour, within the same market and currency. We never compare one product to a similar one.</li>
<li>The price is the item price at the shop, <strong>excluding shipping, taxes and customs</strong>. The shop sets the final price at checkout.</li>
<li>When a product is sold in different currencies, offers are converted to USD at the day's rate (open.er-api.com) only to sort and compare; the valid price is always the shop's own price in its currency.</li>
<li>We only list shops with an affiliate or creator programme, and offers in stock at check time.</li>
<li>Only offers in stock at check time are shown. If a shop sells out or changes its price, the figure can be stale until the next check: every price shows its date.</li>
<li>Tables sort by price, lowest first. Commission never changes the order.</li>
</ul>
<h2>How we make money</h2>
<p>When you buy at a shop through our link, that shop may pay us an <strong>affiliate commission</strong>. You pay the same price as going there directly. Some shops have no affiliate programme: those links are plain and pay us nothing.</p>
<h2>How we match products</h2>
<p>We match automatically by brand, model, size and colour and double-check the result. If you spot a wrong match, tell us in <a href="${ISSUES}" rel="noopener">the repository issues</a>.</p>
<h2>Limits</h2>
<p>We only compare the shops listed on the home page. We are not shopping advice and we do not guarantee shop availability.</p>`,
    },
    affiliates: {
      title: "Affiliate disclosure",
      desc: "How Mutantes SB store is funded: affiliate commissions at no extra cost to the buyer.",
      html: `
<p>Outbound links to shops carry <code>rel="sponsored nofollow noopener"</code>. Some of those links include an affiliate identifier: if you buy after clicking, the shop may pay us a commission.</p>
<ul>
<li><strong>No extra cost to you.</strong> You pay the same price as buying directly at the shop.</li>
<li><strong>We sell nothing.</strong> We are an independent comparison site; the shop is the seller.</li>
<li><strong>Price comes first.</strong> We show the cheapest offer first, whether or not it pays a commission.</li>
<li><strong>Tracking only when it exists.</strong> If a shop has no affiliate programme, its link goes straight to the shop with no tracking.</li>
<li><strong>Automatic conversion with Sovrn Commerce.</strong> The site loads the Sovrn Commerce (VigLink) script, which turns outbound links to partner shops into affiliate links.</li>
</ul>
<p>The shop may set a tracking cookie when you click to attribute the sale. Check each shop's privacy and cookie policy.</p>
<p>Questions? Open an issue on <a href="${ISSUES}" rel="noopener">GitHub</a>.</p>`,
    },
    privacy: {
      title: "Privacy",
      desc: "What data Mutantes SB store uses: none of its own, no cookies, no analytics.",
      html: `
<p><strong>Mutantes SB store collects no personal data:</strong> no forms, no accounts, no analytics and no first-party cookies.</p>
<h2>Sovrn Commerce script</h2>
<p>The site loads the Sovrn Commerce (VigLink) script, which turns outbound links to partner shops into affiliate links. That script may set cookies in your browser to attribute the purchase. If you block it, the price comparison still works.</p>
<h2>When you click through to a shop</h2>
<p>The destination shop and, where applicable, its affiliate network may use cookies to attribute the sale and measure the visit. Those cookies follow each shop's policy.</p>
<h2>Images and hosting</h2>
<p>Product photos load from each shop's server. This site is hosted on GitHub Pages; GitHub may log IP addresses in its service logs under its own policy.</p>
<h2>If you write to us</h2>
<p>If you open an issue on <a href="${ISSUES}" rel="noopener">GitHub</a>, your username and message will be public under GitHub's terms.</p>`,
    },
  },
};

// --- escribir dist ------------------------------------------------------------
function write(relPath, content) {
  const f = path.join(dist, relPath);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const l of ["es", "en"]) {
  write(route.home(l), homePage(l));
  for (const cat of Object.keys(CATEGORIES)) {
    if (products.some(p => p.category === cat)) write(route.category(l, cat), categoryPage(l, cat));
  }
  for (const p of products) write(route.product(l, p.slug), productPage(l, p));
  for (const kind of ["how", "affiliates", "privacy"]) write(route[kind](l), legalPage(l, kind));
}

// estaticos
for (const entry of fs.readdirSync(publicDir, { recursive: true })) {
  const src = path.join(publicDir, entry);
  if (fs.statSync(src).isFile()) {
    const dest = path.join(dist, entry);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

// sitemap + robots
const urls = [];
for (const l of ["es", "en"]) {
  const add = (p, other) => {
    const esP = l === "es" ? p : other;
    urls.push(`  <url><loc>${publicUrl(p)}</loc><xhtml:link rel="alternate" hreflang="${l}" href="${publicUrl(p)}"/><xhtml:link rel="alternate" hreflang="${l === "es" ? "en" : "es"}" href="${publicUrl(other)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${publicUrl(esP)}"/></url>`);
  };
  add(route.home(l), route.home(l === "es" ? "en" : "es"));
  for (const cat of Object.keys(CATEGORIES)) if (products.some(p => p.category === cat)) add(route.category(l, cat), route.category(l === "es" ? "en" : "es", cat));
  for (const p of products) add(route.product(l, p.slug), route.product(l === "es" ? "en" : "es", p.slug));
  for (const kind of ["how", "affiliates", "privacy"]) add(route[kind](l), route[kind](l === "es" ? "en" : "es"));
}
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
write(".nojekyll", "");

console.log(`build ok: ${products.length} productos, ${urls.length} urls, dist/`);
