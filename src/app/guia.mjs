/**
 * La guía «Qué es esto» como **dato** (fase 2 · ítems 66 y 70).
 *
 * Este módulo **no pinta nada**: son **diez pasos** con su texto, su fuente
 * y su fase. Quien los pinta es `src/app/rr-tree.mjs` (el diálogo «Guía»),
 * y quien los comprueba es `src/app/guia.test.mjs` (ítem 71) y, más
 * adelante, la puerta `guia-app-paso-a-paso` (ítem 88, bloque 4/5).
 *
 * ## Por qué el texto vive aquí y no se lee en runtime
 *
 * El texto de RR se **escribe** aquí (copia literal de
 * `src/data/base/empresa.json` y de `design/PRODUCT.md`) y **no** se pide
 * por red: la guía tiene que abrir **sin red** en la primera pintura, que
 * es justo cuando se abre sola en el celular (§4.3).
 *
 * La copia **no** se sincroniza sola: la **puerta la verifica, campo por
 * campo** (ítem 88). `EMPRESA_GUIA` es la copia de los **16 campos** de
 * `empresa.json`; `src/app/guia.test.mjs` ya los compara uno a uno, así que
 * un cambio en la base pone la prueba en rojo en vez de dejar la guía
 * mintiendo en pantalla.
 *
 * ## La forma de un paso
 *
 * ```js
 * {
 *   id: 'que-es-rr',
 *   titulo: 'Qué es RR',
 *   queEs: '…',            // qué es esto
 *   queHace: '…',          // qué hace
 *   paraQueLoUsaRR: '…',   // para qué lo usa RR
 *   paraCuando: '…',       // una línea de «cuándo lo necesitas»
 *   fuente: ['src/data/base/empresa.json:2-25'],  // lista de cadenas, nunca vacía
 *   fase: 2,               // el número NUNCA se escribe en pantalla
 *   controles: [{ atributo: 'data-action', valor: 'help', texto: '…' }],
 * }
 * ```
 *
 * · `fuente` es una **lista**: cinco de los diez pasos tienen **dos** fuentes.
 *   Cada entrada es `archivo:línea` (o `archivo` a secas). **Ninguna** puede
 *   ser la propia especificación: una fuente que no sostiene lo que dice es
 *   peor que no tener fuente.
 * · `controles` es la lista de **pares (atributo, valor)** de `index.html`
 *   que el paso explica. El **mismo par no puede repetirse** entre pasos:
 *   la puerta de cobertura (M2, ítem 79) comprueba que **todo** control del
 *   HTML tiene su entrada **con texto no vacío**, y un par repetido haría
 *   que la puerta no pudiera decir a qué paso pertenece.
 * · `fase` es el número de la entrega en la que el paso **existe**. Un paso
 *   que ya existe **no** lleva rótulo; uno que todavía no llega dice
 *   **«Pronto»** en la lista y **«Lo preparamos: esta parte todavía no
 *   está.»** en el cuerpo, **siempre con su razón debajo** (D7). El
 *   **número** de fase no se escribe nunca: «Fase 2» no significa nada fuera
 *   del proyecto.
 */

/**
 * La entrega en la que estamos: los pasos con `fase` mayor que este número
 * todavía no llegan y se rotulan «Pronto».
 */
export const FASE_ACTUAL = 2;

/** El rótulo de un paso que todavía no llega (en la lista de pasos). */
export const ROTULO_PRONTO = 'Pronto';

/** El texto del cuerpo de un paso que todavía no llega. */
export const TEXTO_PRONTO = 'Lo preparamos: esta parte todavía no está. Cuando llegue, se explicará aquí.';

/**
 * La empresa, **copia literal** de los 16 campos de
 * `src/data/base/empresa.json` (el registro `empresa`). No se lee en
 * runtime: se escribe aquí para que la guía abra sin red.
 *
 * El paso 1 habla con estos valores (no con otras copias): si el fichero de
 * la base cambia, la **puerta** lo nota (ítem 88) y la guía no puede
 * seguir diciendo otra cosa.
 */
export const EMPRESA_GUIA = Object.freeze({
  id: 'empresa-rr',
  nombre: 'RR ALIADOS S.A.S.',
  razonSocial: 'RR ALIADOS S.A.S.',
  sede: 'Sabaneta, área metropolitana de Medellín',
  constitucion: 'noviembre de 2025',
  tagline: 'Con las manos en el fuego',
  posicionamiento: 'Growth partner y empresa de tecnología y posicionamiento digital. No es una agencia tradicional: trabaja con combos por cliente (implementación inicial más mensualidad o participación).',
  formaDeTrabajo: 'AI First, prototipos rápidos, ejecución medible y comunicación directa.',
  capacidades: Object.freeze(['Marca', 'Desarrollo', 'Contenido', 'Crecimiento', 'Sistemas']),
  principios: Object.freeze([
    'Transparencia',
    'Velocidad con control',
    'Una fuente de verdad por tipo de información',
    'Código propio cuando diferencia',
    'Lenguaje claro, cifras en COP y fechas absolutas',
  ]),
  descripcion: 'Qué es RR, sus capacidades, sus principios y sus líneas de negocio.',
  fuente: '20_Empresa/identidad.md',
  corte: '2026-09-26',
  estado: 'activo',
  etiquetas: Object.freeze(['empresa']),
  actualizadoEn: '2026-11-02',
});

/**
 * Los **diez** pasos de la guía.
 *
 * El orden es el del diseño vigente (el del resumen del dueño): el mapa se
 * explica antes que el índice. Para que eso no se preste a confusión, cada
 * paso lleva su línea `paraCuando` («para cuando buscas algo», «para cuando
 * vas a tocar el mapa»…) y el **paso 2** lleva el bloque «por dónde empezar».
 */
export const PASOS_GUIA = Object.freeze([
  {
    id: 'que-es-rr',
    titulo: 'Qué es RR',
    queEs: 'RR Aliados es una empresa de tecnología y posicionamiento digital.',
    queHace: `Trabaja como growth partner: no es una agencia tradicional, sino combos por cliente (implementación inicial más mensualidad o participación). Su forma de trabajo es «${EMPRESA_GUIA.formaDeTrabajo}» y su lema es «${EMPRESA_GUIA.tagline}».`,
    paraQueLoUsaRR: `Sus cinco capacidades son ${EMPRESA_GUIA.capacidades.join(', ')}. Sus cinco principios: ${EMPRESA_GUIA.principios.join('; ')}.`,
    paraCuando: 'Para cuando alguien nuevo te pregunte a qué se dedica RR.',
    fuente: ['src/data/base/empresa.json:2-25'],
    fase: 2,
    empresa: EMPRESA_GUIA,
    controles: [],
  },
  {
    id: 'que-es-el-atlas',
    titulo: 'Qué es el Atlas y para qué lo usa RR',
    queEs: 'El Atlas es el mapa de los procesos de RR: qué se hace, quién lo hace y de dónde sale cada dato. No es el sistema donde RR cobra ni agenda.',
    queHace: 'Es un mapa navegable de cómo funciona la empresa, no un sistema transaccional. Cada dato dice de dónde sale (la fuente) y hasta qué fecha se comprobó (el corte), y trae su estado.',
    paraQueLoUsaRR: 'Lo usan las cuatro áreas de RR —Dirección, Comercial, Operaciones y Talento— para responder «esto de aquí, ¿de dónde sale?» sin abrir una hoja de cálculo.',
    paraCuando: 'Para cuando quieres saber qué es esto que tienes delante.',
    fuente: ['design/PRODUCT.md'],
    fase: 2,
    porDondeEmpezar: Object.freeze([
      Object.freeze({ titulo: 'El buscador de arriba', texto: 'Escribe el nombre de un proceso, un cliente o un proyecto y aparece dónde está.', paso: 3 }),
      Object.freeze({ titulo: 'El catálogo de diagramas', texto: 'Los diagramas de cada proceso, con su estado.', paso: 4 }),
      Object.freeze({ titulo: 'El mapa', texto: 'El mapa vivo de líneas, etapas y procesos.', paso: 3 }),
    ]),
    controles: [
      { atributo: 'data-action', valor: 'help', texto: 'Abre esta guía. Si quedó a medias, el botón dice «Continuar (paso N de M)» y vuelve al paso en el que te quedaste.' },
      { atributo: 'data-guia-pestana', valor: 'que-es-esto', texto: 'La pestaña «Qué es esto»: los diez pasos, con su texto, su fuente y para cuándo sirve cada uno.' },
      { atributo: 'data-guia-pestana', valor: 'como-se-usa', texto: 'La pestaña «Cómo se usa»: el resumen corto de cómo se edita el mapa y qué hace el teclado.' },
      { atributo: 'data-guia-nav', valor: 'anterior', texto: 'Vuelve al paso anterior de la guía.' },
      { atributo: 'data-guia-nav', valor: 'siguiente', texto: 'Avanza al paso siguiente de la guía.' },
    ],
  },
  {
    id: 'el-mapa',
    titulo: 'El mapa de la empresa: qué hace cada botón',
    queEs: 'El mapa vivo es la vista de arriba hacia abajo: líneas, etapas, procesos y los equipos que los hacen posibles.',
    queHace: 'Se edita en el navegador: arrastras un cuadro para moverlo, haces doble clic en su título para editarlo en línea (con Shift seleccionas varios) y conectas con el manejador ◇ o con el botón «Enlazar» del inspector. El historial toma la instantánea antes de cada movimiento. Exporta JSON versionado antes de compartir; «Restaurar original» descarta los cambios locales.',
    paraQueLoUsaRR: 'Cada cuadro es una etapa o un proceso, con su estado y su fuente. Es el mapa con el que se trabaja en las reuniones de operación.',
    paraCuando: 'Para cuando vas a tocar el mapa o a buscar un proceso.',
    fuente: ['index.html:30-138', 'index.html:428-431'],
    fase: 2,
    controles: [
      { atributo: 'data-action', valor: 'add-node', texto: 'Añade un cuadro nuevo al mapa.' },
      { atributo: 'data-action', valor: 'zoom-in', texto: 'Acerca el mapa para leer el texto de los cuadros.' },
      { atributo: 'data-action', valor: 'zoom-out', texto: 'Aleja el mapa para ver la estructura completa.' },
      { atributo: 'data-action', valor: 'fit', texto: 'Encuadra el mapa entero en la pantalla.' },
      { atributo: 'data-action', valor: 'focus-branch', texto: 'Enfoca la rama seleccionada y deja el resto en segundo plano.' },
      { atributo: 'data-action', valor: 'order', texto: 'Ordena el árbol de arriba abajo sin tocar los enlaces cruzados.' },
      { atributo: 'data-action', valor: 'toggle-cross', texto: 'Muestra u oculta los enlaces cruzados entre ramas.' },
      { atributo: 'data-action', valor: 'undo', texto: 'Deshace el último cambio del mapa.' },
      { atributo: 'data-action', valor: 'redo', texto: 'Rehace el cambio que se deshiciste.' },
      { atributo: 'data-action', valor: 'export', texto: 'Exporta el mapa en JSON versionado, para compartirlo o guardarlo.' },
      { atributo: 'data-action', valor: 'import', texto: 'Importa un mapa en JSON: el historial toma la instantánea antes de cambiar.' },
      { atributo: 'data-action', valor: 'restore', texto: 'Restaura el mapa original del repo y descarta los cambios locales (pide confirmación).' },
      { atributo: 'data-action', valor: 'toggle-minimap', texto: 'Muestra u oculta el minimapa, el resumen de la estructura del mapa.' },
      { atributo: 'data-action', valor: 'close-inspector', texto: 'Cierra el inspector del cuadro seleccionado.' },
      { atributo: 'data-action', valor: 'search', texto: 'Busca en el mapa: escribe y el mapa se filtra al instante.' },
      { atributo: 'data-search-input', valor: '', texto: 'La caja de buscar: el nombre de un proceso, un cliente o un proyecto.' },
      { atributo: 'data-filter', valor: 'line', texto: 'Filtra el mapa por línea de negocio.' },
      { atributo: 'data-filter', valor: 'stage', texto: 'Filtra el mapa por etapa (captación, venta, entrega, cobro, soporte).' },
      { atributo: 'data-filter', valor: 'bpmn', texto: 'Filtra el mapa por estado del diagrama.' },
      { atributo: 'data-filter', valor: 'type', texto: 'Filtra el mapa por tipo de cuadro (línea, etapa, proceso, bot, proyecto, cliente, nota).' },
      { atributo: 'data-confirmar-aceptar', valor: '', texto: 'Confirma la acción que pide la caja: borrar un cuadro, restaurar el mapa o restaurar la base.' },
      { atributo: 'data-confirmar-cancelar', valor: '', texto: 'Cancela la acción y no cambia nada.' },
    ],
  },
  {
    id: 'los-diagramas',
    titulo: 'Los diagramas: qué hace cada botón',
    queEs: 'Un diagrama es el detalle de un proceso en notación BPMN: sus tareas, sus carriles y sus compuertas.',
    queHace: 'Se edita con la paleta de edición (tarea, tarea de usuario, compuerta, evento de inicio, evento de fin y carril), se deshace y se rehace, se divide la pantalla para ver el diagrama junto a su esquema, y se exporta a BPMN, SVG o PNG.',
    paraQueLoUsaRR: 'Es donde se ve el detalle de un proceso y su deuda: cada diagrama trae su estado (válido, en borrador, con deuda pendiente, solo texto, no hay diagrama, en pausa).',
    paraCuando: 'Para cuando quieres ver un proceso paso a paso.',
    fuente: ['index.html:141-301'],
    fase: 2,
    controles: [
      { atributo: 'data-bpmn-accion', valor: 'dividir', texto: 'Divide la pantalla: el diagrama y un panel al lado (otro diagrama, el esquema o los clientes y servicios).' },
      { atributo: 'data-bpmn-accion', valor: 'ajustes', texto: 'Abre los ajustes del Atlas también desde la vista de diagramas.' },
      { atributo: 'data-bpmn-back', valor: '', texto: 'Vuelve al mapa vivo desde el catálogo de diagramas.' },
      { atributo: 'data-bpmn-search', valor: '', texto: 'La caja de buscar del catálogo: escribe el nombre de un proceso.' },
      { atributo: 'data-bpmn-menu-mas', valor: '', texto: 'El menú «⋯» del celular: las acciones que no caben en la barra (deshacer, rehacer, guardar, restaurar y exportar).' },
      { atributo: 'data-bpmn-accion', valor: 'deshacer', texto: 'Deshace el último cambio del diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'rehacer', texto: 'Rehace el cambio que se deshiciste en el diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'guardar', texto: 'Guarda una copia del diagrama en este navegador.' },
      { atributo: 'data-bpmn-accion', valor: 'restaurar', texto: 'Restaura la semilla del diagrama y descarta los cambios locales.' },
      { atributo: 'data-bpmn-accion', valor: 'bpmn', texto: 'Exporta el diagrama en BPMN (el formato que se edita y se versiona).' },
      { atributo: 'data-bpmn-accion', valor: 'svg', texto: 'Exporta el diagrama en SVG (vector, para documentos).' },
      { atributo: 'data-bpmn-accion', valor: 'png', texto: 'Exporta el diagrama en PNG (imagen).' },
      { atributo: 'data-bpmn-accion', valor: 'modo', texto: 'Activa o desactiva el modo de edición del diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'anterior', texto: 'Avanza al elemento anterior del diagrama (el recorrido por pasos).' },
      { atributo: 'data-bpmn-accion', valor: 'siguiente', texto: 'Avanza al elemento siguiente del diagrama (el recorrido por pasos).' },
      { atributo: 'data-bpmn-accion', valor: 'alejar', texto: 'Aleja el diagrama (nunca por debajo del piso de lectura).' },
      { atributo: 'data-bpmn-accion', valor: 'acercar', texto: 'Acerca el diagrama para leer el texto de las tareas.' },
      { atributo: 'data-bpmn-accion', valor: 'pantalla', texto: 'Abre el diagrama a pantalla completa.' },
      { atributo: 'data-bpmn-accion', valor: 'encuadrar', texto: 'Encuadra el diagrama entero en la pantalla.' },
      { atributo: 'data-bpmn-accion', valor: 'guia', texto: 'Abre la guía **del diagrama**: qué busca ese proceso (no es esta guía del Atlas).' },
      { atributo: 'data-bpmn-accion', valor: 'agregar-tarea', texto: 'Añade una tarea al diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'agregar-tarea-usuario', texto: 'Añade una tarea de usuario (la que hace una persona) al diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'agregar-compuerta', texto: 'Añade una compuerta al diagrama (una decisión o una bifurcación).' },
      { atributo: 'data-bpmn-accion', valor: 'agregar-evento', texto: 'Añade un evento de inicio al diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'agregar-evento-fin', texto: 'Añade un evento de fin al diagrama.' },
      { atributo: 'data-bpmn-accion', valor: 'agregar-carril', texto: 'Añade un carril al diagrama (una persona, un rol o un sistema).' },
      { atributo: 'data-bpmn-accion', valor: 'aplicar', texto: 'Aplica los cambios del elemento editado (nombre, carril, color, notas, fuente y corte).' },
      { atributo: 'data-bpmn-accion', valor: 'eliminar', texto: 'Elimina el elemento seleccionado del diagrama.' },
      { atributo: 'data-bpmn-campo', valor: 'nombre', texto: 'El nombre del elemento que se está editando en el diagrama.' },
      { atributo: 'data-bpmn-campo', valor: 'carril', texto: 'El carril al que pertenece el elemento editado.' },
      { atributo: 'data-bpmn-campo', valor: 'color', texto: 'El color RR del elemento editado.' },
      { atributo: 'data-bpmn-campo', valor: 'notas', texto: 'Las notas del elemento editado.' },
      { atributo: 'data-bpmn-campo', valor: 'fuente', texto: 'La fuente del elemento editado: de dónde sale el dato.' },
      { atributo: 'data-bpmn-campo', valor: 'corte', texto: 'El corte del elemento editado: hasta qué fecha se comprobó.' },
      { atributo: 'data-bpmn-panel', valor: 'diagrama', texto: 'La pestaña «Otro diagrama» del panel dividido: compara dos diagramos.' },
      { atributo: 'data-bpmn-panel', valor: 'esquema', texto: 'La pestaña «Esquema» del panel dividido: el árbol del proceso junto al diagrama.' },
      { atributo: 'data-bpmn-panel', valor: 'inicio', texto: 'La pestaña «Clientes y servicios» del panel dividido: los clientes y los servicios del proceso.' },
      { atributo: 'data-bpmn-accion', valor: 'cerrar-split', texto: 'Cierra el panel dividido y deja el diagrama solo.' },
      { atributo: 'data-bpmn-accion', valor: 'cerrar-guia', texto: 'Cierra la guía del diagrama.' },
    ],
  },
  {
    id: 'la-vista-de-datos',
    titulo: 'La vista de datos',
    queEs: 'La vista «Datos» es el Atlas como fichero: la base del repo más los cambios que ha hecho este equipo.',
    queHace: 'Exporta e importa el JSON versionado, valida el modelo, restaura la base del repo y muestra el historial, las fuentes con su corte, lo que falta confirmar y lo que está sin documentar. Todo cambio se confirma antes de sobrescribir.',
    paraQueLoUsaRR: 'Es la forma de pegar lo que RR ya sabe de un proceso sin romper el Atlas: lo que entra se ve en el historial y con su fuente.',
    paraCuando: 'Para cuando quieres ver o cambiar los datos de la empresa.',
    fuente: ['index.html:303-375'],
    fase: 2,
    controles: [
      { atributo: 'data-datos-accion', valor: 'exportar', texto: 'Exporta todo el Atlas en un JSON versionado (base del repo + cambios de este equipo).' },
      { atributo: 'data-datos-accion', valor: 'importar', texto: 'Importa un JSON de datos: el historial toma la instantánea antes de cambiar.' },
      { atributo: 'data-datos-accion', valor: 'restaurar', texto: 'Restaura la base del repo y descarta los cambios locales (pide confirmación).' },
      { atributo: 'data-datos-accion', valor: 'validar', texto: 'Valida el modelo: comprueba que el JSON está bien formado y avisa de lo que no lo está.' },
      { atributo: 'data-datos-accion', valor: 'confirmar', texto: 'Sobrescribe la base con el archivo importado (después de revisarlo).' },
      { atributo: 'data-datos-accion', valor: 'cancelar', texto: 'Cancela la importación: no se sobrescribe nada.' },
      { atributo: 'data-datos-back', valor: '', texto: 'Vuelve al mapa vivo.' },
    ],
  },
  {
    id: 'todo-lo-que-hay',
    titulo: 'Todo lo que hay y la búsqueda global',
    queEs: '«Todo lo que hay» es el catálogo completo de la información del Atlas: los cuadros del mapa, los procesos, los diagramas, las áreas, las líneas, los clientes, los roles, las personas, los proyectos, los sistemas, los huecos y los nombres de carril.',
    queHace: 'El buscador de arriba busca en toda la empresa, no solo en el mapa: escribes el nombre de un proceso, un cliente o un proyecto y aparece dónde está, con su fuente y su corte.',
    paraQueLoUsaRR: 'Cada ficha dice de dónde sale y hasta qué fecha se comprobó. Lo que no tiene documento se rotula «Sin documentar»: no se rellena ni se disimula.',
    paraCuando: 'Para cuando buscas algo y no sabes dónde está.',
    fuente: ['src/core/indice.mjs', 'src/app/indice.mjs'],
    fase: 2,
    controles: [
      { atributo: 'data-indice-panel', valor: 'todo-lo-que-hay', texto: 'Abre el panel «Todo lo que hay»: todas las fichas del Atlas, agrupadas por clase, con su fuente y su corte.' },
      { atributo: 'data-buscar-reintentar', valor: '', texto: 'Vuelve a pedir el índice cuando la carga falló o se colgó (la primera vez tarda un poco: son seis ficheros).' },
    ],
  },
  {
    id: 'el-teclado',
    titulo: 'El teclado',
    queEs: 'El mapa se maneja con el teclado: los atajos que ya funcionan y los que todavía no.',
    queHace: 'Ya funcionan: Supr borra el cuadro seleccionado, Ctrl/Cmd+Z deshace, Ctrl/Cmd+Shift+Z rehace, F encuadra y / enfoca el buscador. Las flechas mueven la selección entre cuadros, pero solo cuando un cuadro tiene el foco. Los atajos del lienzo del diagrama todavía no.',
    paraQueLoUsaRR: 'Sirve para recorrer el mapa sin soltar el teclado en una reunión.',
    paraCuando: 'Para cuando trabajas con las manos en el teclado.',
    fuente: ['src/app/rr-tree.mjs:1603-1607', 'src/app/rr-tree.mjs:631-636'],
    fase: 4,
    motivoPronto: 'Los atajos del lienzo del diagrama todavía no existen: el teclado del lienzo es un trabajo aparte y no cabe en esta entrega. Los atajos del mapa que sí funcionan están escritos arriba.',
    controles: [],
  },
  {
    id: 'lo-que-falta-confirmar',
    titulo: 'Lo que falta confirmar',
    queEs: 'Hay partes del Atlas que todavía no están confirmadas: 21 huecos y 12 nombres de carril.',
    queHace: 'Los 21 huecos son datos que el Atlas no tiene: no se rellenan, se cuentan y se señalan. Los 12 nombres de carril son 6 columnas del diagrama sin un responsable con nombre y 6 bloques con un tema dentro del diagrama.',
    paraQueLoUsaRR: 'Cada hueco y cada carril salen con su fuente y su corte. Cuando RR los confirme, pasan a ser datos normales.',
    paraCuando: 'Para cuando quieres saber qué está todavía sin confirmar.',
    fuente: ['src/data/pendientes.mjs', 'src/data/base/procesos.json'],
    fase: 2,
    controles: [],
  },
  {
    id: 'el-grafo-documental',
    titulo: 'El grafo documental',
    queEs: 'El grafo documental es la otra mitad del Atlas: no qué se hace, sino de dónde sale cada documento.',
    queHace: 'Un grafo tiene documentos (nodos) y relaciones (aristas): un documento produce a otro, uno cita a otro, uno reemplaza a otro. Hoy vive en su propia página, «/grafo/».',
    paraQueLoUsaRR: 'Es la forma de encontrar el documento que sustenta un dato: no un resumen, el documento con su fecha.',
    paraCuando: 'Para cuando quieres ver de dónde sale un documento.',
    fuente: ['public/grafo/reporte.md', 'public/grafo/index.html'],
    fase: 3,
    motivoPronto: 'El grafo todavía no tiene su sitio dentro de la app: hoy se abre aparte, en su propia página. Enlazarlo desde el Atlas es un trabajo aparte.',
    controles: [],
  },
  {
    id: 'ajustes-y-novedades',
    titulo: 'Ajustes, novedades y qué se puede apagar',
    queEs: 'Los ajustes son lo que se puede apagar en este navegador: cuatro interruptores.',
    queHace: '«Modo paso» (el diagrama se abre en el paso actual, con la banda de lectura), «Legibilidad» (cómo se abre el diagrama), «Copiar y compartir» y «Ya vi la guía». El botón «Novedades» cuenta qué cambió en el Atlas. El apagado de emergencia por URL (el enlace «?atlas=seguro») apaga el modo paso, el copiador y la guía automática durante esa sesión.',
    paraQueLoUsaRR: 'Los cambios se guardan solo en este navegador: no hay apagado general, lo que apagues tú no se apaga en el equipo de los demás. El mínimo de lectura (el diagrama nunca se abre por debajo de 1,15) no se apaga: ese mínimo queda siempre activo, también en modo seguro.',
    paraCuando: 'Para cuando la app te molesta o quieres ver qué cambió.',
    fuente: ['src/core/prefs.mjs', 'index.html:435-487'],
    fase: 2,
    controles: [
      { atributo: 'data-action', valor: 'ajustes', texto: 'Abre el diálogo «Ajustes», con un interruptor por bandera.' },
      { atributo: 'data-action', valor: 'avisos', texto: 'Abre «Novedades»: qué cambió en el Atlas y desde cuándo.' },
      { atributo: 'data-avisos-cerrar', valor: '', texto: 'Cierra el diálogo «Novedades».' },
      { atributo: 'data-pref', valor: 'modoPaso', texto: 'El interruptor «Modo paso»: el diagrama se abre en el paso actual, con la banda de lectura.' },
      { atributo: 'data-pref', valor: 'legibilidad', texto: 'El interruptor «Legibilidad»: guarda cómo prefieres que arranque el diagrama (el piso mínimo de 1,15 no se apaga).' },
      { atributo: 'data-pref', valor: 'copiador', texto: 'El interruptor «Copiar y compartir»: permite copiar y compartir el diagrama.' },
      { atributo: 'data-pref', valor: 'guiaVista', texto: 'El interruptor «Ya vi la guía»: encendido, la guía no se abre sola; apagado, puede abrirse sola la primera vez.' },
      { atributo: 'data-ajustes-cerrar', valor: '', texto: 'Cierra el diálogo «Ajustes».' },
      { atributo: 'data-ajustes-listo', valor: '', texto: 'Cierra el diálogo «Ajustes» dejando los cambios guardados.' },
      { atributo: 'data-ajustes-fabrica', valor: '', texto: 'Vuelve a los valores de fábrica (no borra que la guía ya se vio).' },
      { atributo: 'data-ajustes-seguro', valor: '', texto: 'El aviso de que esta sesión está en modo seguro: lo guardado no se toca.' },
      { atributo: 'data-ajustes-estado', valor: '', texto: 'Dice si el cambio quedó guardado en este navegador.' },
    ],
  },
]);

/** Cuántos pasos tiene la guía (el `M` del botón «Continuar (paso N de M)»). */
export const TOTAL_PASOS_GUIA = PASOS_GUIA.length;

/**
 * El paso de un `id`, o `null` si no existe.
 *
 * @param {string} id
 * @returns {object|null}
 */
export function pasoPorId(id) {
  return PASOS_GUIA.find((paso) => paso.id === id) ?? null;
}

/**
 * El número de paso (1 a 10) de un `id`, o `0` si no existe.
 *
 * @param {string} id
 * @returns {number}
 */
export function indiceDePaso(id) {
  const indice = PASOS_GUIA.findIndex((paso) => paso.id === id);
  return indice < 0 ? 0 : indice + 1;
}

/**
 * ¿El paso **ya existe**? Un paso con `fase` mayor que la entrega actual
 * todavía no llega: se rotula «Pronto» y su cuerpo avisa, con la razón
 * debajo (D7).
 *
 * @param {object} paso
 * @returns {boolean}
 */
export function pasoEstaListo(paso) {
  if (!paso || typeof paso !== 'object') return false;
  return Number.isInteger(paso.fase) && paso.fase <= FASE_ACTUAL;
}

/**
 * Todos los controles de la guía, **planos**, con el paso al que pertenecen.
 * Es lo que la puerta de cobertura (M2, ítem 79) recorre: cada control del
 * HTML tiene que aparecer aquí **con texto no vacío**.
 *
 * @returns {Array<{atributo: string, valor: string, texto: string, paso: string}>}
 */
export function controlesDeGuia() {
  return PASOS_GUIA.flatMap((paso) => paso.controles.map((control) => ({
    ...control,
    paso: paso.id,
  })));
}

/**
 * El texto de las fuentes de un paso, como se ve en pantalla («Fuente:
 * …»). La lista es de cadenas: se unen con « · ».
 *
 * @param {object} paso
 * @returns {string}
 */
export function textoDeFuentes(paso) {
  const fuentes = Array.isArray(paso?.fuente) ? paso.fuente : [];
  return fuentes.join(' · ');
}
