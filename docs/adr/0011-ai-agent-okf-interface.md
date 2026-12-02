# 0011: Interfaz declarativa y API web para agentes de IA (OKF)

Estado: propuesta (2026-12-02)

## Contexto

Tonga cuenta con un formato de proyecto propio validado (`.tonga`, [PROJECT-FORMAT](../PROJECT-FORMAT.md)), plantillas y esquemas editables (`src/canvas/templates.ts`), exportación a eXeLearning (`.elpx`) y una biblioteca local de más de 1.695 ilustraciones educativas con licencia CC BY-SA 4.0 e iconos Lucide.

Cuando una persona docente utiliza un agente o asistente de IA vía web (Gemini, ChatGPT, Claude, NotebookLM o un agente de navegador) para componer una lámina didáctica, una portada para eXeLearning, un mapa conceptual o una ficha con pictogramas, encuentra tres barreras:

- Generar un fichero `.tonga` completo a mano exige sintetizar el `toObject()` literal de Fabric.js 7 para cada objeto (coordenadas de origen `center`, offsets de trazado, grupos de QR, vínculos `connectFrom`/`connectTo` o `attachedTo`), lo cual resulta verboso y frágil para un modelo de lenguaje.
- La aplicación no expone una fachada programática estable ni un catálogo de capacidades consultable desde el navegador sin simular clics sobre el DOM o el lienzo.
- No existe un manifiesto ni un mecanismo estático de descubrimiento para agentes web como el patrón **OKF (Open Knowledge Framework v1.3.0)** aplicado en [LayerStudio 3D](https://nmarafo.github.io/layerstudio3D/).

Cualquier solución debe respetar los invariantes de Tonga ([SECURITY](../SECURITY.md), [ARCHITECTURE](../ARCHITECTURE.md)): cero peticiones externas, cero dependencias nuevas innecesarias, compatibilidad con una CSP estricta, validación estricta de entradas y confirmación humana antes de descartar cambios o exportar.

## Decisión

Adoptar de forma incremental una capa 100 % estática en cliente inspirada en OKF, dividida en tres fases para facilitar su revisión en PR pequeños:

1. **Fase 1 — Motor de recetas declarativas y API programática (`window.tonga`)**:
   - Añadir un compilador puro (`src/canvas/recipe.ts`) que valide y traduzca recetas compactas de formato `tonga-recipe` (o proyectos `.tonga` v1 completos) a un `Project` estándar validado mediante `parseProject()`, **sin cambiar `CURRENT_VERSION = 1`** ni alterar la serialización `.tonga`.
   - Incorporar en `Editor` (`src/canvas/editor.ts`) las operaciones reversibles en el historial `replace()` y `appendLayers()`.
   - Exponer una fachada congelada (`Object.freeze`) en `window.tonga` (`src/okf/api.ts`) —junto con el alias de compatibilidad OKF `window.applyOkfProjectConfig`— encolada a través de `App.serial()` para evitar condiciones de carrera y registrar cada acción en `History` (`Ctrl+Z`). Esta fase no introduce cambios visuales en la interfaz ni nuevas dependencias.
2. **Fase 2 — Descubrimiento estático y enlaces compartibles `#okf=` (futuro PR)**:
   - Publicar `public/okf.json`, manual operativo y *Prompt Maestro* en `public/okf/`, y el esquema JSON en `public/schema/`, referenciados con rutas relativas (`./`) desde `<head>` en `index.html`.
   - Soportar carga inicial desde fragmento hash `#okf=...` (opcionalmente comprimido con `CompressionStream('deflate-raw')` y acotado en tamaño), evitando consultas HTTP (`?okf=`) para que el contenido no salga del navegador ni aparezca en registros o cabeceras `Referer`, y pidiendo siempre confirmación con `confirmDialog` si existe trabajo previo o autoguardado.
3. **Fase 3 — Diálogo nativo «IA / OKF» y detección progresiva WebMCP (futuro PR)**:
   - Añadir una entrada en el menú *Más acciones* que abra un `<dialog id="dlg-okf">` nativo accesible (copia de *Prompt Maestro*, enlace compartible `#okf=`, editor/pegado de recetas JSON y ejemplos de aula), manteniendo la compuerta de previsualización editable en el lienzo antes de exportar.
   - Valorar el registro progresivo opcional de herramientas en `navigator.modelContext` (WebMCP) mediante detección de capacidades sin dependencias.

## Alternativas

- **Generar `.tonga` crudo directamente desde los LLM**: obliga al modelo a construir estructuras internas de Fabric.js 7 y aumenta el consumo de tokens y los errores de maquetación.
- **Integrar un cliente LLM o clave API dentro de Tonga**: descartado; rompería el principio de aplicación estática sin servidor, sin cuentas y sin tráfico de red externo.
- **Automatizar únicamente mediante clics DOM/ratón**: más lento, frágil ante cambios de diseño y dependiente de coordenadas de pantalla.

## Consecuencias

- **Cero dependencias nuevas y cero peticiones externas**: las recetas solo admiten imágenes de la biblioteca local (`repositorios/...`), `data:image/...` o `asset:<sha256>`, y cualquier SVG embebido pasa por `sanitizeSvg()`.
- **Compatibilidad total**: el formato `.tonga` v1 no cambia; la CSP estricta se mantiene sin scripts ni handlers en línea.
- **Pruebas y cobertura**: la Fase 1 queda fijada con tests unitarios en Vitest (`test/recipe.test.ts`, `test/okf-api.test.ts`, cubriendo `src/canvas/recipe.ts` y `src/okf/api.ts` por encima de los umbrales del proyecto) y pruebas E2E en Playwright (`e2e/app/okf-api.spec.ts`), incluidos casos hostiles.
