/**
 * Los conteos del Atlas (fase 2 · ítem 21).
 *
 * Un módulo **puro, síncrono, sin DOM y sin red** que recibe los datos ya
 * cargados y devuelve **los quince números** del Atlas, agrupados y con el
 * estado de su fuente.
 *
 * Los grupos son **cinco**, no uno, porque cada uno viene de un sitio
 * distinto:
 *
 * | Grupo | De dónde sale |
 * |---|---|
 * | `mapa` | del store del grafo (`rr-atlas-arbol-v2`): `createRRGraph()` y `processRows` (`src/data/rr-tree.mjs`), **local, sin red** |
 * | `base` | del store **v5** (base + cambios locales, `src/core/store.mjs`) si existe; si no, de la base del repo — **por red** |
 * | `catalogo` | del **fichero** `src/bpmn/seeds/index.json` (16 diagramas), **no** del store: el store v5 no tiene diagramas |
 * | `pendientes` | del **módulo local** `src/data/pendientes.mjs` (21 huecos), **no** del store: los huecos no son una colección |
 * | `carriles` | de los **datos del store**: `base.proceso[].carrilPendientes`, **por red** |
 *
 * `pendientes` es **local** (los huecos están en el módulo) y `carriles` sale
 * de la **base, por red**. Con un solo grupo era imposible: el mismo grupo
 * decía «21 huecos» y «sin fuente» a la vez. En pantalla no cambia nada: los
 * 21 huecos y los 12 nombres de carril se siguen viendo juntos en «Lo que
 * falta confirmar».
 *
 * Los estados de grupo son **cadenas literales, sin tilde**
 * (`fuente-vazia`): son valores de **código** (y de CSS), no palabras de
 * pantalla:
 *
 * · `sin-fuente`: la fuente **entera** no llegó → todos sus números en `null`.
 * · `fuente-incompleta`: llegó pero le falta **una clave** → los números que
 *   sí se pueden calcular se quedan; el de la clave que falta va en `null`.
 * · `fuente-vazia`: llegó y trae la clave **con cero elementos** → el 0 es un
 *   dato, no una ausencia.
 * · (sin `estado`): el grupo está bien. La clave **no existe** (ni
 *   `undefined` ni `null`).
 *
 * `conteos()` **no** valida registros (un registro sin `fuente` o con el
 * `corte` mal escrito no cambia los números ni lanza), no pinta, no sabe qué
 * es una «fase» y no habla con el DOM.
 */

import { PENDIENTES } from '../data/pendientes.mjs';
import { COLECCIONES } from './model.mjs';

/** Los tres estados de grupo. Son código, no palabras de pantalla. */
export const ESTADO_SIN_FUENTE = 'sin-fuente';
export const ESTADO_FUENTE_INCOMPLETA = 'fuente-incompleta';
export const ESTADO_FUENTE_VAZIA = 'fuente-vazia';

/**
 * El prefijo que marca una **anotación de lectura** (un bloque con un tema
 * dentro del diagrama). Todo lo demás es un **nombre de carril sin rol**
 * (una columna sin un responsable con nombre).
 */
export const PREFIJO_ANOTACION_LECTURA = 'Equipo RR · ';

/**
 * La regla de los carriles, **en llano** (fase 2 · pendiente (e) de 1B).
 *
 * **No se escribe a mano**: la arma `reglaDeCarriles()` con los números
 * calculados, para que no se quede vieja si la base cambia. Hoy son 6 + 6:
 * «6 columnas del diagrama sin un responsable con nombre y 6 bloques con un
 * tema dentro del diagrama».
 */

/** De cada clave de la base, el nombre de su número. */
const NUMEROS_BASE = Object.freeze([
  ['areas', 'area'],
  ['lineas', 'lineaNegocio'],
  ['clientes', 'cliente'],
  ['roles', 'rol'],
  ['personas', 'persona'],
  ['proyectos', 'proyecto'],
  ['sistemas', 'sistema'],
  ['procesos', 'proceso'],
]);

/**
 * Las ocho colecciones que cuenta el grupo `base`, **en el orden de
 * `COLECCIONES`** (se derivan de ahí, no se escriben aparte): `faltante` es
 * la primera clave que falta en ese orden.
 */
const CLAVES_BASE = Object.freeze(
  COLECCIONES.filter((clave) => NUMEROS_BASE.some(([, base]) => base === clave)),
);

/** Los números de cada grupo, en el orden en que se pintan. */
const NUMEROS_MAPA = Object.freeze(['nodos', 'procesos']);
const NUMEROS_CARRILES = Object.freeze(['nombresCarril', 'carrilesSinRol', 'anotacionesLectura']);

/** Un grupo sin fuente: todos sus números en `null` (nunca 0). */
function sinFuente(numeros) {
  const grupo = { estado: ESTADO_SIN_FUENTE };
  for (const numero of numeros) grupo[numero] = null;
  return grupo;
}

/** El mapa: los 120 nodos y los 49 procesos del inventario del mapa. */
function grupoMapa(mapa) {
  if (!mapa) return sinFuente(NUMEROS_MAPA);
  const nodos = Array.isArray(mapa) ? mapa : (Array.isArray(mapa.nodes) ? mapa.nodes : null);
  if (!nodos) {
    return { estado: ESTADO_FUENTE_INCOMPLETA, faltante: 'nodes', nodos: null, procesos: null };
  }
  const grupo = {
    nodos: nodos.length,
    procesos: nodos.filter((nodo) => nodo?.type === 'process' || nodo?.type === 'proceso').length,
  };
  if (!nodos.length) grupo.estado = ESTADO_FUENTE_VAZIA;
  return grupo;
}

/** La base: las ocho colecciones que el esquema v5 trae. */
function grupoBase(base) {
  if (!base || typeof base !== 'object') return sinFuente(NUMEROS_BASE.map(([numero]) => numero));
  const grupo = {};
  let vacio = false;
  for (const [numero, clave] of NUMEROS_BASE) {
    const lista = base[clave];
    if (!Array.isArray(lista)) {
      grupo[numero] = null;
      continue;
    }
    grupo[numero] = lista.length;
    if (!lista.length) vacio = true;
  }
  // `faltante` es la **primera** clave que falta, en el orden de COLECCIONES.
  const faltante = CLAVES_BASE.find((clave) => !Array.isArray(base[clave])) ?? null;
  if (faltante) {
    grupo.estado = ESTADO_FUENTE_INCOMPLETA;
    grupo.faltante = faltante;
    return grupo;
  }
  if (vacio) grupo.estado = ESTADO_FUENTE_VAZIA;
  return grupo;
}

/** El catálogo de diagramas: los 16 de `src/bpmn/seeds/index.json`. */
function grupoCatalogo(catalogo) {
  if (catalogo === undefined || catalogo === null) return sinFuente(['diagramas']);
  if (!Array.isArray(catalogo)) {
    return { estado: ESTADO_FUENTE_INCOMPLETA, faltante: 'procesos', diagramas: null };
  }
  const grupo = { diagramas: catalogo.length };
  if (!catalogo.length) grupo.estado = ESTADO_FUENTE_VAZIA;
  return grupo;
}

/** Los huecos: los 21 de `src/data/pendientes.mjs` (local, sin red). */
function grupoPendientes(huecos) {
  if (huecos === null) return sinFuente(['huecos']);
  const lista = huecos === undefined ? PENDIENTES : huecos;
  if (!Array.isArray(lista)) {
    return { estado: ESTADO_FUENTE_INCOMPLETA, faltante: 'huecos', huecos: null };
  }
  const grupo = { huecos: lista.length };
  if (!lista.length) grupo.estado = ESTADO_FUENTE_VAZIA;
  return grupo;
}

/**
 * Los nombres de carril: de `base.proceso[].carrilPendientes` (**por red**).
 *
 * Un nombre es **anotación de lectura** si y solo si **empieza por**
 * `Equipo RR · `; en cualquier otro caso es **nombre de carril sin rol**.
 * Con los datos de hoy: 12 = 6 + 6.
 */
function grupoCarriles(base) {
  if (!base || typeof base !== 'object') return sinFuente(NUMEROS_CARRILES);
  if (!Array.isArray(base.proceso)) {
    return {
      estado: ESTADO_FUENTE_INCOMPLETA,
      faltante: 'proceso',
      nombresCarril: null,
      carrilesSinRol: null,
      anotacionesLectura: null,
    };
  }
  const nombres = new Set();
  for (const proceso of base.proceso) {
    const lista = proceso?.carrilPendientes;
    if (!Array.isArray(lista)) continue;
    for (const nombre of lista) {
      const texto = String(nombre ?? '').trim();
      if (texto) nombres.add(texto);
    }
  }
  const anotaciones = [...nombres].filter((nombre) => nombre.startsWith(PREFIJO_ANOTACION_LECTURA)).length;
  const grupo = {
    nombresCarril: nombres.size,
    carrilesSinRol: nombres.size - anotaciones,
    anotacionesLectura: anotaciones,
  };
  if (!nombres.size) grupo.estado = ESTADO_FUENTE_VAZIA;
  return grupo;
}

/**
 * Los quince números del Atlas, con el estado de la fuente de cada grupo.
 *
 * @param {object} [datos]
 * @param {object|Array} [datos.mapa] el grafo (`{ nodes, edges }`) o la lista
 *   de nodos; sin red
 * @param {object} [datos.base] la base compuesta (las once colecciones); sin
 *   ella, el grupo `base` **y** el grupo `carriles` van a `sin-fuente`
 * @param {Array} [datos.catalogo] los procesos del catálogo de diagramas
 * @param {Array} [datos.huecos] los huecos; por defecto, los del módulo local
 * @returns {object} los cinco grupos
 */
export function conteos({ mapa, base, catalogo, huecos } = {}) {
  return {
    mapa: grupoMapa(mapa),
    base: grupoBase(base),
    catalogo: grupoCatalogo(catalogo),
    pendientes: grupoPendientes(huecos),
    carriles: grupoCarriles(base),
  };
}

/**
 * La frase **literal** que explica por qué 49, 45 y 16 son tres listas
 * distintas. Es una **constante**: no se arma con los números en el momento
 * (eso daría un texto distinto cada vez).
 */
export function explicarConteos() {
  return 'Son tres listas distintas, con tres fuentes distintas: el mapa tiene 49 procesos registrados en el inventario del mapa, la base tiene 45 procesos del catálogo de RR y el catálogo tiene 16 diagramas publicados. Un proceso de la base puede tener diagrama, y un proceso del mapa puede no tenerlo.';
}

/**
 * La regla de los carriles **en llano**, con los números calculados (para
 * que no se quede vieja si la base cambia).
 */
export function reglaDeCarriles(carriles = {}) {
  const sinRol = Number.isFinite(carriles.carrilesSinRol) ? carriles.carrilesSinRol : 0;
  const lecturas = Number.isFinite(carriles.anotacionesLectura) ? carriles.anotacionesLectura : 0;
  return `${sinRol} columnas del diagrama sin un responsable con nombre y ${lecturas} bloques con un tema dentro del diagrama`;
}
