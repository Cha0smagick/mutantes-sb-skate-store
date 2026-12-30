# Mutantes SB store

Comparador de precios de **skateboarding y deporte** (español / English). Muestra dónde está más barato cada producto y enlaza a la tienda oficial. **Solo tiendas con programa de afiliados o de creadores.**

Web: **https://cha0smagick.github.io/mutantes-sb-skate-store/** · inglés en `/en/`

## Cómo funciona

```
data/sources.json ──► scripts/refresh.mjs ──► data/products.json ──► scripts/build.mjs ──► dist/ ──► GitHub Pages
 (tiendas Shopify          baja catálogos con        (productos con       (HTML es + en)        (pages.yml)
  con afiliados)           ?currency=forzada          >=2 ofertas)
                           + tipo de cambio (fx.json)
                           + empareja por marca,
                           modelo, medida y color
```

- **Tiendas:** solo con programa de afiliados/creadores (`program.found` en `data/retailers.json`). Hoy: CCS, Route One, SkateTillDeath, etnies, Emerica, Reebok, Decathlon, Primitive, Phyzics, Pizza Skateboards.
- **Datos:** catálogo público `products.json` de Shopify con `&currency=<moneda>` forzado (`data/sources.json`).
- **Emparejamiento** (`scripts/lib.mjs`): misma categoría + marca + medidas/números + colores + similitud de tokens ≥ 0.80. Categoría por tipo, etiquetas o título (skate: tablas, completas, ejes, ruedas, rodamientos, lijas; deporte/ropa: zapatillas, camisetas, sudaderas, chaquetas, pantalones, cortos, gorras, medias).
- **Monedas:** `data/fx.json` (1 USD = rates[moneda], de open.er-api.com). Cada oferta lleva `price` (su moneda), `currency`, `usd`. Las ofertas se ordenan por `usd`; el sitio muestra el precio original y, si la moneda no es USD, `≈ USD`.
- **Enlaces:** `rel="sponsored nofollow noopener"`. `buildAffiliateUrl()` devuelve la URL directa si `affiliate.tag` está vacío; con etiqueta, aplica la plantilla (`{url}`, `{tag}`).
- **CI:** `pages.yml` valida (`check.mjs`), construye y despliega en Pages. `refresh.yml` corre a diario: refresca datos y hace commit solo si cambian los productos. Si una fuente falla, `refresh.mjs` NO toca `products.json` y sale con error.
- **Idiomas:** `/` (español) y `/en/` (English).

## Estructura

```
data/retailers.json   tiendas con afiliados: moneda, mercado, programa {network, commission, cookieDays, confirmed, sourceUrl}
data/sources.json     fuentes Shopify habilitadas + moneda forzada + motivo legal
data/fx.json          tipos de cambio (base USD, fecha, fuente)
data/products.json    productos con ofertas (generado por refresh)
data/sync-report.json resultado del último refresco
scripts/lib.mjs       emparejamiento, enlace de afiliado, formato de precio, ahorro
scripts/refresh.mjs   catálogos + fx -> products.json (aborta sin tocar datos si falla una fuente)
scripts/check.mjs     autochequeo con assert (datos, fx, utilidades)
scripts/build.mjs     genera dist/ (es + en, sitemap, robots, JSON-LD)
public/               styles.css, app.js, assets (logo, favicon)
.github/workflows/    pages.yml y refresh.yml
```

## Local

```bash
node scripts/check.mjs
node scripts/build.mjs
node scripts/refresh.mjs                                  # baja catálogos reales + fx
CATALOG_DIR=/ruta/catalogos node scripts/refresh.mjs      # con catálogos ya guardados (<id>.json)
python -m http.server -d dist 8080
```

## Activar enlaces de afiliado

1. Solicita plaza en el programa de cada tienda (ver `program` en `data/retailers.json`).
2. Pega en `affiliate.template` la plantilla de la red con `{url}` y `{tag}`, y tu ID en `affiliate.tag`.
3. `node scripts/check.mjs && node scripts/build.mjs`, commit y push.

## Añadir una tienda

1. `data/retailers.json`: `id, name, url, country, currency, market, kind, affiliate, program`.
2. `data/sources.json`: `id, platform: "shopify", baseUrl, currency, enabled: true, legalBasis` (solo si su `products.json` es público y `robots.txt` lo permite).
3. `node scripts/refresh.mjs && node scripts/check.mjs && node scripts/build.mjs`.

## Límites

- Las tiendas de marca (etnies, Emerica, Primitive, Reebok, Decathlon, Phyzics, Pizza) tienen catálogo pero aún no dan pares: sus títulos son cortos o sus productos no están en otra tienda de la lista. Los pares actuales son CCS × Route One × SkateTillDeath.
- El emparejamiento exige igualdad de color y de medidas; es conservador a propósito (mejor no comparar que comparar mal).
- Precios sin envío, impuestos ni aduanas; la conversión a USD es solo para ordenar.
- Si una tienda bloquea la IP del runner (HTTP 429/403), `refresh.yml` falla y conserva los datos anteriores.
- Las imágenes se cargan del CDN de cada tienda.
