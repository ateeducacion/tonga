# Arquitectura

Tonga es una aplicación estática de una sola página, sin framework. TypeScript, HTML semántico y CSS; Fabric.js 7 dibuja el lienzo; Vite construye `dist/`.

```mermaid
flowchart TD
  UI["Interfaz<br/>index.html · src/ui · src/app"] --> ED["Editor<br/>src/canvas/editor.ts"]
  ED --> DOC["Documento .tonga<br/>src/project"]
  ED --> HIS["Historial (snapshots)<br/>src/history"]
  ED --> FAB["Fabric.js 7<br/>(solo APIs públicas)"]
  UI --> LIB["Biblioteca<br/>src/assets · catalog.json"]
  UI --> IMP["Importar<br/>src/import"]
  UI --> EXP["Exportar<br/>src/export"]
  IMP --> STO["IndexedDB<br/>src/persistence"]
  EXP --> OFF["Lienzo fuera de pantalla<br/>src/canvas/document.ts"]
  OFF --> FAB
  UI --> STO
```

## Capas

| Capa | Ficheros | Responsabilidad |
|---|---|---|
| Interfaz | `index.html`, `src/ui/*`, `src/app/app.ts`, `src/styles/*` | Barra superior, herramientas, inspector contextual, capas, diálogos nativos (`<dialog>`), avisos (`aria-live`), atajos, temas. `App` conecta la interfaz con el editor y ejecuta en serie las operaciones que cambian el documento. |
| Imagen | `src/canvas/image.ts` | Ajustes (filtros públicos de Fabric) y recorte no destructivo (`cropX`/`cropY`), que se guardan en el `.tonga` y se exportan. «Quitar fondo» (`clearBackground`): relleno desde los bordes con el color dominante del borde; genera un PNG nuevo que se guarda como `asset:<sha256>` (ADR 0009 para fotos). |
| Editor | `src/canvas/editor.ts` | Reglas de Tonga sobre Fabric: ids y nombres automáticos («Texto 1»), colocación en el centro, bloqueo y visibilidad, copiar y pegar, alinear, distribuir, agrupar, orden, zoom, fondo e historial; el lápiz (color, grosor, recta), el último estilo usado por tipo de objeto, sombra, discontinuo y degradado, y el recorte con el ratón (un marco auxiliar con `excludeFromExport`, que nunca entra en el documento). La interfaz solo habla con esta clase. |
| Ajuste | `src/canvas/snap.ts` | Geometría pura del ajuste al arrastrar: borde con borde y centro con centro contra otros objetos y el lienzo (guías cortas entre los dos), y esquina contra la rejilla (`GRID_SIZE`, en píxeles del lienzo). El editor dibuja las guías, y la rejilla mientras se arrastra, en `after:render`; Alt desactiva el ajuste. El editor dibuja las guías en `after:render`. |
| Estilos y fábricas | `src/canvas/styles.ts` | El aspecto de los objetos (colores por defecto, patrones de trazo, degradados, sombra) y las fábricas `makeShape` y `makeText`, que construyen una forma o un texto con ese aspecto. No dependen del estado del editor: las usa `Editor.addShape`/`addText` y puede usarlas cualquier otro módulo de `src/canvas/` que cree objetos. |
| Vínculos | `src/canvas/links.ts` | Conectores entre dos objetos y texto escrito dentro de una forma. Se guardan como propiedades propias de cada capa (`connectFrom`/`connectTo`/`connectArrow`, `attachedTo`; declaradas en `document.ts`), así que el formato no cambia de versión. `refreshLinks` los recoloca en cada `commit` y en directo al mover, escalar o girar. |
| Plantillas y diagramas | `src/canvas/templates.ts` | Puntos de partida de «Nuevo dibujo» (portadas, cómic, storyboard) y diagramas de «Formas → Esquemas» que se añaden al dibujo actual (Venn, línea temporal…), hechos con las mismas piezas que el usuario (formas, texto dentro, conectores) y en proporción a su caja. |
| Documento | `src/project/schema.ts`, `src/project/file.ts`, `src/canvas/document.ts` | El formato `.tonga` con validación y migraciones. Conversión proyecto ⇄ objetos de Fabric, compartida por el editor y por la exportación, e internado de imágenes `data:` por contenido (`asset:<sha256>`). |
| Recetas | `src/canvas/recipe.ts` | Compilador estricto de recetas declarativas `tonga-recipe` ([RECIPE-FORMAT](RECIPE-FORMAT.md)) a proyectos `.tonga` v1 validados. |
| API para agentes | `src/agent/api.ts` | Fachada congelada `window.tonga` (`getCapabilities`, `searchLibrary`, `getProject`, `applyRecipe`, `exportBlob`) instalada tras `App.start()`. Es experimental y puede cambiar sin aviso ([ADR 0011](adr/0011-ai-agent-webmcp-interface.md)). |
| Historial | `src/history/history.ts` | Snapshots del documento serializado, con una clave para agrupar interacciones continuas (arrastre, slider), y límites de 100 pasos y 20 MB. Ver [ADR 0007](adr/0007-snapshot-history.md). |
| Biblioteca | `scripts/build-catalog.mjs`, `src/assets/catalog.ts`, `src/ui/library.ts` | `catalog.json` se genera en el build desde los `lista.txt` (y los `rights.json` de las colecciones de otros autores), con búsqueda sin acentos y miniaturas perezosas. |
| Importar | `src/import/*` | Tipo detectado por los bytes, límites de tamaño, SVG saneado y SVG de Tonga 1 con su fondo. Diapositivas de eXeLearning (`exe.ts`): un lector ZIP propio con `DecompressionStream` (`unzip.ts`, sin dependencias y con límites), el `content.xml` leído con `DOMParser` y la escena de Fabric del iDevice «Slide» convertida en capas, con las imágenes del paquete al almacén de recursos y la validación del formato `.tonga` al final. |
| Exportar | `src/export/*` | Render fuera de pantalla a escala 1:1: PNG/JPEG con `toBlob`, SVG autocontenido, PDF con un escritor propio ([ADR 0006](adr/0006-own-pdf-writer.md)) y `.elpx` de eXeLearning: una página con un iDevice «slide» cuya escena es el JSON de Fabric (editable en eXeLearning), más `content.dtd`, `screenshot.png` y el estilo `base` de `vendor/exelearning/`, empaquetados con un escritor ZIP propio (`zip.ts`, entradas sin comprimir). |
| Persistencia | `src/persistence/store.ts`, `src/assets/sources.ts` | IndexedDB para las imágenes (`asset:<sha256>`, guardadas como `ArrayBuffer`) y el autoguardado; `localStorage` solo para el tema. |
| Offline | `src/sw.js`, `vite.config.ts` | Service worker con precache del *shell* por versión y caché bajo demanda de la biblioteca ([ADR 0008](adr/0008-pwa.md)). |

## Decisiones clave

- **Sin framework SPA** ([ADR 0001](adr/0001-no-spa-framework.md)). La UI son unas pocas vistas que se repintan con funciones `render*` a partir del estado del editor.
- **Fabric.js 7 directamente**, sin TOAST UI Image Editor ([ADR 0002](adr/0002-fabric-7.md)). Solo APIs públicas: el linter rechaza `obj._algo` y limita los imports de `fabric` a `src/canvas`, `src/export` y `src/import`.
- **Origen `center`** para todas las posiciones (valor por defecto de Fabric 7), declarado de forma explícita. La geometría usa `getCenterPoint`, `setPositionByOrigin` y `getBoundingRect`, nunca cálculos a mano sobre `left`/`top`.
- **Formato propio** `.tonga`: el documento de Tonga contiene el `toObject()` de cada objeto, pero el orden, los nombres, la visibilidad y el bloqueo pertenecen a Tonga ([docs/PROJECT-FORMAT.md](PROJECT-FORMAT.md)).
- **Imágenes por contenido.** Una imagen importada se guarda una vez con su SHA-256, y el documento y el historial solo guardan `asset:<hash>`. Así el historial y el autoguardado siguen siendo pequeños aunque haya fotos grandes.
- **Exportación desacoplada del lienzo visible.** El zoom y la selección nunca llegan a los ficheros exportados.

## Flujo de un cambio

1. La persona actúa (botón, teclado, arrastre o inspector).
2. `Editor` modifica los objetos de Fabric y llama a `commit(clave)`.
3. `commit` serializa el documento y lo añade al historial. Las ediciones seguidas con la misma clave cuentan como un paso.
4. `Editor` notifica a sus suscriptores. `App` repinta capas, inspector y botones, y programa el autoguardado.
5. Deshacer restaura el snapshot anterior con `writeProject` y vuelve a seleccionar por id.

## Rutas y despliegue

`base: './'`: todas las URLs son relativas, así que `dist/` funciona en la raíz o en cualquier subdirectorio. `repositorios/` se copia a `dist/repositorios/` y la app lo lee con rutas relativas (`LIBRARY_ROOT = './'`).

## Errores

- Los errores pensados para la persona son `UserError`: el mensaje se muestra tal cual en un aviso y en la consola queda como *warning*.
- Cualquier otro error se registra como `console.error`, y la persona ve un mensaje genérico.
- `unhandledrejection` y `error` tienen un manejador global.
- Los E2E fallan ante cualquier error de consola.
