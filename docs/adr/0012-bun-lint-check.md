# 0012: `bun lint` y `bun check` en lugar de ESLint y `tsc`

Estado: aceptada (2026-12-24). Sustituye la parte de TypeScript 6 del [ADR 0003](0003-vite-typescript.md).

## Contexto

Tonga seguía en TypeScript 6 porque `typescript-eslint` no admite la 7: con ella instalada, el linter aborta. Su soporte es experimental y necesita tener la 6 al lado. El código de Tonga compila con la 7 sin cambios.

ESLint, `@eslint/js`, `globals`, `typescript-eslint` y `typescript` solo servían para dos comandos: `npm run lint` y `npm run typecheck`. Vite, Vitest y Stryker no necesitan TypeScript instalado.

## Decisión

**Bun 1.5.0** (MIT), como dependencia de desarrollo de npm con la versión exacta:

- `npm run lint` ejecuta `bun lint`. Las reglas están en `bunfig.toml`: las recomendadas de ESLint y `typescript-eslint`, que Bun activa por defecto, y las tres de Tonga (nada de miembros `_privados`, imports de `fabric` limitados y sin `console.log` en `src/`).
- `npm run typecheck` ejecuta `bun check`, que lee `tsconfig.json`.

Bun no hace nada más: se mantienen npm, Node 24, Vite, Vitest y Playwright.

## Alternativas

Se probaron el 2026-12-24 con las mismas reglas sobre el código de Tonga y 18 infracciones sembradas en un fichero TypeScript.

| | ESLint 10 | Bun 1.5.0 | Oxlint 1.99 | Biome 2.6 |
|---|---|---|---|---|
| Infracciones detectadas | 18 | 18 | 18 | 16 |
| Avisos nuevos en el código | 0 | 0 | 4 | 69 |
| Regla de miembros `_privados` | incluida | incluida | plugin en alfa | plugin propio |
| TypeScript instalado | 6 | ninguno | 7 | 7 |

- **Esperar a `typescript-eslint`**: sin fecha, y mantiene las cinco dependencias.
- **Oxlint**: la mejor alternativa si Bun da problemas. Lee casi la misma configuración, pero la regla de miembros privados depende de sus plugins de JavaScript, que están en alfa.
- **Biome**: con sus reglas recomendadas obliga a revisar 69 avisos, y la regla de miembros privados hay que escribirla y mantenerla.
- **Pasar todo a Bun** (gestor de paquetes y tests): habría que rehacer los umbrales de cobertura y Stryker sin una ventaja clara.

## Consecuencias

- Cinco dependencias directas menos y una más. Dependabot ya no necesita la excepción de TypeScript.
- `node_modules` ocupa más, porque el binario de Bun pesa unos 130 MB.
- `bun lint` sale con 0 aunque haya avisos; por eso el script lleva `--max-warnings=0`.
- `--no-script` evita que Bun ejecute los scripts `lint` y `check` de `package.json` en lugar de sus comandos.
- `bun` está en `allowScripts` porque su script de instalación coloca el binario.
- `bun lint` es reciente (la 1.5.0 salió el 2026-12-18) y puede dar falsos positivos. La versión se sube por pull request, con el CI en verde.
