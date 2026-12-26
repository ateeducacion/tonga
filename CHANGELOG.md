# Changelog

Todos los cambios relevantes se documentan aquí, con el formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Añadido

- **Marca táctil del código QR**: en el inspector, «Marca táctil» permite añadir una marca para localizar el código al tacto, según el documento técnico V 3 de la Comisión Braille Española: un marco (continuo o de puntos) alrededor del código, o un ángulo recto en una esquina. Las medidas son reales en milímetros (separación de 2 mm al código, grosor de 1,5 mm, puntos de 1,5 mm, brazos del ángulo de 6 mm) y se mantienen al imprimir en A4 aunque cambie el tamaño del código; la marca queda fuera de la zona de silencio, así que el código se sigue leyendo. Se guarda con el código ([docs/PROJECT-FORMAT.md](docs/PROJECT-FORMAT.md)) (#123).
- **Aviso de tamaño del código QR al exportar a PDF**: antes de descargar, el diálogo de exportación avisa si algún código QR se imprimirá en A4 por debajo de 2 cm, tamaño en el que cuesta escanearlo (#122).
- **Texto alternativo del código QR al exportar**: al exportar a SVG y a eXeLearning (`.elpx`), cada código QR lleva un nombre y una descripción accesibles (`role="img"` con `<title>` y `<desc>`), para que los lectores de pantalla digan qué es y a dónde lleva (#122).
- **Texto bajo el código QR**: se puede mostrar debajo del código (fuera de la zona de silencio) el enlace o una breve descripción, como alternativa para quien no pueda escanearlo. Se guarda con el código y se exporta con él (#122).
- **Aviso de contraste del código QR**: el inspector avisa cuando el código y el fondo contrastan menos de 3:1 ([WCAG 2.1, 1.4.11](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast.html)) o están invertidos (claro sobre oscuro), que algunos lectores de QR no leen; solo avisa, no impide el cambio (#122).
- **Imagen central en el código QR**: un código QR puede llevar una imagen (un logo) centrada. Desde el inspector se puede elegir una imagen de la biblioteca o subir una propia, y quitarla; al poner una imagen, los módulos y las esquinas pasan a cuadrados, porque es lo que se sigue leyendo con un logo encima. La corrección de errores sube a nivel H y la imagen se limita al 10 % del área y nunca tapa los patrones de posición, de modo que el código se sigue leyendo incluso en enlaces cortos; se comprueba decodificándolo con el centro cubierto (claro y oscuro, enlaces cortos y largos) en PNG y en SVG. El origen de la imagen se guarda con el código ([docs/PROJECT-FORMAT.md](docs/PROJECT-FORMAT.md)) y se admite en las recetas ([docs/RECIPE-FORMAT.md](docs/RECIPE-FORMAT.md)) (#121).
- **Formas del código QR**: en el inspector del código QR se puede elegir la forma de los módulos (cuadrados, redondeados o puntos) y de las esquinas (cuadradas, redondeadas o circulares). El valor por defecto sigue siendo cuadrado y los patrones de posición se dibujan siempre completos, de modo que el código se sigue leyendo; cada combinación se comprueba decodificándola en PNG y en SVG. El estilo se guarda con el código ([docs/PROJECT-FORMAT.md](docs/PROJECT-FORMAT.md)) y se admite en las recetas ([docs/RECIPE-FORMAT.md](docs/RECIPE-FORMAT.md)) (#120).
- **Sellos de licencia en la biblioteca**: nueva sección «Licencias» con los sellos oficiales de Creative Commons (CC BY, BY-SA, BY-NC, BY-NC-SA, BY-ND y BY-NC-ND 4.0, y CC0 1.0 para el dominio público), para marcar una obra con su licencia sin salir de Tonga. Son marcas registradas de Creative Commons y se incluyen sin modificar (#103).
- **Recetas para asistentes de IA** (experimental): un asistente puede describir un dibujo en un JSON compacto, `tonga-recipe` ([docs/RECIPE-FORMAT.md](docs/RECIPE-FORMAT.md)), con textos, formas, imágenes, códigos QR, esquemas y conectores, y Tonga lo convierte en un dibujo editable. De momento se aplica desde la API `window.tonga`, pensada para agentes que manejan el navegador, que puede cambiar sin aviso ([ADR 0011](docs/adr/0011-ai-agent-webmcp-interface.md)) (#97).

### Cambiado

- El código se revisa con `bun lint` y los tipos con `bun check`, en lugar de ESLint y TypeScript 6. Solo afecta al desarrollo.

### Corregido

- Si un dibujo o una imagen de fondo no se pueden cargar (por ejemplo, una imagen de la biblioteca sin conexión), el dibujo abierto se queda como estaba. Antes podía quedar a medio sustituir y guardarse así.
- Un dibujo de Tonga 1 reabierto conserva el nombre de su fichero también al recuperarlo del autoguardado. Antes se recuperaba «Sin título».

### Seguridad

- Un fichero `.tonga` manipulado ya no puede hacer que el navegador pida una imagen a otro servidor. La validación solo miraba las imágenes de primer nivel y las de los grupos, y ahora rechaza también las anidadas en un recorte, un relleno de patrón o un filtro.

## [2.3.14] - 2026-11-30

### Cambiado

- Las imágenes de la biblioteca atribuidas al Gobierno de Canarias pasan a CC BY-SA 4.0, que permite su reutilización comercial con atribución y CompartirIgual (#95).
- Actualización de las dependencias de desarrollo (#94).

## [2.3.13] - 2026-11-26

### Cambiado

- Los diagramas prediseñados (mapa conceptual, Venn, línea temporal, ejes, ciclo y organigrama) tienen su propia sección, «Esquemas», en el menú Formas; «Diagramas» se queda con las piezas sueltas (inicio o fin, documento, base de datos, llave y corchete) (#92).

## [2.3.12] - 2026-11-26

### Cambiado

- **Diagramas en «Formas»**: el mapa conceptual, el diagrama de Venn, la línea temporal, los ejes cartesianos, el ciclo y el organigrama pasan de las plantillas de «Nuevo dibujo» a la sección «Diagramas» del menú Formas, y se añaden al dibujo actual en lugar de sustituirlo. «Nuevo dibujo» conserva como plantillas las dos portadas de recurso, el cómic y el storyboard (#89).
- **Menú Formas** más compacto: Formas y Diagramas en tres columnas (#89).
- La documentación de despliegue advierte de que se publica `dist/`, no el repositorio (#83).
- Actualización de dependencias de desarrollo y de las actions (#81, #82, #84, #85, #87, #88).

## [2.3.11] - 2026-10-26

### Añadido

- **Pictogramas de las aulas multisensoriales** en la biblioteca: nueva sección «Aulas multisensoriales» con los 8 pictogramas del Área de Tecnología Educativa (cañón y servidor, Button 6, tubo de burbujas, fibra óptica, Line LED, pompas de jabón, Proximity y elementos pasivos), cada uno con fondo de color y sin fondo (#78, #79).

### Corregido

- El nombre accesible del botón de línea de guiones incluye su texto visible («Línea de guiones»), como pide WCAG 2.5.3 (#77).

### Cambiado

- Actualización de dependencias de desarrollo (#76).

## [2.3.10] - 2026-10-17

### Añadido

- **Monitorización de errores**: la versión publicada en GitHub Pages envía a Sentry (región UE) los errores de JavaScript, sin datos personales, sin seguimiento de sesiones ni grabaciones; los sourcemaps se suben a Sentry y no se publican (#74).

### Cambiado

- Actualización de dependencias de GitHub Actions y de desarrollo (#72, #73).

## [2.3.9] - 2026-10-14

### Añadido

- **Ajustar lienzo a la selección**: nueva opción del menú contextual que recorta (o amplía) el lienzo al tamaño exacto de las capas seleccionadas; el resto conserva su posición relativa y se puede deshacer (#69).

## [2.3.8] - 2026-10-11

### Añadido

- **Release en GitLab**: cada versión publicada en GitHub aparece también en la página de releases del proyecto en GitLab, con el enlace al ZIP listo para desplegar.

### Cambiado

- **Vista previa al compartir**: el ZIP de la release y la imagen Docker apuntan por defecto al despliegue de la Consejería (<https://www3.gobiernodecanarias.org/medusa/apps/tongapp/>), que es donde lo instala CAU_CE. GitHub Pages sigue usando su propia dirección.

## [2.3.7] - 2026-10-10

### Añadido

- **Códigos QR**: el botón «Añadir código QR» de la barra lateral pide un enlace (o cualquier texto) y pone su código QR en el centro del lienzo, listo para moverlo y escalarlo sin perder nitidez. Al seleccionarlo, el panel deja cambiar el enlace, el color del código y el fondo (también transparente). Idea de Alfredo Arnaiz Yanes.
- **Fuentes para el aula**: el desplegable «Tipografía» ofrece Andika y Playwrite ES (letra escolar), Atkinson Hyperlegible y Lexend (lectura fácil), OpenDyslexic y Patrick Hand (manuscrita). Van dentro de Tonga, con licencia libre (SIL OFL), sin pedir nada a servicios externos y también sin conexión. Un SVG o un paquete de eXeLearning exportado las lleva incrustadas. Idea de Alfredo Arnaiz Yanes.

## [2.3.6] - 2026-10-07

### Cambiado

- **El porcentaje del zoom alterna entre 100 % y ajustar a la pantalla**: el primer toque pone el lienzo al 100 % y el segundo lo vuelve a encuadrar. En el móvil, donde no están los botones de acercar y alejar, ya no hace falta buscar el icono de encuadre para recuperar la vista.

## [2.3.5] - 2026-10-05

### Cambiado

- **Ficheros más grandes**: se pueden abrir imágenes, SVG y proyectos `.tonga` de hasta 100 MB (antes 20 MB) y paquetes de eXeLearning (`.elpx`, `.idevice`, `.block`) de hasta 2 GB. Un paquete no se carga entero: solo se lee su índice, el `content.xml` y las imágenes de la diapositiva, así que un proyecto de cientos de MB con audio o vídeo se abre en un instante.

### Añadido

- **Arrastrar un fichero a «Nuevo dibujo»** lo abre, como «Abrir un proyecto…».

## [2.3.4] - 2026-10-04

### Añadido

- Plantillas **Portada de recurso** (panel lateral y banda superior), como las portadas de eXeLearning: título, subtítulo, datos del recurso, logo e imagen, todo editable. El fondo empieza bloqueado para que los clics lleguen a lo que hay encima.
- **Abrir diapositivas de eXeLearning**: «Abrir» acepta `.elpx`, `.idevice` y `.block`. Una diapositiva (iDevice «Slide») se abre como dibujo editable, con sus imágenes; si hay varias, un diálogo con miniaturas pregunta cuál.
- **Combinar capas**: en «Capas», Ctrl/⌘ o Mayús + clic (o + Intro) elige varias y «Combinar capas» las une en una. Con varios objetos seleccionados en el lienzo, el panel muestra «Combinar N objetos en una capa». Una capa combinada se puede volver a separar con «Desagrupar».

## [2.3.3] - 2026-10-04

### Añadido

- **Lápiz** con color, grosor y modo «Recta» (Mayús fija ángulos de 45°), en el panel mientras está activo. Tonga 1 lo tenía y se había perdido. Se mantienen para los siguientes trazos.
- **Recordar el último estilo**: una forma, línea o texto nuevo empieza con los colores, el grosor, el estilo de línea, la sombra y el degradado elegidos la última vez para ese tipo de objeto.
- **Subrayado** junto a negrita y cursiva.
- **Sombra** en cualquier objeto: color, difuminado y desplazamiento.
- **Estilo de línea**: continua, guiones o puntos, en proporción al grosor.
- **Líneas con flecha** (una o dos puntas) y un grupo **Diagramas** en Formas: inicio o fin, documento, base de datos, llave y corchete.
- **Distribuir** en horizontal o en vertical tres o más objetos con el mismo hueco.
- **Ajustar a otros objetos**: al arrastrar, un borde se alinea con otro borde y el centro con otro centro (de otro objeto o del lienzo), con una guía corta entre los dos. Funciona como un imán: a menos de 8 px salta a la línea y, una vez alineado, hay que tirar más de 20 px para despegarlo, así que no tiembla con el pulso. Alt mueve libremente. Se activa en los ajustes del lienzo (viene desactivado).
- **Ajustar a la rejilla** (cada 40 px), en los ajustes del lienzo: atrae como un imán (el mismo que con los objetos) cuando la esquina pasa cerca de una línea, sin ir a saltos, y la rejilla se ve solo mientras se arrastra.
- **Pegar** (Ctrl+V) una imagen o un texto copiados en otra aplicación.
- **Conectores**: «Conectar con flecha/línea» une dos objetos seleccionados y la unión los sigue al moverlos.
- **Escribir dentro de una forma** con doble clic (o «Escribir dentro»): el texto queda centrado, sigue a la forma y encoge la letra si no cabe.
- **Recortar con el ratón**: un marco con tiradores sobre la imagen, además de los campos por lado.
- **Degradado** de dos colores en el relleno de las formas (horizontal, vertical o diagonal).
- Filtros de imagen **Vintage**, **Pixelado** y **Ruido**.
- **Plantillas** en «Nuevo dibujo»: mapa conceptual, diagrama de Venn, línea temporal, cómic, storyboard, ejes cartesianos, ciclo y organigrama, editables pieza a pieza.
- Biblioteca **Iconos y símbolos**: 143 iconos SVG de Lucide (licencia ISC) en cinco colecciones. Cada colección de otro autor declara su licencia en un `rights.json` y la biblioteca la muestra.

### Eliminado

- «Mostrar rejilla» en los ajustes del lienzo: una rejilla siempre visible que no se usaba. Con «Ajustar a la rejilla», se ve mientras se arrastra.

## [2.3.2] - 2026-10-04

### Añadido

- «Quitar fondo» en el panel de imagen: hace transparente el fondo liso que toca los bordes (el blanco de un logo, por ejemplo) y conserva ese mismo color dentro del dibujo. Funciona sin conexión, se puede deshacer y mantiene el recorte y los ajustes. Si la imagen no tiene un fondo liso (una foto), avisa y no la cambia. El modo con un modelo de IA para fotos queda como propuesta en el ADR 0009.

### Cambiado

- Exportar con «Fondo transparente», como en Canva: en PNG y SVG quita el fondo del lienzo aunque sea un color o una imagen. La casilla aparece marcada solo si el lienzo ya es transparente.

## [2.3.1] - 2026-10-03

### Cambiado

- Panel de propiedades más sencillo: primero lo que más se cambia (texto o colores) y la posición, el tamaño, la alineación y el recorte plegados.
- Colores como en la mayoría de editores: 8 muestras de un toque, la muestra «Transparente» (relleno, trazo y fondo del lienzo) y el selector del navegador para cualquier otro color, que queda como una muestra más para volver a él. El color actual se marca con un anillo y una ✓. Sin campo hexadecimal. La casilla «Fondo transparente» del lienzo pasa a ser esa muestra.
- Grosor del trazo con cinco botones que dibujan la línea (ninguno, fino, medio, grueso, muy grueso), además del valor exacto.
- Opacidad con deslizador. Los ajustes de imagen muestran el valor junto al nombre en lugar de una caja de número repetida.
- Texto: tamaño con − y +, negrita y cursiva como botones y alineación con iconos.
- Capas: cada capa muestra un icono de su tipo, y las flechas para subir y bajar solo aparecen en la capa seleccionada.
- Móvil: Nuevo, Abrir, Guardar, tema, ayuda e información pasan a un menú «Más acciones» (⋯). Las pestañas «Propiedades» y «Capas» están siempre visibles encima de la barra de herramientas: una pestaña despliega el panel entre el lienzo y la barra, sin taparlos, y la pestaña abierta, «Ocultar panel» o Escape lo recogen. Desaparece el botón del panel de la barra, que quedaba medio oculto.

### Corregido

- Móvil: el botón «Exportar» se salía por la derecha y el zoom («30 %») se partía en dos líneas.

## [2.3.0] - 2026-10-03

### Añadido

- Menú «Formas» en la barra de herramientas, agrupado como en eXeLearning: rectángulo, rectángulo redondeado, círculo, elipse, triángulo, rombo, pentágono, hexágono, estrella, paralelogramo, corazón y línea; flechas en las cuatro direcciones; bocadillo de diálogo y de pensamiento. Las formas nuevas tienen color de relleno y se guardan sin cambiar el formato `.tonga`.
- Capas: cambiar el nombre en el propio panel (doble clic o F2; Intro guarda, Escape cancela) y reordenar arrastrando el asa que aparece con ratón.

### Cambiado

- Actions: una etiqueta `v*` ya no repite CI ni redespliega Pages (ni Lighthouse); solo lanza Release, que ahora exige también los umbrales de cobertura y que la etiqueta coincida con `package.json`. La versión que muestra la app sale de `package.json` y el texto emergente muestra el commit («2.x.y+abc1234»).
- La «Elipse» se crea ovalada, para distinguirla del nuevo «Círculo».

### Corregido

- Las cajas de texto tenían el tirador de giro cuadrado en lugar de redondo.
- En el panel de capas, un nombre largo empujaba el candado fuera del panel; ahora se recorta con «…».
- PWA: una imagen de la biblioteca sustituida con el mismo nombre podía seguir saliendo de la caché para siempre. Ahora el catálogo lleva la revisión (hash del contenido) de cada imagen y miniatura, y la app las pide con `?v=<revisión>`; las URL sin revisión se piden a la red y la caché solo se usa sin conexión.

## [2.2.0] - 2026-10-03

### Añadido

- Exportar a eXeLearning (`.elpx`): un proyecto con una página que contiene el dibujo en una diapositiva (iDevice «slide») editable en eXeLearning. Incluye `content.xml`, `content.dtd`, la captura `screenshot.png`, las imágenes y el estilo `base`. El lienzo se ajusta a los límites de la diapositiva, las capas ocultas no se exportan y los grupos con imágenes se desagrupan.

### Corregido

- El diálogo de exportar mostraba la escala, la calidad JPEG y el fondo transparente aunque el formato elegido (PDF) no los usara.

## [2.1.2] - 2026-10-03

### Añadido

- Menú contextual en el lienzo (botón derecho, tecla Menú o Mayús+F10): cortar, copiar, pegar, duplicar, orden de capas, agrupar o desagrupar, bloquear, seleccionar todo y borrar.
- Cortar con Ctrl/⌘+X.

### Corregido

- El menú contextual aparecía y desaparecía al pulsar en el lienzo vacío, y sobre un objeto se mostraba también el menú del navegador.

### Cambiado

- El asa de giro es redonda, y las asas de selección usan el color de Tonga con un tamaño cómodo para pantallas táctiles.
- La versión que muestra la aplicación sale de la última etiqueta de git (`v2.1.2` → «2.1.2»); el build exacto solo aparece como texto emergente. Al publicar una etiqueta `v*` se vuelve a desplegar la web con esa versión, y la PWA ofrece actualizarse.

## [2.1.1] - 2026-10-03

### Añadido

- Colección «Fondos de mar» en la biblioteca (5 fondos).

### Cambiado

- Licencia del software declarada como `AGPL-3.0-or-later` (GNU AGPL v3 o posterior).
- «Ayuda» muestra solo la explicación y los atajos. El botón Información abre «Acerca de» con el enlace al código en GitHub, el aviso legal, la privacidad y un enlace que abre el panel de Licencias. Desaparece el pie fijo con los enlaces legales, que quitaba sitio en móvil.
- La cobertura de tests se publica en Codecov (badge en el README).
- Las descripciones para compartir dicen «software libre» en lugar de «gratis».

## [2.1.0] - 2026-10-02

### Añadido

- Recorte de imágenes no destructivo, por porcentaje de cada lado.
- Ajustes de imagen: escala de grises, sepia, negativo, brillo, contraste, saturación y desenfoque.
- Vista previa al compartir el enlace (Open Graph) en WhatsApp, Telegram y redes.
- Auditoría Lighthouse informativa tras cada despliegue.

### Corregido

- Los avisos ya no tapan la barra de herramientas en móvil.
- Un dibujo en blanco ya no se marca como «sin guardar».
- El lienzo ya no salta al arrancar (CLS 0,175 → 0,051).
- Los avisos tienen contraste completo desde que aparecen.

### Cambiado

- El despliegue manual de Pages solo se permite desde `main`.
- Dependabot no propone TypeScript ≥ 6.1 ni versiones mayores de `@types/node`.
- Eliminada la rama `gh-pages`, que ya no se usaba.

## [2.0.0] - 2026-10-02

Reescritura completa: Tonga deja de ser un fork de TOAST UI Image Editor. Detalle en [docs/MODERNIZATION.md](docs/MODERNIZATION.md).

### Añadido

- Interfaz nueva, accesible y responsive (escritorio, tablet y móvil), con temas claro y oscuro.
- Panel de capas (seleccionar, ordenar, ocultar, bloquear) e inspector de propiedades contextual.
- Biblioteca con búsqueda, filtro por colección, miniaturas perezosas, navegación con teclado y botón «Añadir al lienzo».
- Proyectos `.tonga` (guardar y abrir) con imágenes incluidas, y autoguardado en el navegador con recuperación.
- Importar PNG, JPEG, WebP y SVG (saneado). Los SVG de Tonga 1 se abren con su fondo.
- Exportar a PNG y JPEG (escala y calidad), SVG autocontenido y PDF A4 con la orientación del dibujo.
- Atajos de teclado documentados en *Ayuda*.
- Instalable como PWA y usable sin conexión una vez cargada.
- Tests unitarios y end-to-end en Chromium, Firefox y WebKit; auditoría automática de accesibilidad.
- REUSE/SPDX, inventario de licencias, SBOM y workflow de release.

### Cambiado

- Motor: Fabric.js 7.4 (antes, un Fabric 2.7 embebido en TOAST UI). TypeScript y Vite.
- La descarga se llama `tonga-AAAAMMDD-HHMMSS` y se puede renombrar.
- GitHub Pages se publica con artifacts y solo después de un CI correcto.
- El catálogo de la biblioteca se genera y valida en el build. Se corrigieron entradas de `lista.txt` rotas.

### Eliminado

- TOAST UI Image Editor, jQuery, jQuery UI, jquery-modal, axios, FileSaver, X2JS, jsPDF, tui-code-snippet, tui-color-picker, image-picker y las copias de Fabric 2.7/3.0.
- Máscaras, vectorizar iconos (ImageTracer), modos de fusión, recorte destructivo, filtros de imagen (recuperados en 2.1.0), sonido y botón «Recargar página».

### Seguridad

- Sin APIs privadas, `eval`, `new Function`, scripts ni handlers en línea; preparada para una CSP estricta.
- SVG exportado escapado (Fabric ≥ 7.4) e importación saneada sin peticiones externas.

## [1.1.3] - 2025-05-30

### Eliminado

* Referencia a Google Analytics en `js/tui-code-snippet.js`.

### Cambiado

* Actualizado el número de versión mostrado en la aplicación.

## [1.1.1] - 2024

### Corregido

* Evita que el lienzo se superponga a los botones superiores en pantallas de baja resolución.

## [1.1.0] - 2024

### Añadido

* Nuevas colecciones, descarga en PDF, fondo transparente al inicio, copiar y pegar, deshacer y rehacer.

## [1.0.0] - 2023

### Añadido

* Versión inicial. Editor SVG con exportación a SVG, JPG y PNG.
