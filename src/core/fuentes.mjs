/**
 * El único módulo del Atlas que hace `fetch` **de datos** y el único que
 * **memoriza** (fase 2 · ítem 84).
 *
 * Las seis reglas:
 *
 * 1. **Guarda la PROMESA en el diccionario antes del primer `await`:** dos
 *    llamadas simultáneas reciben **la misma promesa** (el mismo objeto) y hay
 *    **una** petición.
 * 2. **La borra si la carga falla**, y **guarda el error aparte**: sin ese
 *    error aparte, «no cargada» y «cargada y falló» son lo mismo, y el botón
 *    «Reintentar» no se puede pintar.
 * 3. **`estadoDeCarga(clave)`** distingue los cuatro estados: `no-cargada`
 *    (nunca se pidió), `cargando` (hay una promesa viva), `cargada` (se
 *    resolvió), `fallida` (se rechazó; el error está guardado y la memo se
 *    borró).
 * 4. **Las peticiones no salen de la primera pintura del mapa.** Los tres
 *    disparadores reales son: entrar en la vista de **Datos**, **abrir un
 *    diagrama** y **usar la búsqueda global o el panel «Todo lo que hay»**.
 *    El registro de avisos **no** está en el camino de la búsqueda: lo llama
 *    solo la pantalla «Novedades».
 * 5. **Las vistas piden, no guardan:** `src/app/datos-view.mjs` y
 *    `src/app/bpmn-view.mjs` llaman a este módulo; `src/app/indice.mjs` pide
 *    al módulo.
 * 6. El módulo **no importa nada de `src/app/`**, no escribe en
 *    `localStorage` por su cuenta y no tiene `console.*`: los fallos pasan por
 *    `registrar()` (`src/core/diagnostico.mjs`).
 *
 * El **error** que se propaga es un `Error` plano con la forma
 * `No se pudo cargar <nombre-del-fichero> (HTTP <status>).` — con `HTTP 0`
 * si la petición ni siquiera llegó (error de red). El módulo **no** inventa
 * un objeto vacío.
 *
 * `obtenerIndice()` **todavía no está**: depende de `construirIndice()`
 * (el ítem 73), que es del bloque 3. El módulo no inventa una forma de
 * índice que nadie ha escrito. `obtenerConteos()` sí: se calcula en el
 * momento, sobre lo materializado, y **no** se memoiza.
 */

import { componerBase, ARCHIVOS_BASE } from '../data/base/componer.mjs';
import { createRRGraph } from '../data/rr-tree.mjs';
import { crearStore } from './store.mjs';
import { conteos } from './conteos.mjs';
import { registrar, nivelParaEstado } from './diagnostico.mjs';

/** Las rutas de los tres ficheros que se bajan. */
export const RUTA_BASE = '/src/data/base';
export const RUTA_CATALOGO = '/src/bpmn/seeds';
export const RUTA_DATOS = '/src/data';

/** Los estados de carga de una clave. */
export const ESTADOS_CARGA = Object.freeze({
  NO_CARGADA: 'no-cargada',
  CARGANDO: 'cargando',
  CARGADA: 'cargada',
  FALLIDA: 'fallida',
});

/** clave → promesa viva (la memo). */
const memos = new Map();
/** clave → estado (`cargando` · `cargada` · `fallida`). */
const estados = new Map();
/** clave → el error de la última carga fallida. */
const errores = new Map();

/** Lo último que llegó: la base, el catálogo y el store. */
let baseCargada = null;
let catalogoCargado = null;
let store = null;

/**
 * Memoiza una carga por clave.
 *
 * La promesa se guarda **antes** de que la tarea empiece: dos llamadas
 * simultáneas reciben la misma promesa y hay una sola petición.
 *
 * @param {string} clave la clave de la memo
 * @param {Function} tarea la carga
 * @param {{ origen: string, legible: string }} [quien] cómo se llama a esta
 *   fuente en el registro de fallos («la base», «el catálogo»…)
 */
function memoizar(clave, tarea, quien = {}) {
  if (memos.has(clave)) return memos.get(clave);
  const origen = quien.origen ?? 'fuentes';
  const legible = quien.legible ?? 'los datos';
  let resolver;
  let rechazar;
  const promesa = new Promise((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  memos.set(clave, promesa);
  estados.set(clave, ESTADOS_CARGA.CARGANDO);
  Promise.resolve()
    .then(tarea)
    .then(
      (valor) => {
        estados.set(clave, ESTADOS_CARGA.CARGADA);
        errores.delete(clave);
        resolver(valor);
      },
      (error) => {
        // La carga falló: la memo se borra (el siguiente intento vuelve a
        // pedir) y el error se guarda aparte. La degradación queda
        // registrada con una línea `[atlas]`: el detalle técnico va al
        // registro, no a un paréntesis en pantalla.
        memos.delete(clave);
        estados.set(clave, ESTADOS_CARGA.FALLIDA);
        errores.set(clave, error);
        registrar(
          origen,
          `no se pudo cargar ${legible} (HTTP ${error?.http ?? 0})`,
          { fuente: error?.fuente ?? legible },
          'aviso',
        );
        rechazar(error);
      },
    );
  return promesa;
}

/** La clave real de una carga: se acepta la corta ('base') o la larga. */
function resolverClave(clave) {
  const texto = String(clave ?? '');
  if (memos.has(texto) || estados.has(texto)) return texto;
  for (const guardada of estados.keys()) {
    if (guardada.startsWith(`${texto}:`)) return guardada;
  }
  return texto;
}

/** Baja un fichero JSON y devuelve su contenido. */
async function leerJson(url, nombre) {
  let respuesta;
  try {
    respuesta = await fetch(url, { cache: 'no-cache' });
  } catch {
    throw crearErrorCarga(nombre, 0);
  }
  if (!respuesta.ok) {
    throw crearErrorCarga(nombre, respuesta.status);
  }
  return respuesta.json();
}

/** El error plano del contrato: `No se pudo cargar <fichero> (HTTP <status>).` */
function crearErrorCarga(nombre, http) {
  const error = new Error(`No se pudo cargar ${nombre} (HTTP ${http}).`);
  error.fuente = nombre;
  error.http = http;
  return error;
}

/** El almacenamiento local, si el navegador lo deja. */
function almacenamientoSeguro() {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    const sonda = '__rr_atlas_probe__';
    storage.setItem(sonda, '1');
    storage.removeItem(sonda);
    return storage;
  } catch {
    return null;
  }
}

/**
 * La base compuesta: las once colecciones **y** la empresa.
 *
 * @param {string} [ruta] dónde vive la base
 * @returns {Promise<object>}
 */
export function cargarBase(ruta = RUTA_BASE) {
  const clave = `base:${ruta}`;
  return memoizar(clave, async () => {
    const archivos = await Promise.all(ARCHIVOS_BASE.map(async (archivo) => {
      const datos = await leerJson(`${ruta}/${archivo}`, archivo);
      return [archivo.replace('.json', ''), datos];
    }));
    const crudos = Object.fromEntries(archivos);
    const base = componerBase({
      empresa: crudos.empresa,
      equipo: crudos.equipo,
      clientes: crudos.clientes,
      proyectos: crudos.proyectos,
      procesos: crudos.procesos,
    });
    baseCargada = base;
    // El store tiene un dueño único: este módulo. Se crea una vez, con la
    // base y los cambios locales, y se expone con `obtenerStore()`.
    asegurarStore();
    return base;
  }, { origen: 'base', legible: 'la base' });
}

/**
 * El catálogo de diagramas: los 16 de `src/bpmn/seeds/index.json`.
 *
 * @param {string} [ruta]
 * @returns {Promise<Array>}
 */
export function cargarCatalogo(ruta = RUTA_CATALOGO) {
  const clave = `catalogo:${ruta}`;
  return memoizar(clave, async () => {
    const datos = await leerJson(`${ruta}/index.json`, 'index.json');
    const procesos = Array.isArray(datos?.procesos) ? datos.procesos : [];
    catalogoCargado = procesos;
    return procesos;
  }, { origen: 'catalogo', legible: 'el catálogo de diagramas' });
}

/**
 * El registro de novedades: el array **más reciente primero**.
 *
 * No está en el camino de la búsqueda: lo llama solo la pantalla
 * «Novedades».
 *
 * @param {string} [ruta]
 * @returns {Promise<Array>}
 */
export function cargarAvisos(ruta = RUTA_DATOS) {
  const clave = `avisos:${ruta}`;
  return memoizar(clave, async () => {
    const datos = await leerJson(`${ruta}/avisos.json`, 'avisos.json');
    const avisos = Array.isArray(datos) ? datos : (Array.isArray(datos?.avisos) ? datos.avisos : []);
    // Más reciente primero; los que no tienen fecha se quedan al final.
    return [...avisos].sort((a, b) => {
      const izquierda = String(a?.fecha ?? '');
      const derecha = String(b?.fecha ?? '');
      if (izquierda === derecha) return 0;
      if (!izquierda) return 1;
      if (!derecha) return -1;
      return derecha.localeCompare(izquierda);
    });
  }, { origen: 'avisos', legible: 'el registro de novedades' });
}

/**
 * Una semilla BPMN (el `.bpmn` que se abre).
 *
 * @param {string} archivo el nombre del fichero, p. ej. `ventas.bpmn`
 * @returns {Promise<string>} el XML
 */
export function cargarSemilla(archivo) {
  const nombre = String(archivo ?? '');
  const clave = `semilla:${nombre}`;
  return memoizar(clave, async () => {
    let respuesta;
    try {
      respuesta = await fetch(`${RUTA_CATALOGO}/${nombre}`, { cache: 'no-cache' });
    } catch {
      throw crearErrorCarga(nombre, 0);
    }
    if (!respuesta.ok) {
      throw crearErrorCarga(nombre, respuesta.status);
    }
    return respuesta.text();
  }, { origen: 'semilla', legible: 'la semilla' });
}

/**
 * El estado de carga de una clave.
 *
 * @param {string} clave 'base', 'catalogo', 'avisos' o la clave larga
 *   ('base:/src/data/base')
 * @returns {'no-cargada'|'cargando'|'cargada'|'fallida'}
 */
export function estadoDeCarga(clave) {
  const guardada = resolverClave(clave);
  return estados.get(guardada) ?? ESTADOS_CARGA.NO_CARGADA;
}

/** El error de la última carga fallida de una clave (si lo hay). */
export function errorDeCarga(clave) {
  return errores.get(resolverClave(clave)) ?? null;
}

/** Crea el store una vez (base + cambios locales). */
function asegurarStore() {
  if (store || !baseCargada) return store;
  store = crearStore({ base: baseCargada, storage: almacenamientoSeguro() });
  store.cargar();
  return store;
}

/**
 * El store del Atlas: **uno solo**, el de este módulo.
 *
 * @returns {object|null} `null` si la base no ha llegado.
 */
export function obtenerStore() {
  return asegurarStore();
}

/**
 * Los conteos del Atlas, calculados **en el momento** sobre lo materializado
 * (base + cambios locales) cuando hay store; si no hay store, sobre la base
 * del repo. No se memoizan: el único memoizado es el fichero descargado.
 *
 * Un grupo degradado (sin fuente, incompleta) **deja rastro**: una línea
 * `[atlas]` por grupo, con el nivel que le toca («sin fuente» es un aviso;
 * «fuente incompleta», un error).
 *
 * @returns {object} los cinco grupos de `conteos()`
 */
export function obtenerConteos() {
  const materializado = store ? store.estado().entidades : baseCargada;
  const resultado = conteos({
    mapa: createRRGraph(),
    base: materializado ?? null,
    catalogo: catalogoCargado,
  });
  for (const [grupo, valores] of Object.entries(resultado)) {
    if (!valores?.estado) continue;
    const faltante = valores.faltante ? ` (falta «${valores.faltante}»)` : '';
    registrar(
      'conteos',
      `el grupo «${grupo}» está en ${valores.estado}${faltante}`,
      { grupo, estado: valores.estado, faltante: valores.faltante ?? null },
      nivelParaEstado(valores.estado),
    );
  }
  return resultado;
}

