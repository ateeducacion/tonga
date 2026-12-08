# 0011: Interfaz declarativa y herramientas WebMCP para agentes de IA

Estado: propuesta (2026-12-06)

## Contexto

Tonga cuenta con un formato de proyecto propio validado (`.tonga`, [PROJECT-FORMAT](../PROJECT-FORMAT.md)), plantillas y esquemas editables (`src/canvas/templates.ts`), exportación a eXeLearning (`.elpx`) y una biblioteca local de más de 1.695 ilustraciones educativas con licencia CC BY-SA 4.0 e iconos Lucide.

Cuando una persona docente utiliza un agente o asistente de IA vía web para componer una lámina didáctica, una portada para eXeLearning, un mapa conceptual o una ficha con pictogramas, encuentra dos barreras:

- Generar un fichero `.tonga` completo a mano exige sintetizar el `toObject()` literal de Fabric.js 7 para cada objeto (origen `center`, offsets de trazado, grupos de QR, vínculos `connectFrom`/`connectTo` o `attachedTo`), lo cual resulta verboso y frágil para un modelo de lenguaje.
- La aplicación no expone un punto de entrada programático ni herramientas declarativas estándar como **WebMCP** ([borrador del Web Machine Learning Community Group del W3C](https://webmachinelearning.github.io/webmcp/) y [origin trial de Chrome](https://developer.chrome.com/docs/ai/webmcp/imperative-api) mediante `document.modelContext.registerTool()`).

Cualquier solución debe respetar los invariantes de Tonga ([SECURITY](../SECURITY.md), [ARCHITECTURE](../ARCHITECTURE.md)): cero peticiones externas, cero dependencias nuevas innecesarias, compatibilidad con una CSP estricta, validación estricta de entradas y confirmación humana antes de descartar cambios o exportar.

## Decisión

Adoptar de forma incremental una capa 100 % estática en cliente, dividida en tres fases para facilitar su revisión en PR pequeños:

1. **Fase 1 — Compilador de recetas `tonga-recipe` y fachada reducida `window.tonga`**:
   - Añadir un compilador puro (`src/canvas/recipe.ts`, especificado en [RECIPE-FORMAT](../RECIPE-FORMAT.md)) que valide con rigor recetas compactas `tonga-recipe` (rechazando claves desconocidas y orígenes no locales) y las traduzca a un `Project` `.tonga` v1 estándar validado con `parseProject()`, **sin cambiar `CURRENT_VERSION = 1`**.
   - Extraer fábricas compartidas de formas, textos y estilos (`src/canvas/styles.ts`) para que `Editor` y el compilador de recetas usen exactamente la misma construcción de objetos sin duplicación.
   - Hacer atómicas `Editor.load()`, `Editor.setBackground()` y `Editor.appendLayers()` (preparando recursos e imágenes antes de modificar el lienzo, remapeando identificadores de forma recursiva en grupos y leyendo el título desde el propio editor para que `Ctrl+Z` lo restaure).
   - Exponer una fachada congelada (`Object.freeze`) mínima en `window.tonga` (`src/agent/api.ts`) instalada al finalizar `App.start()`, con 5 operaciones (`getCapabilities`, `searchLibrary`, `getProject`, `applyRecipe` y `exportBlob`) y metadatos alineados con WebMCP (`name`, `description`, `annotations` con `readOnlyHint` y `consequentialHint`). `applyRecipe` pide confirmación con `confirmDiscard()` si hay cambios sin guardar e interna cualquier `data:image/…` en IndexedDB como `asset:<sha256>`.
2. **Fase 2 — Enlaces compartibles `#receta=` y esquema JSON (futuro PR)**:
   - Publicar el JSON Schema de `tonga-recipe` y soportar carga opcional desde el fragmento `#receta=…` (el fragmento nunca se envía al servidor ni aparece en registros o cabeceras `Referer`), con límite de tamaño y confirmación obligatoria antes de cargar, puesto que cualquier persona puede compartir un enlace.
3. **Fase 3 — Registro nativo en WebMCP y diálogo accesible (futuro PR)**:
   - Registrar de forma progresiva las herramientas en `document.modelContext.registerTool()` cuando el navegador soporte WebMCP (con `inputSchema` y `consequentialHint`), sin afectar a navegadores que no lo implementen.
   - Añadir en *Más acciones* un `<dialog>` nativo accesible para pegar recetas JSON y generar enlaces `#receta=…` (verificado con pruebas E2E de accesibilidad en Chromium, Firefox y WebKit), manteniendo siempre la previsualización editable en el lienzo antes de exportar.

## Alternativas

- **Generar `.tonga` crudo directamente desde los LLM**: obliga al modelo a construir estructuras internas de Fabric.js 7 y aumenta el consumo de tokens y los errores de maquetación.
- **Exponer desde el primer día decenas de métodos sobre el editor (`addText`, `setLocked`, `renameLayer`…)**: duplica la interfaz de usuario como contrato público permanente antes de comprobar si algún caso real los necesita.
- **Integrar un cliente LLM o clave API dentro de Tonga**: descartado; rompería el principio de aplicación estática sin servidor, sin cuentas y sin tráfico de red externo.

## Consecuencias

- **Cero dependencias nuevas y cero peticiones externas**: las recetas solo admiten imágenes locales (`repositorios/…`, `data:image/…` internadas a `asset:<sha256>`, o `asset:<sha256>`), y cualquier SVG embebido pasa por `sanitizeSvg()`.
- **Compatibilidad total**: el formato `.tonga` v1 no cambia; la CSP estricta se mantiene sin scripts ni handlers en línea.
- **Pruebas y cobertura**: la Fase 1 queda fijada con tests unitarios en Vitest (`test/recipe.test.ts`, `test/agent-api.test.ts`) y pruebas E2E en Playwright (`e2e/app/agent-api.spec.ts`), incluidos fallos atómicos, confirmación ante cambios sin guardar, `append` y entradas hostiles.
