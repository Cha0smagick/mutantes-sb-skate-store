// scripts/lib.mjs — utilidades compartidas: normalizacion, emparejamiento entre tiendas, enlaces de afiliado, monedas.

export const today = () => new Date().toISOString().slice(0, 10);
export const round2 = n => Math.round(n * 100) / 100;

export const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const STOP = new Set(`skateboard skateboards skate skateboarding the and with of for a an in on x de la el los las con para por
shoe shoes footwear zapatos zapato zapatillas deck decks tabla tablas complete completes completa completas pre built prebuilt
wheels wheel ruedas rueda trucks truck eje ejes bearings rodamientos bearing t shirt tshirt shirt camiseta tee hoodie buso hoody
sweatshirt cap gorra hat beanie gorro socks medias pant pantalon pants trousers jacket chaqueta belt cinturon backpack maleta bag
short shorts legging leggings jogger joggers`.split(/\s+/));

const COLORS = new Set(`black white red blue green grey gray natural yellow orange pink purple brown tan beige cream navy maroon burgundy khaki olive gold silver clear multi camo wood neon teal mint lilac charcoal slate stone wheat gum`.split(/\s+/));

// El orden importa: "completes" antes que "decks" ("Tabla Completa" es completa); tshirts antes que "shorts"
// ("Short Sleeve T-Shirt"); "shoes" (zapatos/zapatillas) antes que el resto.
const CAT_ORDER = ["shoes", "completes", "decks", "wheels", "trucks", "bearings", "grip", "tshirts", "hoodies", "jackets", "pants", "shorts", "headwear", "socks"];

export const CATEGORIES = {
  shoes: { es: "Zapatillas", en: "Shoes", re: /shoe|zapato|zapatilla|footwear|sneaker/i },
  completes: { es: "Completas", en: "Completes", re: /complet/i },
  decks: { es: "Tablas", en: "Decks", re: /deck|tabla(?!.*coleccion)/i },
  wheels: { es: "Ruedas", en: "Wheels", re: /wheel|rueda/i },
  trucks: { es: "Ejes", en: "Trucks", re: /truck|\beje/i },
  bearings: { es: "Rodamientos", en: "Bearings", re: /bear|rodam/i },
  grip: { es: "Lijas", en: "Grip", re: /grip|lija/i },
  tshirts: { es: "Camisetas", en: "T-Shirts", re: /shirt|camiseta|\btee\b/i },
  hoodies: { es: "Sudaderas", en: "Hoodies", re: /hoodie|buso|hood\b|sweatshirt|fleece/i },
  jackets: { es: "Chaquetas", en: "Jackets", re: /jacket|chaqueta|puffer|outerwear/i },
  pants: { es: "Pantalones", en: "Pants", re: /pant|trouser|legging|jogger/i },
  shorts: { es: "Pantalones cortos", en: "Shorts", re: /shorts?\b/i },
  headwear: { es: "Gorras y gorros", en: "Hats & Beanies", re: /cap|gorra|beanie|gorro|\bhat\b/i },
  socks: { es: "Medias", en: "Socks", re: /sock|media/i },
};

export function categoryOf(...parts) {
  const t = parts.flat(Infinity).filter(x => typeof x === "string").join(" ");
  if (!t) return null;
  for (const c of CAT_ORDER) if (CATEGORIES[c].re.test(t)) return c;
  return null;
}

function recCategory(rec) {
  if (rec.category) return rec.category;
  const tags = Array.isArray(rec.tags) ? rec.tags.join(" ") : "";
  return categoryOf(rec.type, tags) || categoryOf(rec.title);
}

export function tokensOf(title) {
  const words = norm(title).split(" ").filter(Boolean);
  const toks = [], nums = [];
  const colors = new Set();
  for (const w of words) {
    if (/^\d+(?:\.\d+)?(?:mm|a|du|in|cm|oz)?$/.test(w) || /^\d+x\d+$/.test(w)) { nums.push(w); continue; }
    if (COLORS.has(w)) { colors.add(w); continue; }
    if (STOP.has(w) || w.length < 2) continue;
    toks.push(w);
  }
  return { toks: [...new Set(toks)], nums: [...new Set(nums)].sort(), colors: [...colors].sort().join(",") };
}

const numKey = s => s.replace(/mm$/, "").replace(/(\d)\.0$/, "$1");
const numsKey = nums => nums.map(numKey).sort().join(",");

function prepared(rec) {
  const { toks, nums, colors } = tokensOf(rec.title);
  return { cat: recCategory(rec), vendorKey: norm(rec.vendor).split(" ")[0] || "", toks, nums, colors };
}

function score(a, b, relax = false) {
  if (!a.cat || a.cat !== b.cat) return 0;
  if (a.vendorKey !== b.vendorKey && !a.vendorKey.includes(b.vendorKey) && !b.vendorKey.includes(a.vendorKey)) return 0;
  if (numsKey(a.nums) !== numsKey(b.nums)) return 0;
  // En modo relajado (tienda de marca) el color solo se exige si ambos titulos lo traen.
  const colorsOk = a.colors === b.colors || (relax && (a.colors === "" || b.colors === ""));
  if (!colorsOk) return 0;
  // En modo relajado el nombre de la marca no cuenta como token y basta 1 token comun.
  const drop = t => relax && (t === a.vendorKey || t === b.vendorKey);
  const sa = new Set(relax ? a.toks.filter(t => !drop(t)) : a.toks);
  const sb = new Set(relax ? b.toks.filter(t => !drop(t)) : b.toks);
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  if (inter < (relax ? 1 : 2)) return 0;
  return inter / (sa.size + sb.size - inter);
}

// Devuelve pares { score, a, b } de articulos que parecen el mismo producto en dos catalogos.
// relax: para tiendas de marca (etnies, Emerica...) donde el titulo es solo el modelo y el color no va en el titulo.
export function matchCatalogs(A, B, threshold = 0.8, { relax = false } = {}) {
  const bIndex = new Map();
  for (const rec of B) {
    const p = prepared(rec);
    if (!p.cat) continue;
    const k = p.cat + "|" + p.vendorKey;
    if (!bIndex.has(k)) bIndex.set(k, []);
    bIndex.get(k).push({ rec, p });
  }
  const out = [];
  for (const recA of A) {
    const pa = prepared(recA);
    if (!pa.cat) continue;
    for (const { rec, p } of bIndex.get(pa.cat + "|" + pa.vendorKey) || []) {
      const s = score(pa, p, relax);
      if (s >= threshold) out.push({ score: s, a: recA, b: rec });
    }
  }
  return out;
}

function slugFor(name, category) {
  const words = norm(name).split(" ").filter(w => w.length > 1 && !STOP.has(w));
  const s = words.join("-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 72).replace(/-+$/, "");
  return s || category;
}

function uniqueSlug(slug, used) {
  let s = slug, i = 2;
  while (used.has(s)) s = `${slug}-${i++}`;
  used.add(s);
  return s;
}

// Convierte un producto de /products.json de Shopify (completo o recortado) al registro de catalogo.
export function normalizeShopifyProduct(p, baseUrl) {
  const base = String(baseUrl).replace(/\/+$/, "");
  const handle = p && p.handle ? String(p.handle) : "";
  if (!handle) return null;
  const variants = Array.isArray(p.variants) ? p.variants : [];
  const avail = variants
    .filter(v => v && v.available !== false)
    .map(v => ({ price: Number(v.price), compareAt: v.compare_at_price != null ? Number(v.compare_at_price) : null }))
    .filter(v => Number.isFinite(v.price) && v.price > 0)
    .sort((x, y) => x.price - y.price);
  if (!avail.length) return null;
  let image = p.img || null;
  if (!image && Array.isArray(p.images) && p.images[0]) image = typeof p.images[0] === "string" ? p.images[0] : p.images[0].src || null;
  if (!image) for (const v of variants) if (typeof v.featured_image === "string" && v.featured_image) { image = v.featured_image; break; }
  const best = avail[0];
  return {
    id: String(p.id),
    title: String(p.title || "").replace(/\s+/g, " ").trim(),
    handle,
    vendor: String(p.vendor || "").trim(),
    type: String(p.type ?? p.product_type ?? ""),
    tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
    price: best.price,
    compareAt: best.compareAt && best.compareAt > best.price ? best.compareAt : null,
    available: true,
    image,
    url: `${base}/products/${handle}`,
  };
}

// Empareja catalogos (tambien entre monedas distintas) y devuelve los productos con >= 2 ofertas.
// fx = { rates: { USD: 1, EUR: 0.85, ... } } (unidades de cada moneda por 1 USD). Cada oferta lleva `usd`.
export function buildProducts(retailers, catalogs, { threshold = 0.8, checkedAt = today(), fx } = {}) {
  const rates = fx && fx.rates ? fx.rates : null;
  const byId = new Map(retailers.map(r => [r.id, r]));
  const order = new Map(retailers.map((r, i) => [r.id, i]));
  const ids = Object.keys(catalogs).filter(id => catalogs[id] && catalogs[id].length && byId.has(id));
  const recIndex = new Map();
  for (const id of ids) {
    const m = new Map();
    for (const rec of catalogs[id]) m.set(String(rec.id), rec);
    recIndex.set(id, m);
  }

  const parent = new Map();
  const find = x => { let r = x; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; } return r; };
  const add = x => { if (!parent.has(x)) parent.set(x, x); };
  const union = (x, y) => { add(x); add(y); const rx = find(x), ry = find(y); if (rx !== ry) parent.set(rx, ry); };

  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const relax = !!(byId.get(ids[i]).brandStore || byId.get(ids[j]).brandStore);
      for (const p of matchCatalogs(catalogs[ids[i]], catalogs[ids[j]], threshold, { relax })) {
        union(`${ids[i]}::${p.a.id}`, `${ids[j]}::${p.b.id}`);
      }
    }
  }

  const toUsd = (price, currency) => {
    if (!rates || !Number.isFinite(rates[currency]) || rates[currency] <= 0) {
      throw new Error(`sin tipo de cambio para ${currency} (data/fx.json)`);
    }
    return price / rates[currency];
  };

  const clusters = new Map();
  for (const key of parent.keys()) {
    const root = find(key);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(key);
  }

  const products = [];
  const usedSlugs = new Set();
  for (const keys of clusters.values()) {
    if (keys.length < 2) continue;
    const perRetailer = new Map();
    for (const key of keys) {
      const i = key.indexOf("::");
      const rid = key.slice(0, i), pid = key.slice(i + 2);
      const rec = recIndex.get(rid)?.get(pid);
      if (!rec) continue;
      const prev = perRetailer.get(rid);
      if (!prev || rec.price < prev.price) perRetailer.set(rid, rec);
    }
    if (perRetailer.size < 2) continue;
    const entries = [...perRetailer.entries()].sort((x, y) => order.get(x[0]) - order.get(y[0]));
    const primary = entries[0][1];
    const category = recCategory(primary);
    if (!category) continue;
    const offers = entries.map(([rid, rec]) => {
      const r = byId.get(rid);
      return {
        retailer: rid,
        title: rec.title,
        url: rec.url,
        price: round2(rec.price),
        compareAt: rec.compareAt ? round2(rec.compareAt) : null,
        currency: r.currency,
        usd: round2(toUsd(rec.price, r.currency)),
        image: rec.image || null,
        vendor: rec.vendor || "",
        checkedAt,
      };
    }).sort((x, y) => x.usd - y.usd || x.retailer.localeCompare(y.retailer));
    const slug = uniqueSlug(slugFor(primary.title, category), usedSlugs);
    products.push({
      slug,
      name: primary.title,
      brand: primary.vendor || "",
      category,
      image: offers.find(o => o.image)?.image || null,
      currency: offers[0].currency,
      market: byId.get(entries[0][0]).market,
      // match: "model" = incluye una tienda de marca y solo coinciden marca+modelo (el color/variante puede variar)
      match: entries.some(([rid]) => byId.get(rid).brandStore) ? "model" : "exact",
      offers,
    });
  }
  products.sort((a, b) => b.offers.length - a.offers.length || a.name.localeCompare(b.name));
  return products;
}

// Enlace saliente: URL directa mientras no haya etiqueta de afiliado; con etiqueta, plantilla del programa.
export function buildAffiliateUrl(retailer, url) {
  const aff = (retailer && retailer.affiliate) || {};
  if (!aff.tag) return url;
  if (!aff.template || !aff.template.includes("{url}")) {
    throw new Error(`affiliate.tag definido sin plantilla con {url} para ${retailer.id}`);
  }
  return aff.template.replaceAll("{url}", encodeURIComponent(url)).replaceAll("{tag}", encodeURIComponent(aff.tag));
}

export function money(amount, currency, lang = "es") {
  const locale = lang === "en" ? "en-GB" : "es-CO";
  const digits = currency === "COP" ? 0 : 2;
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
}

// Ahorro con ofertas ordenadas por precio (usd si mezcla monedas). Devuelve null si < 1%.
export function saving(offers) {
  if (!offers || offers.length < 2) return null;
  const same = offers.every(o => (o.currency || "") === (offers[0].currency || ""));
  const val = o => (same ? o.price : (o.usd ?? o.price));
  const min = val(offers[0]), max = val(offers[offers.length - 1]);
  if (!(max > min)) return null;
  const pct = Math.round(((max - min) / max) * 100);
  if (pct < 1) return null;
  return { amount: round2(max - min), pct, currency: same ? offers[0].currency : "USD" };
}
