# Licencias

Este documento separa **software**, **contenidos gráficos**, **iconos**, **fuentes**, **sonidos** y **documentación**, recoge la evidencia que hay en el repositorio y deja las dudas por escrito. No es asesoramiento jurídico.

## Resumen

| Elemento | Licencia aplicada | Evidencia | Estado |
|---|---|---|---|
| Código de Tonga (`src/`, `scripts/`, `index.html`, configuración) | **AGPL-3.0-or-later** | Decisión del mantenedor (ATE), 2026-10-02 (ver más abajo); `LICENSE` | Decidido |
| Imágenes de `repositorios/` (incluida `FondosMar/`, salvo `iconos*/`) | CC BY-SA 4.0, © Gobierno de Canarias | Cambio de licencia documentado en esta página. Atribución en los créditos originales (`upstream`, `creditos.html`) | Aplicada por colección |
| Iconos de la interfaz (`src/ui/icons.ts`) | ISC (Lucide); algunos MIT (Feather) | Licencia de `lucide-static` 1.50.0 | Atribuido en `THIRD_PARTY_NOTICES.md` |
| Biblioteca «Iconos y símbolos» (`repositorios/iconos*/`) | ISC, © Lucide Icons and Contributors | Licencia de `lucide-static` 1.50.0; cada SVG conserva su aviso `@license` | Atribuido por colección en `rights.json` (la biblioteca lo muestra), en `REUSE.toml` y en `THIRD_PARTY_NOTICES.md` |
| Sellos de licencia (`repositorios/licencias/`) | Marcas registradas de Creative Commons (no tienen licencia libre) | `COPYING.md` de `creativecommons/cc-assets`; política de marcas de CC | Copiados sin cambios, como colección «Licencias Creative Commons» de la biblioteca, solo para marcar una obra con la licencia que nombra cada sello. Atribuidos en su `rights.json` (la biblioteca lo muestra), en `THIRD_PARTY_NOTICES.md` y en `REUSE.toml` |
| Logo e iconos PWA (`public/favicon.svg`, `public/icons/`) | Igual que el código | Dibujados para Tonga 2.0 | — |
| Fabric.js 7.4.0 (en el bundle) | MIT | `node_modules/fabric/LICENSE` | Atribuido en `THIRD_PARTY_NOTICES.md` |
| Ficheros de eXeLearning (`vendor/exelearning/`) | `content.dtd`: AGPL-3.0-or-later; estilo `base`: CC BY-SA 4.0 | `LICENSE` y `config.xml` del estilo en el repositorio de eXeLearning | Copiados sin cambios para la exportación `.elpx`; atribuidos en `THIRD_PARTY_NOTICES.md` |
| Fuentes para el aula (`src/fonts/`) | SIL Open Font License 1.1 | Licencia y copyright de cada fuente en su origen oficial (Andika, OpenDyslexic) o en Fontsource 5.3.0. Andika y OpenDyslexic tienen nombres reservados, así que se distribuyen sin modificar; las demás, como subconjunto `latin`. Se sirven desde la propia app, nunca desde un servicio externo | Atribuido en `THIRD_PARTY_NOTICES.md` (con el texto de la OFL, que viaja en `dist/`) y en `REUSE.toml` |
| Sonidos | — | Tonga 2.0 no distribuye sonidos (el `button-22.mp3` de Tonga 1 queda solo en `upstream`) | — |
| Documentación (`*.md`, `docs/`, `analysis/`) | Igual que el código | No hay una licencia de documentación declarada | **Duda** |
| Skills para agentes (`.agents/`, `.claude/`) | MIT o Apache-2.0 según el origen | `.agents/upstream-skills.txt`, `.agents/licenses/` | Verbatim desde su origen |

`REUSE.toml` asigna licencia y copyright a cada fichero. `reuse lint` pasa y lo comprueba el CI.

## El software: AGPL-3.0-or-later

**Decisión (2026-10-02, mantenedor del proyecto en el Área de Tecnología Educativa):** el software de Tonga se publica bajo la **GNU Affero General Public License, versión 3 o posterior** (`AGPL-3.0-or-later`). Si en algún momento la AGPL no fuera posible, la alternativa indicada es la GPL, versión 3 o posterior (`GPL-3.0-or-later`).

- `LICENSE` contiene el texto de la AGPL v3. `LICENSES/AGPL-3.0-or-later.txt`, `REUSE.toml` y `package.json` usan el identificador SPDX `AGPL-3.0-or-later`.
- Antecedentes: la rama histórica `upstream` (código del proveedor) no tenía licencia; `main` añadió la AGPL v3 en 2025 con el identificador obsoleto `AGPL-3.0`.
- **Alcance:** Tonga 2.x es una reescritura que no contiene código de la versión original; su código lo ha escrito el ATE para el Gobierno de Canarias. La decisión cubre, por tanto, todo el código de `main`. El código original de la rama `upstream` (desarrollado por Altia por encargo) sigue sin licencia declarada en el repositorio, y no se reutiliza.

## Los contenidos: CC BY-SA 4.0

La biblioteca de imágenes del Gobierno de Canarias, incluida la colección `FondosMar/`, se distribuye bajo [Creative Commons Reconocimiento-CompartirIgual 4.0 Internacional](../LICENSES/CC-BY-SA-4.0.txt). La licencia permite compartir y adaptar las imágenes, también con fines comerciales, con atribución. Si se comparten adaptaciones, se aplica la cláusula CompartirIgual.

Los créditos originales (`creditos.html` en la rama `upstream`) atribuían los contenidos al Gobierno de Canarias bajo CC BY-NC-SA 4.0. El cambio a CC BY-SA 4.0 se aplica a las imágenes que Tonga distribuye como propias del Gobierno de Canarias y a su uso en las capturas y los ejemplos del repositorio. Las colecciones de Lucide conservan su atribución y licencia ISC.

El repositorio conserva la atribución por colección. Sigue pendiente revisar con el equipo que creó las colecciones si alguna imagen individual tiene otra procedencia.

## Terceros

- Lo que se **distribuye** (Fabric.js y los iconos de Lucide) está en [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md), que se copia también a `dist/`.
- Las dependencias npm se inventarían con `npm run licenses`. El script falla si una dependencia de runtime tiene una licencia fuera de la lista permitida: MIT, MIT-0, ISC, Apache-2.0, BSD, 0BSD, CC0, BlueOak y Unlicense. Las herramientas de desarrollo solo se listan; axe-core es MPL-2.0 y no se distribuye.
- `npm run sbom` genera un SBOM SPDX de las dependencias de runtime. El workflow de release lo adjunta a cada versión.

### Componentes que ya no se usan

Tonga 1 incluía copias de TOAST UI Image Editor 3.6.0 modificado (MIT, NHN), Fabric 2.7 y 3.0 (MIT), jQuery 1.7.2 y jQuery UI 1.8.21 (MIT/GPL), axios (MIT), FileSaver (MIT), X2JS (Apache-2.0), jsPDF 2.1.1 (MIT), tui-code-snippet y tui-color-picker (MIT), image-picker (MIT) y customiseControls (MIT), además de fuentes web y un sonido sin licencia documentada. Nada de eso está en `main`; sigue en la rama `upstream`.

## Reglas

- No se copia código sin comprobar su licencia. Un repositorio público no es permiso de reutilización.
- Todo fragmento de terceros registra proyecto, autor, URL, fichero, versión o commit, licencia y cambios.
- Los ficheros nuevos quedan cubiertos por `REUSE.toml`. Si un fichero tiene una procedencia distinta, se anota de forma explícita (o con un fichero `.license` junto a él).
