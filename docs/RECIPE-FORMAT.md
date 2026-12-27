# Formato de receta declarativa `tonga-recipe`

Un objeto o fichero `tonga-recipe` es JSON en UTF-8 pensado para que asistentes de IA y automatizaciones describan un dibujo con pocas propiedades semánticas, sin sintetizar objetos internos de Fabric.js. `buildRecipe` (`src/canvas/recipe.ts`) lo valida de forma estricta y lo compila en un proyecto `.tonga` v1 estándar ([PROJECT-FORMAT](PROJECT-FORMAT.md)).

El formato se versiona con `version`. La API `window.tonga` con la que hoy se aplica una receta es experimental y puede cambiar sin aviso ([ADR 0011](adr/0011-ai-agent-webmcp-interface.md)).

```json
{
  "format": "tonga-recipe",
  "version": 1,
  "title": "Aves de Canarias",
  "canvas": {
    "preset": "16:9",
    "background": { "kind": "color", "color": "#fbf3e9" }
  },
  "items": [
    {
      "id": "titulo",
      "kind": "text",
      "text": "La abubilla",
      "x": 960,
      "y": 110,
      "width": 1200,
      "fontFamily": "Atkinson Hyperlegible",
      "fontSize": 64,
      "bold": true,
      "fill": "#12615a"
    },
    {
      "id": "ave",
      "kind": "image",
      "src": "repositorios/aves/Abubilla.png",
      "x": 520,
      "y": 540,
      "width": 420,
      "name": "Abubilla"
    },
    {
      "id": "ficha",
      "kind": "shape",
      "shape": "roundRect",
      "x": 1320,
      "y": 540,
      "width": 640,
      "height": 320,
      "fill": "#ffffff",
      "stroke": "#12615a",
      "text": "Ave nidificante de zonas abiertas."
    },
    {
      "kind": "connector",
      "from": "ave",
      "to": "ficha",
      "arrow": true
    }
  ]
}
```

## Estructura raíz

| Campo | Tipo | Notas |
|---|---|---|
| `format` | `"tonga-recipe"` | Obligatorio (también se admite un proyecto `.tonga` v1 con `format: "tonga"`). |
| `version` | entero `1` | Obligatorio. Versiones mayores se rechazan con `RecipeError`. |
| `title` | texto | Opcional (máximo 200 caracteres). |
| `canvas` | objeto | Opcional. Propiedades admitidas: `preset`, `width`, `height`, `background`. |
| `template` | texto | Opcional (`cover-panel`, `cover-band`, `comic`, `storyboard`). Prohibido en modo `append`. |
| `items` | lista | Opcional (máximo `200` elementos). |

No se admiten propiedades desconocidas en ningún nivel: cualquier clave no documentada lanza `RecipeError`.

### Lienzo (`canvas`)

- `preset`: `"a4-landscape"` (1123 × 794, por defecto en `replace`), `"a4-portrait"` (794 × 1123), `"16:9"` (1920 × 1080) o `"square"` (1080 × 1080). En modo `append`, si se omite `preset`/`width`/`height`, se usa el tamaño actual del lienzo.
- `width`, `height`: enteros entre `1` y `8192`. Si se indican, prevalecen sobre `preset`.
- `background`: `{ "kind": "transparent" }`, `{ "kind": "color", "color": "#rrggbb" }` o `{ "kind": "image", "src": "…" }` (validado con `validateBackground`).

## Elementos (`items[]`)

Propiedades comunes admitidas en los elementos individuales (`text`, `shape`, `image`, `qr`, `svg`):

- `id`: texto `[\w-]{1,64}` único en la receta (opcional; si se omite se genera uno).
- `name`: nombre visible en *Capas* (máximo 200 caracteres).
- `x`, `y`: centro del elemento en píxeles del lienzo (por defecto, el centro del lienzo).
- `visible` (`true`), `locked` (`false`), `opacity` (`0..1`, por defecto `1`), `angle` (grados, `-3600..3600`).
- `shadow`: `null` o `{ "color"?: "#rrggbb", "blur"?: 0..100, "offsetX"?: -200..200, "offsetY"?: -200..200 }`.

| `kind` | Propiedades propias | Notas |
|---|---|---|
| `text` | `text` (obligatorio), `width`, `fontSize` (`6..500`), `fontFamily`, `fill` (`#rrggbb`), `bold`, `italic`, `underline`, `textAlign` (`left` \| `center` \| `right`) | Se construye con `makeText` (`src/canvas/styles.ts`). |
| `shape` | `shape` (obligatorio; cualquier `ShapeKind` de `src/canvas/shapes.ts`), `width`, `height`, `fill` (`#rrggbb` \| `"transparent"` \| `null` \| `{ from, to, direction }`), `stroke` (`#rrggbb` \| `null`), `strokeWidth` (`0..200`), `lineStyle` (`solid` \| `dashed` \| `dotted`), `text`, `textColor`, `fontFamily`, `fontSize` | Se construye con `makeShape`. Si la forma es cerrada y lleva `text` no vacío, crea un texto vinculado mediante `attachedTo`. |
| `image` | `src` (obligatorio), `width`, `height` | Solo se admiten orígenes locales (`asset:<sha256>`, `repositorios/…` o `data:image/(png\|jpeg\|webp\|svg+xml);base64,…`). Al aplicarse vía `window.tonga.applyRecipe`, cualquier `data:` se interna en IndexedDB como `asset:<sha256>`. |
| `qr` | `text` (obligatorio, máx. 1000 caracteres), `size` (`32..2048`), `color`, `background` (`#rrggbb` \| `"transparent"`), `modules` (`square` \| `rounded` \| `dots`), `corners` (`square` \| `rounded` \| `circular`), `ecc` (`L` \| `M` \| `Q` \| `H`; corrección de errores, `M` por defecto), `image` (origen local de la imagen central; sube la corrección a nivel H y se limita al 10 % del área) | Reutiliza `makeQr`. Las formas valen `square` si no constan. Una imagen central fuerza `H` sin perder el `ecc` elegido. |
| `diagram` | `diagram` (obligatorio: `concept-map`, `venn`, `timeline`, `axes`, `cycle`, `org-chart`), `width`, `height`, `visible`, `locked`, `opacity` | Genera los nodos, textos y conectores editables del diagrama dentro de la caja indicada (por defecto 70 % del lienzo). |
| `connector` | `from` y `to` (ids distintos de elementos ya declarados en `items`), `arrow` (`true` por defecto), `stroke`, `strokeWidth` (`1..200`), `lineStyle`, además de `id`, `name`, `visible`, `locked`, `opacity` | Se inserta detrás de sus dos extremos. No admite `angle` ni `shadow`. |
| `svg` | `svg` (obligatorio), `width`, `height` | Se sanea obligatoriamente con `sanitizeSvg` (`src/import/svg.ts`); se descartan `<image>` sin origen local válido. |

## Modos de aplicación (`replace` frente a `append`)

- **`replace` (por defecto)**: compila una escena completa, solicita confirmación mediante `confirmDiscard()` si el dibujo actual tiene cambios sin guardar, y reemplaza el lienzo de forma atómica como un paso reversible con `Ctrl+Z` (incluido el título).
- **`append`**: compila usando como tamaño base el lienzo actual (`editor.size`), prohíbe `template`, remapea recursivamente cualquier `id` que colisione con capas o grupos existentes, añade las capas en un paso reversible y devuelve los `layerIds` asignados.
