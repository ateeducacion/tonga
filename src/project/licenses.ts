// Licences a drawing can be marked with (the person's own work, so CC0 and not the Public Domain
// Mark, which is only for works already in the public domain), each with its official badge (repositorios/licencias/,
// Creative Commons trademarks used under the CC Trademark Policy: see THIRD_PARTY_NOTICES.md).
// `exe` is the value eXeLearning stores in pp_license (LICENSE_REGISTRY in
// exelearning/src/shared/export/constants.ts), so an exported .elpx opens with the same licence.

export type LicenseId =
  | 'cc-by-4.0'
  | 'cc-by-sa-4.0'
  | 'cc-by-nc-4.0'
  | 'cc-by-nc-sa-4.0'
  | 'cc-by-nd-4.0'
  | 'cc-by-nc-nd-4.0'
  | 'cc0-1.0';

export interface License {
  id: LicenseId;
  /** Short name, under the badge in the dialog: "CC BY-SA 4.0". */
  short: string;
  /** What it allows, in plain words (dialog and accessible name). */
  summary: string;
  /** Official badge, a library path (stored by path in the project, like any library image). */
  badge: string;
  /** Official deed ('' when there is none). */
  url: string;
  /** eXeLearning's pp_license value. */
  exe: string;
}

const BADGES = 'repositorios/licencias/';

export const LICENSES: readonly License[] = [
  { id: 'cc-by-4.0', short: 'CC BY 4.0', summary: 'Se puede usar y modificar citando la autoría.', badge: `${BADGES}by.svg`, url: 'https://creativecommons.org/licenses/by/4.0/deed.es', exe: 'creative commons: attribution 4.0' },
  { id: 'cc-by-sa-4.0', short: 'CC BY-SA 4.0', summary: 'Citando la autoría y compartiendo las obras derivadas con la misma licencia.', badge: `${BADGES}by-sa.svg`, url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es', exe: 'creative commons: attribution - share alike 4.0' },
  { id: 'cc-by-nc-4.0', short: 'CC BY-NC 4.0', summary: 'Citando la autoría y sin uso comercial.', badge: `${BADGES}by-nc.svg`, url: 'https://creativecommons.org/licenses/by-nc/4.0/deed.es', exe: 'creative commons: attribution - non commercial 4.0' },
  { id: 'cc-by-nc-sa-4.0', short: 'CC BY-NC-SA 4.0', summary: 'Citando la autoría, sin uso comercial y con la misma licencia.', badge: `${BADGES}by-nc-sa.svg`, url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es', exe: 'creative commons: attribution - non commercial - share alike 4.0' },
  { id: 'cc-by-nd-4.0', short: 'CC BY-ND 4.0', summary: 'Citando la autoría y sin modificarla.', badge: `${BADGES}by-nd.svg`, url: 'https://creativecommons.org/licenses/by-nd/4.0/deed.es', exe: 'creative commons: attribution - non derived work 4.0' },
  { id: 'cc-by-nc-nd-4.0', short: 'CC BY-NC-ND 4.0', summary: 'Citando la autoría, sin uso comercial y sin modificarla.', badge: `${BADGES}by-nc-nd.svg`, url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/deed.es', exe: 'creative commons: attribution - non derived work - non commercial 4.0' },
  { id: 'cc0-1.0', short: 'Dominio público (CC0)', summary: 'Renuncias a tus derechos: cualquiera puede usarla sin condiciones.', badge: `${BADGES}cc-zero.svg`, url: 'https://creativecommons.org/publicdomain/zero/1.0/deed.es', exe: 'creative commons: cc0 1.0' },
];

export const isLicenseId = (v: unknown): v is LicenseId => LICENSES.some((l) => l.id === v);

export function licenseById(id: unknown): License | undefined {
  return LICENSES.find((l) => l.id === id);
}
