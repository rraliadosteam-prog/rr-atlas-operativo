/**
 * La pantalla «Novedades» (fase 2 · ítem 77).
 *
 * ## Qué es
 *
 * El registro de novedades vive en `src/data/avisos.json` (ítem 76). Este
 * módulo es la **superficie**: lo pide, lo pinta y lleva la cuenta de lo
 * que la persona todavía no ha visto.
 *
 * ## Por qué el módulo NO importa `src/core/fuentes.mjs` de forma estática
 *
 * `src/core/fuentes.mjs` es uno de los cinco módulos de la búsqueda global,
 * y §4.2 de la especificación pone la condición: **ningún módulo nuevo en
 * el camino de la primera pintura**. Si este módulo lo importara arriba,
 * el navegador bajaría el módulo de fuentes (y con él, el de la base) solo
 * por existir la pantalla. Por eso la importación es **dinámica** (`await
 * import()`) y ocurre **cuando alguien pide el registro**.
 *
 * ## Lo que NO hace
 *
 * · No **inventa** avisos: si el registro no está, la pantalla dice
 *   «no hay novedades que mostrar» y la app **no se rompe**.
 * · No **rellena** huecos ni datos de la empresa: el registro habla de
 *   cambios del Atlas, no de la empresa.
 * · No **escribe** en el registro: solo lo lee y marca lo visto en las
 *   preferencias del navegador (`avisosVistos`, por `id`).
 */

/** Los nueve campos de una entrada, **en el orden** del ítem 76. */
export const CAMPOS_AVISO = Object.freeze([
  'id',
  'version',
  'fecha',
  'titulo',
  'queCambia',
  'archivos',
  'paraRevisar',
  'tocaDatos',
  'cierraHuecos',
]);

/** El texto que sale en pantalla cuando no hay nada que mostrar. */
export const TEXTO_SIN_NOVEDADES = 'No hay novedades que mostrar.';

/** La forma de un `id`: `<AAAA-MM-DD>-<n>` (el ítem 76). */
export const FORMA_ID = /^\d{4}-\d{2}-\d{2}-\d+$/;

/**
 * La fecha en pantalla: «04/11/2026» (§11: en pantalla las fechas van en
 * `DD/MM/AAAA`).
 *
 * @param {string} fecha `AAAA-MM-DD`
 * @returns {string} la fecha en corto, o el texto tal cual si no la entiende
 */
export function fechaCorta(fecha) {
  const texto = String(fecha ?? '').trim();
  const partes = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!partes) return texto;
  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

/**
 * Valida el formato del registro (los nueve campos, **en orden**, y los
 * `id` únicos). Es el mismo formato que comprueba la puerta
 * `verificar:avisos` (ítem 78): el script de fuera del repo (A8) consume
 * este formato, así que si la puerta lo valida, el script siempre se puede
 * rehacer.
 *
 * @param {unknown} avisos el contenido del fichero
 * @returns {{ok: boolean, errores: string[]}}
 */
export function validarRegistro(avisos) {
  const errores = [];
  if (!Array.isArray(avisos)) {
    return { ok: false, errores: ['el registro no es una lista'] };
  }
  const vistos = new Set();
  avisos.forEach((aviso, indice) => {
    const donde = `la entrada ${indice + 1}`;
    if (!aviso || typeof aviso !== 'object' || Array.isArray(aviso)) {
      errores.push(`${donde} no es un objeto`);
      return;
    }
    const claves = Object.keys(aviso);
    const esperados = CAMPOS_AVISO.join(',');
    if (claves.join(',') !== esperados) {
      errores.push(`${donde} no tiene los nueve campos en orden (tiene: ${claves.join(', ') || 'nada'})`);
    }
    const id = String(aviso.id ?? '');
    if (!FORMA_ID.test(id)) errores.push(`${donde} tiene un id que no es «<AAAA-MM-DD>-<n>»: «${id}»`);
    if (vistos.has(id)) errores.push(`${donde} repite el id «${id}»`);
    vistos.add(id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(aviso.fecha ?? ''))) {
      errores.push(`${donde} («${id}») no tiene fecha «AAAA-MM-DD»`);
    }
    if (!String(aviso.titulo ?? '').trim()) errores.push(`${donde} («${id}») no tiene título`);
    if (!Array.isArray(aviso.archivos)) errores.push(`${donde} («${id}») no tiene la lista de archivos`);
    if (typeof aviso.tocaDatos !== 'boolean') errores.push(`${donde} («${id}») no dice si toca datos`);
    if (typeof aviso.cierraHuecos !== 'boolean') errores.push(`${donde} («${id}») no dice si cierra huecos`);
  });
  return { ok: errores.length === 0, errores };
}

/**
 * Los avisos que la persona **todavía no ha visto** (por `id`).
 *
 * @param {Array} avisos
 * @param {Array<string>} vistos la lista `avisosVistos` de las preferencias
 * @returns {Array}
 */
export function avisosNuevos(avisos, vistos = []) {
  const lista = Array.isArray(vistos) ? vistos : [];
  return (Array.isArray(avisos) ? avisos : []).filter((aviso) => !lista.includes(String(aviso?.id ?? '')));
}

/**
 * Cuántos avisos quedan sin ver (lo que enseña el contador del botón).
 *
 * @param {Array} avisos
 * @param {Array<string>} vistos
 * @returns {number}
 */
export function contarNuevos(avisos, vistos = []) {
  return avisosNuevos(avisos, vistos).length;
}

/**
 * El cargador por defecto: el módulo de fuentes (ítem 84).
 *
 * La importación es **dinámica** a propósito (ver la cabecera de este
 * fichero): el módulo de fuentes no puede entrar en el camino de la primera
 * pintura.
 *
 * @returns {Promise<Array>}
 */
async function cargarPorDefecto() {
  const { cargarAvisos } = await import('../core/fuentes.mjs');
  return cargarAvisos();
}

/**
 * El registro, **más reciente primero** (el array del fichero va en orden
 * cronológico: el más antiguo primero; la app los muestra al revés).
 *
 * @param {Array} avisos
 * @returns {Array}
 */
export function masRecientesPrimero(avisos) {
  return [...(Array.isArray(avisos) ? avisos : [])].sort((uno, otro) => {
    const izquierda = String(uno?.fecha ?? '');
    const derecha = String(otro?.fecha ?? '');
    if (izquierda === derecha) return 0;
    if (!izquierda) return 1;
    if (!derecha) return -1;
    return derecha.localeCompare(izquierda);
  });
}

/**
 * Lee el registro. **No lanza**: si el fichero no se puede leer, devuelve
 * la lista vacía y el error aparte (la pantalla dice «no hay novedades que
 * mostrar» y la app sigue).
 *
 * @param {object} [opciones]
 * @param {() => Promise<Array>} [opciones.cargar] el cargador (para las pruebas)
 * @returns {Promise<{avisos: Array, error: Error|null}>}
 */
export async function leerAvisos({ cargar = cargarPorDefecto } = {}) {
  try {
    const avisos = await cargar();
    return { avisos: masRecientesPrimero(avisos), error: null };
  } catch (error) {
    return { avisos: [], error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * La superficie de «Novedades»: el botón (con su contador), el diálogo y la
 * lista.
 *
 * @param {object} opciones
 * @param {Element} [opciones.boton] el botón de la barra (`data-action="avisos"`)
 * @param {Element} [opciones.dialogo] el diálogo (`data-avisos-dialog`)
 * @param {Element} [opciones.lista] la lista (`data-avisos-lista`)
 * @param {Element} [opciones.vacio] el texto de «no hay novedades» (`data-avisos-vacio`)
 * @param {Element} [opciones.contador] el contador del botón (`data-avisos-contador`)
 * @param {(texto: string) => void} [opciones.avisar] el aviso en pantalla
 * @param {() => Array<string>} [opciones.vistos] los ids ya vistos
 * @param {(id: string) => void} [opciones.marcarVisto] marca un aviso como visto
 * @param {() => Promise<Array>} [opciones.cargar] el cargador (para las pruebas)
 * @returns {{abrir: () => Promise<boolean>, refrescarContador: () => Promise<number>}}
 *
 * El **clic** en el botón lo engancha quien lo muestra (el shell), no este
 * módulo: así el botón responde desde el primer instante, aunque el módulo
 * todavía se esté cargando.
 */
export function crearAvisos({
  boton = null,
  dialogo = null,
  lista = null,
  vacio = null,
  contador = null,
  avisar = () => {},
  vistos = () => [],
  marcarVisto = () => {},
  cargar = cargarPorDefecto,
} = {}) {
  /** El registro ya leído (no se vuelve a pedir). */
  let registro = null;

  /** El nombre accesible del botón (para poder anunciar el contador). */
  const etiquetaBase = boton?.getAttribute('aria-label') ?? '';

  /** Pinta el contador del botón: lo nuevo que la persona no ha visto. */
  function pintarContador(numero) {
    if (!contador) return;
    const total = Number.isFinite(numero) ? numero : 0;
    contador.textContent = String(total);
    contador.hidden = total <= 0;
    if (boton) {
      // El número se **anuncia**: el nombre del botón dice cuántas hay sin
      // ver (el contador visible es pequeño y a veces se solapa).
      // `aria-expanded` **no** se usa aquí: ese atributo es del diálogo (si
      // está abierto o no), no de «cuánto hay sin leer».
      if (etiquetaBase) {
        boton.setAttribute('aria-label', total > 0 ? `${etiquetaBase} (${total} sin ver)` : etiquetaBase);
      }
    }
  }

  /** Pinta un aviso en la lista. */
  function pintarAviso(aviso) {
    if (!lista) return;
    const item = document.createElement('li');
    item.className = 'novedades__aviso';

    const cabecera = document.createElement('div');
    cabecera.className = 'novedades__cabecera';
    const titulo = document.createElement('h3');
    titulo.className = 'novedades__titulo';
    titulo.textContent = String(aviso?.titulo ?? '');
    const meta = document.createElement('p');
    meta.className = 'novedades__meta';
    const partes = [fechaCorta(aviso?.fecha)];
    if (aviso?.version) partes.push(`versión ${aviso.version}`);
    meta.textContent = partes.filter(Boolean).join(' · ');
    cabecera.append(titulo, meta);
    item.append(cabecera);

    const queCambia = document.createElement('p');
    queCambia.className = 'novedades__texto';
    queCambia.textContent = String(aviso?.queCambia ?? '');
    item.append(queCambia);

    const paraRevisar = document.createElement('p');
    paraRevisar.className = 'novedades__texto novedades__texto--revisar';
    paraRevisar.textContent = `Para revisar: ${String(aviso?.paraRevisar ?? '')}`;
    item.append(paraRevisar);

    const archivos = Array.isArray(aviso?.archivos) ? aviso.archivos : [];
    if (archivos.length) {
      const detalles = document.createElement('details');
      detalles.className = 'novedades__archivos';
      const resumen = document.createElement('summary');
      resumen.textContent = `Archivos que cambió (${archivos.length})`;
      const listado = document.createElement('ul');
      listado.className = 'novedades__archivos-lista';
      for (const archivo of archivos) {
        const linea = document.createElement('li');
        linea.textContent = String(archivo);
        listado.append(linea);
      }
      detalles.append(resumen, listado);
      item.append(detalles);
    }

    lista.append(item);
  }

  /** Pinta la lista y el estado vacío. */
  function pintarLista(avisos) {
    if (lista) lista.replaceChildren();
    const hay = Array.isArray(avisos) && avisos.length > 0;
    if (vacio) vacio.hidden = hay;
    for (const aviso of avisos ?? []) pintarAviso(aviso);
  }

  /**
   * Abre la pantalla.
   *
   * @returns {Promise<boolean>} si el diálogo se pudo abrir
   */
  async function abrir() {
    const { avisos, error } = await leerAvisos({ cargar });
    registro = avisos;
    if (error) {
      // No se rompe: se dice y se sigue. El registro se deja en `null` para
      // que el **próximo** intento lo vuelva a pedir (si no, el contador se
      // quedaría en cero para toda la sesión).
      registro = null;
      pintarLista([]);
      if (vacio) vacio.textContent = TEXTO_SIN_NOVEDADES;
      avisar('No se pudo leer el registro de novedades.');
    } else {
      pintarLista(avisos);
    }
    pintarContador(contarNuevos(avisos, vistos()));
    if (dialogo && !dialogo.open) {
      try {
        dialogo.showModal();
        if (boton) boton.setAttribute('aria-expanded', 'true');
      } catch {
        return false;
      }
    }
    // Lo que se ve, ya está visto: el contador baja a cero.
    for (const aviso of avisos) marcarVisto(String(aviso?.id ?? ''));
    pintarContador(contarNuevos(avisos, vistos()));
    return true;
  }

  /**
   * Actualiza el contador del botón **sin** abrir nada.
   *
   * @returns {Promise<number>} cuántas novedades quedan sin ver
   */
  async function refrescarContador() {
    if (registro === null) {
      const { avisos, error } = await leerAvisos({ cargar });
      if (error) {
        pintarContador(0);
        return 0;
      }
      registro = avisos;
    }
    const total = contarNuevos(registro, vistos());
    pintarContador(total);
    return total;
  }

  if (dialogo) {
    const cerrar = dialogo.querySelector('[data-avisos-cerrar]');
    if (cerrar) cerrar.addEventListener('click', () => dialogo.close());
    // Al cerrarse, el botón vuelve a su estado (`aria-expanded` es del
    // diálogo: abierto o cerrado; lo que queda sin ver va en el nombre).
    dialogo.addEventListener('close', () => { if (boton) boton.setAttribute('aria-expanded', 'false'); });
  }

  return { abrir, refrescarContador };
}
