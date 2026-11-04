// Vista Datos del Atlas: el store v5 conectado a la app.
// Ruta: #/datos
//
// Qué hace (mega prompt §2, vista «Datos»):
//   - Muestra la versión del esquema y el resumen de lo que hay en el Atlas.
//   - Exporta todo el modelo a un JSON versionado.
//   - Importa un JSON: valida, muestra el diff y pide confirmación antes de
//     sobrescribir.
//   - «Restaurar base» descarta los cambios locales (con confirmación).
//   - Muestra el historial de cambios y el resultado del validador.
//
// Nada de esto inventa datos: la base es la de `src/data/base/*.json` y cada
// registro lleva su fuente y su corte. El validador rechaza los campos
// prohibidos (salario, cédula, cuenta, token, password).

import { ORIGEN_DATOS } from '../core/store.mjs';
import { COLECCIONES, SCHEMA_VERSION, diff, importar } from '../core/model.mjs';
import { PENDIENTES, agruparPendientes, lineaPendiente } from '../data/pendientes.mjs';
import { confirmar } from './confirmar.mjs';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (caracter) => ESCAPES[caracter]);

export const TITULOS_COLECCION = Object.freeze({
  area: 'Áreas',
  rol: 'Roles',
  persona: 'Personas',
  lineaNegocio: 'Líneas de negocio',
  proyecto: 'Proyectos',
  cliente: 'Clientes',
  sistema: 'Sistemas',
  proceso: 'Procesos',
  paso: 'Pasos',
  fragmento: 'Fragmentos',
  tarea: 'Tareas del plan',
});

const TIPOS_DIFF = {
  nuevo: 'entra',
  cambiado: 'se toca',
  quitado: 'sale',
};

/** Conteo por colección de lo que hay materializado (base + cambios). */
export function resumenColecciones(entidades = {}) {
  return COLECCIONES.map((coleccion) => ({
    coleccion,
    titulo: TITULOS_COLECCION[coleccion] ?? coleccion,
    total: (entidades[coleccion] ?? []).length,
  }));
}

/** El diff del modelo como lista legible: qué entra, qué sale y qué se toca. */
export function describirDiff(cambios = []) {
  return cambios.map((cambio) => ({
    coleccion: cambio.coleccion,
    titulo: TITULOS_COLECCION[cambio.coleccion] ?? cambio.coleccion,
    id: cambio.id,
    tipo: cambio.tipo,
    etiqueta: TIPOS_DIFF[cambio.tipo] ?? cambio.tipo,
    campos: Array.isArray(cambio.campos) ? cambio.campos : [],
  }));
}

/**
 * Los quince números del Atlas, con su nombre en llano.
 *
 * Los números **no** se escriben aquí: los calcula `conteos()` (ítem 21) y
 * aquí solo está **cómo se llama a cada uno**. El orden es el de la
 * pantalla.
 */
export const NUMEROS_DEL_ATLAS = Object.freeze([
  ['mapa', 'nodos', 'cuadros del mapa'],
  ['mapa', 'procesos', 'procesos del mapa'],
  ['base', 'areas', 'áreas'],
  ['base', 'lineas', 'líneas de negocio'],
  ['base', 'clientes', 'clientes'],
  ['base', 'roles', 'roles'],
  ['base', 'personas', 'personas'],
  ['base', 'proyectos', 'proyectos'],
  ['base', 'sistemas', 'sistemas'],
  ['base', 'procesos', 'procesos de la base'],
  ['catalogo', 'diagramas', 'diagramas'],
  ['pendientes', 'huecos', 'puntos por confirmar'],
  ['carriles', 'nombresCarril', 'nombres de carril'],
  ['carriles', 'carrilesSinRol', 'columnas del diagrama sin un responsable con nombre'],
  ['carriles', 'anotacionesLectura', 'bloques con un tema dentro del diagrama'],
]);

/**
 * Los quince números, listos para pintar: cada uno con su valor (o `null`,
 * que es «no se sabe», **nunca** 0) y, si su grupo está degradado, el
 * motivo.
 *
 * @param {object} conteos el resultado de `conteos()`
 * @returns {Array<{clave: string, grupo: string, titulo: string, valor: number|null, estado: string|null}>}
 */
export function resumenNumeros(conteos = {}) {
  return NUMEROS_DEL_ATLAS.map(([grupo, clave, titulo]) => {
    const bloque = conteos[grupo] ?? {};
    return {
      grupo,
      clave: `${grupo}.${clave}`,
      titulo,
      valor: typeof bloque[clave] === 'number' ? bloque[clave] : null,
      estado: bloque.estado ?? null,
      faltante: bloque.faltante ?? null,
    };
  });
}

/**
 * Los nombres de carril de la base, con el proceso que los nombra.
 *
 * Un nombre **no** tiene fecha propia: muestra el `corte` del proceso que
 * lo nombra (la más reciente, si aparece en varios). **No se inventa
 * ninguna fecha de revisión.**
 *
 * @param {Array<object>} procesos
 * @returns {Array<{nombre: string, total: number, fuente: string, corte: string, proceso: string, ruta: string|null}>}
 */
export function resumirCarriles(procesos = [], { prefijoAnotacion = 'Equipo RR · ' } = {}) {
  const porNombre = new Map();
  for (const proceso of procesos) {
    const lista = Array.isArray(proceso?.carrilPendientes) ? proceso.carrilPendientes : [];
    for (const nombre of lista) {
      const texto = String(nombre ?? '').trim();
      if (!texto) continue;
      if (!porNombre.has(texto)) porNombre.set(texto, []);
      porNombre.get(texto).push(proceso);
    }
  }
  return [...porNombre.entries()].map(([nombre, nombradores]) => {
    const conCorte = [...nombradores].sort((uno, otro) => (
      String(otro?.corte ?? '').localeCompare(String(uno?.corte ?? ''))
    ));
    const primero = conCorte[0] ?? nombradores[0] ?? null;
    const semilla = String(primero?.semilla ?? '');
    return {
      nombre,
      // El criterio técnico **no** se escribe en pantalla: solo sirve para
      // separar los dos grupos (columna sin responsable / bloque con un
      // tema dentro del diagrama).
      grupo: nombre.startsWith(prefijoAnotacion) ? 'bloque' : 'columna',
      total: nombradores.length,
      fuente: String(primero?.fuente ?? ''),
      corte: String(primero?.corte ?? ''),
      proceso: String(primero?.id ?? ''),
      procesoNombre: String(primero?.nombre ?? ''),
      ruta: semilla ? `#/bpmn/${encodeURIComponent(semilla.replace(/\.bpmn$/, ''))}` : null,
    };
  });
}

/**
 * Los dos módulos de texto (`src/core/texto.mjs` y
 * `src/data/nombres-fuente.mjs`) se cargan con `await import()`: **ningún
 * módulo nuevo en el camino de la primera pintura** (§4.2). La vista Datos
 * está en ese camino (la carga el shell), así que no puede importarlos de
 * forma estática.
 */
let moduloTexto = null;
let moduloFuentes = null;

/** Carga (una sola vez) los módulos de texto. */
export async function cargarModulosDeTexto() {
  if (moduloTexto && moduloFuentes) return { texto: moduloTexto, fuentes: moduloFuentes };
  const [texto, fuentes] = await Promise.all([
    import('../core/texto.mjs'),
    import('../data/nombres-fuente.mjs'),
  ]);
  moduloTexto = texto;
  moduloFuentes = fuentes;
  return { texto, fuentes };
}

/** El texto de la fuente de un registro, con su nombre humano (ítem 95). */
export function textoDeFuenteHumana(fuente) {
  const valor = String(fuente ?? '').trim();
  if (!valor) return 'sin confirmar';
  if (!moduloFuentes) return valor;
  return moduloFuentes.nombreDeFuente(valor).nombre || valor;
}

/** El texto del corte de un registro: «Verificado hasta: 26/09/2026». */
export function textoDeCorteHumano(corte) {
  const valor = String(corte ?? '').trim();
  if (!valor) return 'Verificado hasta: —';
  if (!moduloTexto) return `Verificado hasta: ${valor}`;
  return `Verificado hasta: ${moduloTexto.fechaCorta(valor)}`;
}

/** Fuentes y cortes que aparecen en el Atlas (para auditar de dónde sale todo). */
export function resumirFuentes(entidades = {}) {
  const mapa = new Map();
  for (const coleccion of COLECCIONES) {
    for (const registro of entidades[coleccion] ?? []) {
      const fuente = String(registro.fuente ?? '').trim() || 'sin confirmar';
      const corte = String(registro.corte ?? '').trim() || 'sin confirmar';
      const clave = `${fuente} · ${corte}`;
      const actual = mapa.get(clave) ?? { fuente, corte, registros: 0, colecciones: new Set() };
      actual.registros += 1;
      actual.colecciones.add(coleccion);
      mapa.set(clave, actual);
    }
  }
  return [...mapa.values()]
    .map((item) => ({ ...item, colecciones: [...item.colecciones] }))
    .sort((a, b) => b.registros - a.registros);
}

/**
 * Los huecos «sin confirmar» que el Atlas deja a la vista (mega prompt §10).
 * Se agrupan por tipo para que se lean de un vistazo y cada hueco dice de
 * dónde sale y hasta qué corte.
 */
export function resumirPendientes(pendientes = PENDIENTES) {
  return agruparPendientes(pendientes).map((grupo) => ({
    tipo: grupo.tipo,
    titulo: grupo.titulo,
    total: grupo.pendientes.length,
    pendientes: grupo.pendientes.map((pendiente) => ({
      id: pendiente.id,
      titulo: pendiente.titulo,
      detalle: pendiente.detalle,
      fuente: pendiente.fuente,
      corte: pendiente.corte,
      linea: lineaPendiente(pendiente),
    })),
  }));
}

/** Texto corto de un cambio, para las listas de la vista. */
export function textoCambio(cambio) {
  const campos = cambio.campos?.length ? ` · ${cambio.campos.join(', ')}` : '';
  return `${cambio.etiqueta}: ${cambio.titulo} · ${cambio.id}${campos}`;
}

/**
 * La base se baja por `fetch` (no como módulos JSON) para que la app no
 * dependa del soporte de módulos JSON del navegador: si la base no carga, solo
 * se cae la vista Datos y el resto del Atlas sigue vivo.
 *
 * El `fetch` **no** lo hace esta vista: lo hace `src/core/fuentes.mjs`, que es
 * el único módulo del Atlas que baja datos y el único que memoriza (fase 2 ·
 * ítem 84). Aquí solo se **pide**.
 */
async function pedirBase() {
  // `src/core/fuentes.mjs` se carga con `await import()`: **ningún módulo
  // nuevo en el camino de la primera pintura** del mapa (fase 2 · §4.2).
  const { cargarBase, obtenerStore } = await import('../core/fuentes.mjs');
  await cargarBase();
  return obtenerStore();
}

export function createDatosView({ root, shell, notify, pedirIndice } = {}) {
  let store = null;
  let cargando = null;
  /** Los cinco grupos de `conteos()` (los quince números). */
  let conteos = null;
  /** La regla de los carriles, en llano (6 + 6). */
  let reglaCarriles = '';
  /** La frase que explica por qué 49, 45 y 16 son tres listas distintas. */
  let explicacion = '';
  /**
   * El prefijo que marca un **bloque con un tema dentro del diagrama**
   * (ítem 21). Vive en el módulo de conteos: aquí solo se usa para separar
   * los dos grupos de la pantalla (el criterio no se escribe).
   */
  let prefijoAnotacion = 'Equipo RR · ';

  const resumen = $('[data-datos-resumen]', root);
  const listaDiff = $('[data-datos-diff]', root);
  const confirmacion = $('[data-datos-confirmacion]', root);
  const cuerpoConfirmacion = $('[data-datos-confirmacion-cuerpo]', root);
  const validacion = $('[data-datos-validacion]', root);
  const historial = $('[data-datos-historial]', root);
  const fuentes = $('[data-datos-fuentes]', root);
  const pendientes = $('[data-datos-pendientes]', root);
  const sinDocumentar = $('[data-datos-sin-documentar]', root);
  const explicacionConteos = $('[data-datos-explicacion]', root);
  const version = $('[data-datos-version]', root);
  const entradaArchivo = $('[data-datos-archivo]', root);

  let visible = false;
  let paquetePendiente = null;

  const avisar = (mensaje) => {
    if (typeof notify === 'function') notify(mensaje);
  };

  /**
   * El resumen: los **quince** números, **calculados** (nunca escritos a
   * mano) y, debajo, la línea que explica por qué 49, 45 y 16 son tres
   * listas distintas.
   */
  function renderResumen() {
    if (!resumen) return;
    const numeros = resumenNumeros(conteos ?? {});
    resumen.innerHTML = numeros
      .map((numero) => {
        const valor = numero.valor === null ? '—' : String(numero.valor);
        const estado = numero.estado ? ` <span class="datos__estado">${esc(numero.estado)}</span>` : '';
        return `<li class="datos__item"><span class="datos__etiqueta">${esc(numero.titulo)}</span><strong class="datos__cifra">${valor}</strong>${estado}</li>`;
      })
      .join('');
    if (explicacionConteos) explicacionConteos.textContent = explicacion;
  }

  function renderDiff(cambios) {
    if (!listaDiff) return;
    const descritos = describirDiff(cambios);
    // La pantalla dice cuál de las dos versiones está viendo (fase 2 · ítem 90),
    // con las palabras del vocabulario de la fase 2.
    const origen = store?.origenDatos?.() === 'equipo' ? ORIGEN_DATOS.equipo : ORIGEN_DATOS.servidor;
    if (!descritos.length) {
      listaDiff.innerHTML = `<p class="datos__vacio">No hay cambios locales: estás viendo ${origen}.</p>`;
      return;
    }
    listaDiff.innerHTML = `<p class="datos__vacio">Estás viendo ${origen}: ${descritos.length} cambio(s) sobre ${ORIGEN_DATOS.servidor}.</p><ul class="datos__lista">${descritos
      .map((cambio) => `<li class="datos__linea"><span class="datos__tipo" data-tipo="${esc(cambio.tipo)}">${esc(cambio.etiqueta)}</span> ${esc(textoCambio(cambio))}</li>`)
      .join('')}</ul>`;
  }

  function renderValidacion(reporte) {
    if (!validacion) return;
    if (reporte.ok) {
      validacion.innerHTML = '<p class="datos__ok">El modelo pasa el validador: sin campos prohibidos y con fuente y corte en toda entidad.</p>';
      return;
    }
    validacion.innerHTML = `<p class="datos__mal">El modelo tiene ${reporte.errores.length} problema(s):</p><ul class="datos__lista">${reporte.errores
      .map((error) => `<li class="datos__linea">${esc(error.ruta)} · ${esc(error.mensaje)}</li>`)
      .join('')}</ul>`;
  }

  function renderHistorial(cuantos) {
    if (!historial) return;
    if (!cuantos?.length) {
      historial.innerHTML = '<p class="datos__vacio">Todavía no hay instantáneas en el historial.</p>';
      return;
    }
    historial.innerHTML = `<ul class="datos__lista">${[...cuantos]
      .reverse()
      .slice(0, 20)
      .map((entrada) => `<li class="datos__linea"><span class="datos__tipo">${esc(entrada.motivo ?? 'cambio')}</span> ${esc(entrada.en ?? '')}</li>`)
      .join('')}</ul>`;
  }

  function renderFuentes(entidades) {
    if (!fuentes) return;
    const resumenFuentes = resumirFuentes(entidades);
    fuentes.innerHTML = `<ul class="datos__lista">${resumenFuentes
      .map((item) => `<li class="datos__linea"><strong>${esc(item.fuente)}</strong> · corte ${esc(item.corte)} · ${item.registros} registro(s)</li>`)
      .join('')}</ul>`;
  }

  function renderPendientes() {
    if (!pendientes) return;
    const grupos = resumirPendientes();
    const total = grupos.reduce((suma, grupo) => suma + grupo.total, 0);
    const carriles = resumirCarriles(store?.estado()?.entidades?.proceso ?? [], { prefijoAnotacion });
    // La regla de los 6 + 6 sale de `conteos()`: si todavia no se sabe, **no
    // se escribe** (un numero que no se sabe nunca es 0 - D5).
    const regla = reglaCarriles;
    pendientes.innerHTML = [
      `<p class="datos__intro">Hay ${total} cosas que RR todavía no ha dicho. El Atlas las enseña en vez de inventarlas: cada una dice de dónde sale y hasta qué fecha se comprobó.</p>`,
      `<p class="datos-pendientes__cifra"><strong>${total} puntos por confirmar</strong>${regla ? ` · <em>${esc(regla)}</em>` : ''}</p>`,
      ...grupos.map((grupo) => [
        `<section class="datos-pendientes__grupo">`,
        `<h3 class="datos-pendientes__titulo">${esc(grupo.titulo)}<span>${grupo.total}</span></h3>`,
        '<ul class="datos__lista">',
        ...grupo.pendientes.map((hueco) => [
          `<li class="datos__linea">`,
          `<strong>${esc(hueco.titulo)}</strong>`,
          `<span class="datos__detalle">${esc(hueco.detalle)}</span>`,
          `<span class="datos__fuente">Fuente: ${esc(textoDeFuenteHumana(hueco.fuente))}</span>`,
          `<span class="datos__corte">${esc(textoDeCorteHumano(hueco.corte))}</span>`,
          '<span class="datos__estado">sin confirmar</span>',
          '</li>',
        ].join('')),
        '</ul>',
        '</section>',
      ].join('')),
      `<section class="datos-pendientes__grupo">`,
      `<h3 class="datos-pendientes__titulo">Nombres de carril<span>${carriles.length}</span></h3>`,
      ...[
        ['columna', 'Columnas del diagrama sin un responsable con nombre'],
        ['bloque', 'Bloques con un tema dentro del diagrama'],
      ].map(([grupo, titulo]) => {
        const lista = carriles.filter((carril) => carril.grupo === grupo);
        if (!lista.length) return '';
        return [
          `<h4 class="datos-pendientes__subtitulo">${esc(titulo)}<span>${lista.length}</span></h4>`,
          '<ul class="datos__lista">',
          ...lista.map((carril) => [
            `<li class="datos__linea">`,
            `<strong>${esc(carril.nombre)}</strong>`,
            `<span class="datos__detalle">Lo nombra ${esc(carril.procesoNombre || 'el proceso')}</span>`,
            `<span class="datos__fuente">Fuente: ${esc(textoDeFuenteHumana(carril.fuente))}</span>`,
            `<span class="datos__corte">${esc(textoDeCorteHumano(carril.corte))}</span>`,
            '<span class="datos__estado">sin confirmar</span>',
            carril.ruta ? `<a class="datos__enlace" href="${esc(carril.ruta)}">Ver el diagrama</a>` : '',
            '</li>',
          ].join('')),
          '</ul>',
        ].join('');
      }).join(''),
      '</section>',
    ].join('');
  }

  /**
   * Lo que **no** tiene documento (decisión 2A del dueño · D18): las 136
   * fichas (los 120 cuadros del mapa y los 16 diagramas). Van **aparte** de
   * los 21 «sin confirmar» y, debajo, una línea que lo explica.
   *
   * @param {Array<object>} entradas las fichas sin fuente ni corte
   * @param {(tipo: string) => string} [tituloDeTipo] el vocabulario de los
   *   grupos (lo tiene el módulo del índice: §11 es la fuente única)
   */
  function renderSinDocumentar(entradas = [], tituloDeTipo = (tipo) => tipo) {
    if (!sinDocumentar) return;
    if (!entradas.length) {
      sinDocumentar.innerHTML = '<p class="datos__vacio">Cargando lo que no tiene documento…</p>';
      return;
    }
    const porTipo = new Map();
    for (const entrada of entradas) {
      const lista = porTipo.get(entrada.tipo) ?? [];
      lista.push(entrada);
      porTipo.set(entrada.tipo, lista);
    }
    sinDocumentar.innerHTML = [
      `<p class="datos__intro"><strong>${entradas.length} fichas</strong> no tienen un documento de RR del que copiarse: los cuadros del mapa y los diagramas.</p>`,
      ...[...porTipo.entries()].map(([tipo, lista]) => [
        `<section class="datos-pendientes__grupo">`,
        `<h3 class="datos-pendientes__titulo">${esc(tituloDeTipo(tipo))}<span>${lista.length}</span></h3>`,
        '<ul class="datos__lista">',
        ...lista.map((entrada) => [
          `<li class="datos__linea">`,
          `<strong>${esc(entrada.titulo)}</strong>`,
          entrada.ruta ? `<a class="datos__enlace" href="${esc(entrada.ruta)}">Ver</a>` : '',
          '</li>',
        ].join('')),
        '</ul>',
        '</section>',
      ].join('')),
      '<p class="datos__nota">Esta parte todavía no tiene un documento de RR del que copiarse. No la inventamos.</p>',
    ].join('');
  }

  function render() {
    renderPendientes();
    renderResumen();
    if (!store) {
      return;
    }
    const estado = store.estado();
    if (version) version.textContent = `Esquema v${SCHEMA_VERSION}`;
    renderDiff(estado.diff);
    renderValidacion(store.validar());
    renderHistorial(estado.historial);
    renderFuentes(estado.entidades);
  }

  /**
   * Pide los quince números (ítem 21) al módulo que tiene los datos.
   *
   * El módulo de fuentes y el de conteos se cargan con `await import()`:
   * **ningún módulo nuevo en el camino de la primera pintura** (§4.2).
   */
  async function pedirConteos() {
    const [{ obtenerConteos, cargarCatalogo }, { reglaDeCarriles: regla, explicarConteos: explicar, PREFIJO_ANOTACION_LECTURA: prefijo }] = await Promise.all([
      import('../core/fuentes.mjs'),
      import('../core/conteos.mjs'),
    ]);
    // El catálogo de diagramas hace falta para el número 16: se pide una
    // sola vez (el módulo de fuentes memoriza el fichero).
    try {
      await cargarCatalogo();
    } catch {
      /* el conteo del catálogo queda en «sin fuente»: no se inventa */
    }
    conteos = obtenerConteos();
    reglaCarriles = regla(conteos?.carriles ?? {});
    prefijoAnotacion = prefijo;
    explicacion = explicar();
    render();
  }

  store?.suscribir(() => render());

  /**
   * Pide el store al módulo que lo tiene (fase 2 · ítem 90): el store tiene
   * un dueño único y lo que la vista memoriza es la **instancia**, no la base.
   */
  async function asegurarStore() {
    if (store) return store;
    if (!cargando) {
      cargando = (async () => {
        const nuevo = await pedirBase();
        if (!nuevo) throw new Error('La base del Atlas no está cargada.');
        nuevo.suscribir(() => render());
        store = nuevo;
        return store;
      })().catch((error) => {
        cargando = null;
        avisar(`No se pudo cargar la base del Atlas: ${error?.message ?? 'error desconocido'}.`);
        throw error;
      });
    }
    return cargando;
  }

  function descargar(nombre, contenido) {
    const blob = new Blob([contenido], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  async function exportar() {
    const actual = await asegurarStore();
    const paquete = actual.exportar();
    descargar(`rr-atlas-v${SCHEMA_VERSION}.json`, `${JSON.stringify(paquete, null, 2)}\n`);
    avisar('Se exportó el modelo completo del Atlas.');
  }

  function mostrarConfirmacion(paquete, diffPaquete) {
    if (!confirmacion) return;
    const descritos = describirDiff(diffPaquete);
    const resumen = descritos.length
      ? descritos.map((cambio) => `<li class="datos__linea">${esc(textoCambio(cambio))}</li>`).join('')
      : '<li class="datos__linea">El archivo no trae cambios sobre la base.</li>';
    if (cuerpoConfirmacion) {
      cuerpoConfirmacion.innerHTML = `<p>El archivo trae <strong>${descritos.length}</strong> cambio(s) sobre la base. Importarlo reemplaza los cambios locales actuales.</p><ul class="datos__lista">${resumen}</ul>`;
    }
    confirmacion.hidden = false;
    confirmacion.scrollIntoView({ block: 'nearest' });
  }

  async function importarArchivo(archivo) {
    if (!archivo) return;
    try {
      const texto = await archivo.text();
      const paquete = JSON.parse(texto);
      const modeloImportado = importar(paquete);
      paquetePendiente = paquete;
      mostrarConfirmacion(paquete, diff(modeloImportado));
    } catch (error) {
      paquetePendiente = null;
      if (confirmacion) confirmacion.hidden = true;
      avisar(`No se pudo leer el archivo: ${error?.message ?? 'formato no válido'}.`);
    }
  }

  async function confirmarImportacion() {
    if (!paquetePendiente) return;
    try {
      const actual = await asegurarStore();
      const resumen = actual.importar(paquetePendiente);
      paquetePendiente = null;
      if (confirmacion) confirmacion.hidden = true;
      avisar(`Importación lista: ${resumen.length} cambio(s) sobre la base.`);
    } catch (error) {
      avisar(`No se pudo importar: ${error?.message ?? 'el archivo no es válido'}.`);
    }
  }

  function cancelarImportacion() {
    paquetePendiente = null;
    if (confirmacion) confirmacion.hidden = true;
  }

  async function restaurarBase() {
    const actual = await asegurarStore();
    // P1.6 · un solo <dialog> de confirmación en toda la app (ítem 8a).
    const restaurada = await confirmar({
      titulo: 'Restaurar la base del repo',
      cuerpo: '¿Restaurar la base del repo? Se pierden los cambios locales de este equipo.',
      aceptar: 'Restaurar la base',
      cancelar: 'Cancelar',
    });
    if (!restaurada) return;
    actual.restaurarBase();
    avisar('Se restauró la base del repo.');
  }

  async function validarAhora() {
    const actual = await asegurarStore();
    const reporte = actual.validar();
    renderValidacion(reporte);
    avisar(reporte.ok ? 'El modelo pasa el validador.' : `El modelo tiene ${reporte.errores.length} problema(s).`);
  }

  function enlazarAcciones() {
    const acciones = {
      exportar: exportar,
      importar: () => entradaArchivo?.click(),
      restaurar: restaurarBase,
      validar: validarAhora,
      confirmar: confirmarImportacion,
      cancelar: cancelarImportacion,
    };
    for (const boton of $$('[data-datos-accion]', root)) {
      const accion = acciones[boton.dataset.datosAccion];
      if (!accion) continue;
      boton.addEventListener('click', accion);
    }
    entradaArchivo?.addEventListener('change', (evento) => {
      const archivo = evento.target.files?.[0];
      importarArchivo(archivo);
      evento.target.value = '';
    });
  }

  async function mostrar() {
    visible = true;
    root.hidden = false;
    if (shell) shell.hidden = true;
    render();
    try {
      // Los módulos de texto (nombre humano de la fuente, fecha corta) se
      // cargan aparte: no están en la primera pintura (§4.2).
      await cargarModulosDeTexto();
      await asegurarStore();
      render();
      await pedirConteos();
    } catch {
      // El aviso ya salió por `avisar`; la vista queda con el estado vacío.
    }
    // El panel «Todo lo que hay» (fase 2 · ítem 75) y lo que **no** tiene
    // documento (D18): los pinta el módulo de superficie del índice.
    if (typeof pedirIndice === 'function') {
      try {
        const superficie = await pedirIndice();
        await superficie.pintarPanel();
        renderSinDocumentar(superficie.sinDocumentar(), (tipo) => superficie.tituloDeTipo(tipo));
      } catch {
        // El panel avisa por su cuenta; la vista sigue viva.
      }
    }
  }

  function ocultar() {
    visible = false;
    root.hidden = true;
    if (shell) shell.hidden = false;
  }

  enlazarAcciones();
  render();

  return {
    mostrar,
    ocultar,
    store,
    get visible() { return visible; },
  };
}
