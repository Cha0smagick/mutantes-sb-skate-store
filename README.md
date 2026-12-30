# Mutantes SB store

Comparador de precios de skateboarding (español / English) que muestra dónde está más barato cada producto y enlaza a la tienda oficial con enlaces de afiliado.

Sitio publicado: **https://cha0smagick.github.io/mutantes-sb-skate-store/** · versión en inglés en `/en/`.

Mutantes SB store **no vende ni despacha**: compara precios y enlaza.

## Cómo funciona

```
data/sources.json ──► scripts/refresh.mjs ──► data/products.json ──► scripts/build.mjs ──► dist/ ──► GitHub Pages
  (tiendas Shopify        (baja catálogos,         (productos con        (HTML es + en)
   permitidas)             empareja por marca,      >=2 ofertas)
                           modelo, medida,
                           color)
```

- **Datos:** catálogos públicos `products.json` de tiendas Shopify (`data/sources.json`), emparejados por marca + modelo + medida + color dentro de la misma moneda (`scripts/lib.mjs`). Solo se publican productos con oferta en 2 o más tiendas.
- **Precio:** el precio más bajo con stock en cada tienda, sin envío ni impuestos; cada oferta lleva su fecha (`checkedAt`).
- **Enlaces salientes:** `rel="sponsored nofollow noopener"`. `buildAffiliateUrl()` deja la URL directa si `affiliate.tag` está vacío, y aplica la plantilla del programa cuando hay etiqueta.
- **Sitio:** estático, sin framework ni dependencias (Node 24, `Intl` para moneda/fecha). Dos idiomas: `/` (español) y `/en/`.
- **CI:** `pages.yml` valida (`check.mjs`), construye y despliega en Pages en cada push a `main`. `refresh.yml` corre cada día: refresca precios y hace commit solo si cambian los productos.

## Estructura

```
data/retailers.json   tiendas, moneda, mercado, programa de afiliado y { tag, template }
data/sources.json     fuentes de catálogo (Shopify) habilitadas y su motivo legal
data/products.json    productos con ofertas (generado por refresh)
data/sync-report.json resultado del último refresco
scripts/lib.mjs       emparejamiento, enlace de afiliado, formato de precio
scripts/refresh.mjs   descarga + empareja + escribe products.json
scripts/check.mjs     autochequeo (assert): datos y utilidades
scripts/build.mjs     genera dist/ (páginas es + en, sitemap, robots, JSON-LD)
public/               styles.css, app.js (buscador/filtro), assets (logo, favicon)
.github/workflows/    pages.yml (deploy) y refresh.yml (cron diario)
```

## Local

```bash
node scripts/check.mjs          # valida datos y utilidades
node scripts/build.mjs          # genera dist/
node scripts/refresh.mjs        # baja catálogos reales y reescribe data/products.json
# con catálogos ya descargados (carpeta con <id>.json):
CATALOG_DIR=/ruta/catalogos node scripts/refresh.mjs
# ver el sitio:
python -m http.server -d dist 8080
```

## Activar los enlaces de afiliado

1. Solicita plaza en el programa de cada tienda (ver `program` en `data/retailers.json`).
2. Cuando te aprueben, copia la plantilla de enlace que te dé la red y ponla en `affiliate.template` con `{url}` (URL del producto) y `{tag}` (tu ID). Ejemplo:
   ```json
   "affiliate": { "tag": "123456", "template": "https://red.ejemplo/r?aff={tag}&to={url}" }
   ```
3. `node scripts/check.mjs && node scripts/build.mjs`, commit y push. `check.mjs` falla si hay `tag` sin plantilla válida.

## Añadir una tienda

1. `data/retailers.json`: `id`, `name`, `url`, `country`, `currency`, `market`, `affiliate`, `program`.
2. `data/sources.json`: `id`, `platform: "shopify"`, `baseUrl`, `enabled: true`, `legalBasis`.
3. `node scripts/refresh.mjs && node scripts/check.mjs && node scripts/build.mjs`.

Solo se emparejan tiendas de la **misma moneda** (el "más barato" entre COP, GBP o USD no se mezcla sin tipo de cambio ni envío).

## Límites conocidos

- El emparejamiento es por reglas (marca, tokens del título, medida y color). Los umbrales están en `scripts/lib.mjs`; `check.mjs` cubre los casos básicos.
- El refresco corre en GitHub Actions: si una tienda bloquea la IP del runner (HTTP 429/403), esa fuente se reporta en `data/sync-report.json` y se conservan los datos anteriores.
- Solo se publican productos con 2+ ofertas disponibles; las tiendas sin pareja de comparación no aparecen todavía.
- Las imágenes se cargan desde el CDN de cada tienda.

## Legal

- Divulgación de afiliados y privacidad en `/afiliados.html` y `/privacidad.html` (y en inglés).
- Mutantes SB store no vende ni despacha; las marcas y tiendas pertenecen a sus dueños.
