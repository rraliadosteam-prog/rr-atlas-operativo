// La puerta de cobertura (fase 2 · ítem 79).
//
//   node scripts/verificar-cobertura.mjs
//
// Qué comprueba: **tres cosas**, cada una con su denominador **calculado**
// (nunca escrito a mano) e **impreso** en cada ejecución.
//
//   · **M1 · cobertura del índice**: que el índice cubra todo lo que hay en
//     los ficheros del repo, **colección por colección**. La puerta cuenta los
//     ficheros **por su cuenta** (`readFile` + `JSON.parse`): no usa
//     `conteos()` como oráculo, porque si usara el mismo módulo la puerta
//     **se compararía consigo misma** («X contra X»).
//   · **M2 · cobertura de la guía**: que **cada control** de `index.html`
//     tenga su entrada en `src/app/guia.mjs` **con texto no vacío**.
//   · **M3 · trazabilidad**: que toda entrada del índice lleve `fuente` y
//     `corte`, **o** su procedencia visible («Sin documentar»). La puerta
//     **cuenta** cuántas van sin documento y las **imprime**: con los datos
//     de hoy son 136 (los 120 cuadros del mapa y los 16 diagramas). M3 **no
//     puede fallar** por las fichas sin documento: se cuentan y se publican.
//
// ## Lo que M1 y M3 miden, y lo que NO miden
//
// · M1 mide la cobertura **respecto del repo**, no respecto de la empresa:
//   el repo no contiene la información de la empresa (los documentos de RR
//   están en la bóveda, fuera del repo). Cerrar eso es **deuda de datos**.
// · M3 no falla por las fichas sin documento: las cuenta y las publica. Su
//   único fallo es una ficha en un **estado imposible** (una procedencia que
//   no es ninguna de las cuatro) o una ficha que no dice ni de dónde sale ni
//   que no está documentada: eso se vería **en blanco**.
//
// ## El modo
//
// Vive en `scripts/puertas.config.mjs` (versionado): `null` = «avisa». La
// puerta imprime el modo en cada ejecución. En modo aviso el mensaje va por
// `console.warn` y el **código de salida es 0**; en modo bloqueo va por
// `console.error` y sale con 1.
//
// ## Si la puerta no puede mirar, no pasa
//
// Si no puede leer el HTML o los datos, avisa y sale con 1 (también en modo
// aviso): una puerta que no ha mirado nada no puede salir en verde.
//
// Salida: `docs/fusion/COBERTURA.json` (con el commit y la fecha).

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { PROCEDENCIAS, PROCEDENCIA_COMPLETA } from '../src/core/indice.mjs';
import { etiquetaDeModo, MODO_BLOQUEO } from './puertas.config.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Los cinco ficheros de la base (los mismos que `src/data/base/componer.mjs`). */
export const ARCHIVOS_BASE = Object.freeze([
  'empresa.json',
  'equipo.json',
  'clientes.json',
  'proyectos.json',
  'procesos.json',
]);

// ─────────────────────────────────────────────────────────────────────────
// La regla de los controles (M2)
// ─────────────────────────────────────────────────────────────────────────
//
// Es **mecánica**, para que no haya que mantener una lista de controles a
// mano:
//
// · **Es control** todo elemento con un `data-*` **con valor** que sea un
//   control (`button`, `input`, `select`, `textarea`, `a` con `href`,
//   `summary` de un `details`).
// · **Más** los `data-*` **booleanos** (sin valor) que controlan una acción:
//   `data-pref`, `data-confirmar-cancelar`, `data-confirmar-aceptar`,
//   `data-ajustes-*`, `data-bpmn-menu-mas`, `data-bpmn-back`,
//   `data-datos-back`, `data-search-input` y `data-bpmn-search`.
// · **Se excluyen** los contenedores de panel (`data-bpmn-pane`): no son
//   botones, son `<section>`.
//
// El par que se cuenta es **(atributo, valor)**: un atributo sin valor cuenta
// con el valor `''`.

/** Los `data-*` booleanos que controlan una acción. */
export const BOOLEANOS_ACCION = Object.freeze([
  'data-pref',
  'data-confirmar-cancelar',
  'data-confirmar-aceptar',
  'data-ajustes-',
  'data-bpmn-menu-mas',
  'data-bpmn-back',
  'data-datos-back',
  'data-search-input',
  'data-bpmn-search',
  // La pantalla «Novedades» (ítem 77) trae su propio control: su botón de
  // cerrar está en la guía (el paso 3) y la puerta tiene que vigilarlo. Se
  // nombra **exactamente** (no por prefijo): los demás `data-avisos-*` no
  // son controles (son el diálogo, la lista, el contador y el texto vacío).
  'data-avisos-cerrar',
]);

/**
 * Los atributos que **no** son control.
 *
 * · `data-bpmn-pane` (y `data-bpmn-panel`, que empieza igual): son los
 *   **contenedores** del panel dividido, no botones.
 * · `data-bpmn-campo`: son los **campos** del inspector; se explican en el
 *   paso 4 **como grupo**, no uno por uno (ítem 79).
 */
export const EXCLUIDOS_M2 = Object.freeze(['data-bpmn-pane', 'data-bpmn-campo']);

/** Las etiquetas que son control (con `a`, solo si tiene `href`). */
export const ETIQUETAS_CONTROL = Object.freeze(['button', 'input', 'select', 'textarea', 'summary']);

/**
 * Los pares (atributo, valor) de control que hay en un HTML.
 *
 * @param {string} html
 * @returns {Array<{atributo: string, valor: string, linea: number}>}
 */
export function controlesDelHtml(html) {
  const texto = String(html ?? '');
  const pares = new Map();
  for (const elemento of texto.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*?)>/g)) {
    const etiqueta = elemento[1].toLowerCase();
    const atributos = elemento[2];
    const linea = texto.slice(0, elemento.index).split('\n').length;
    const esControl = ETIQUETAS_CONTROL.includes(etiqueta)
      || (etiqueta === 'a' && /\shref=/.test(atributos));
    for (const atributo of atributos.matchAll(/(data-[a-z0-9-]+)(?:="([^"]*)")?/g)) {
      const nombre = atributo[1];
      if (EXCLUIDOS_M2.some((excluido) => nombre.startsWith(excluido))) continue;
      const valor = atributo[2] === undefined ? '' : atributo[2];
      // Un `data-*` **con valor** cuenta si el elemento es un control; uno
      // **sin valor** cuenta solo si es de una familia que controla una acción.
      if (valor !== '') {
        if (!esControl) continue;
      } else {
        const booleanoDeAccion = BOOLEANOS_ACCION
          .some((booleano) => nombre === booleano || nombre.startsWith(booleano));
        if (!booleanoDeAccion) continue;
      }
      const clave = `${nombre}|${valor}`;
      if (!pares.has(clave)) pares.set(clave, { atributo: nombre, valor, linea });
    }
  }
  return [...pares.values()];
}

/**
 * Los controles que **no** tienen su entrada en la guía.
 *
 * @param {Array} controles los pares de `controlesDelHtml()`
 * @param {Array} pasos los pasos de la guía (`PASOS_GUIA`)
 * @returns {{ok: boolean, faltan: Array<{atributo: string, valor: string, linea: number}>}}
 */
export function controlesSinTexto(controles, pasos) {
  const cubiertos = new Set();
  for (const paso of pasos ?? []) {
    for (const control of paso.controles ?? []) {
      if (String(control.texto ?? '').trim()) cubiertos.add(`${control.atributo}|${control.valor ?? ''}`);
    }
  }
  const faltan = (controles ?? []).filter((control) => !cubiertos.has(`${control.atributo}|${control.valor}`));
  return { ok: faltan.length === 0, faltan };
}

/**
 * El mensaje de M2: **qué selector falta, en qué línea y qué hacer**, y los
 * lista **todos de una vez** (no uno por ejecución).
 *
 * @param {Array} faltan
 * @returns {string}
 */
export function mensajeM2(faltan) {
  if (!faltan?.length) return '';
  const lineas = faltan.map((control) => {
    const par = control.valor ? `${control.atributo}="${control.valor}"` : control.atributo;
    return `«${par}» (index.html:${control.linea})`;
  });
  return `Faltan ${faltan.length} control(es) en la guía «Qué es esto»: ${lineas.join(' · ')}. `
    + 'Añade en `src/app/guia.mjs` un par { atributo, valor, texto } con el texto que explica ese control '
    + '(el texto no puede estar vacío).';
}

// ─────────────────────────────────────────────────────────────────────────
// M1 · la cobertura del índice
// ─────────────────────────────────────────────────────────────────────────

/** Las colecciones que se comparan: la del índice y la que cuenta la puerta. */
export const COLECCIONES_A_COMPARAR = Object.freeze([
  { tipo: 'nodo', cuenta: 'nodos', etiqueta: 'cuadros del mapa' },
  { tipo: 'proceso', cuenta: 'procesos', etiqueta: 'procesos de la base' },
  { tipo: 'diagrama', cuenta: 'diagramas', etiqueta: 'diagramas del catálogo' },
  { tipo: 'area', cuenta: 'areas', etiqueta: 'áreas' },
  { tipo: 'linea', cuenta: 'lineas', etiqueta: 'líneas de negocio' },
  { tipo: 'cliente', cuenta: 'clientes', etiqueta: 'clientes' },
  { tipo: 'rol', cuenta: 'roles', etiqueta: 'roles' },
  { tipo: 'persona', cuenta: 'personas', etiqueta: 'personas' },
  { tipo: 'proyecto', cuenta: 'proyectos', etiqueta: 'proyectos' },
  { tipo: 'sistema', cuenta: 'sistemas', etiqueta: 'sistemas' },
  { tipo: 'hueco', cuenta: 'huecos', etiqueta: 'huecos «sin confirmar»' },
  { tipo: 'carril', cuenta: 'carriles', etiqueta: 'nombres de carril' },
]);

/**
 * Cuenta los registros de los ficheros del repo **por su cuenta**: lee los
 * cinco JSON con `readFile` + `JSON.parse` (no importa los módulos JSON, que
 * es el camino de la app: son **dos caminos de lectura**).
 *
 * @param {string} [raiz]
 * @returns {Promise<Record<string, number>>}
 */
export async function contarRegistros(raiz = RAIZ) {
  const crudo = {};
  for (const archivo of ARCHIVOS_BASE) {
    crudo[archivo] = JSON.parse(await readFile(resolve(raiz, 'src/data/base', archivo), 'utf8'));
  }
  const catalogo = JSON.parse(await readFile(resolve(raiz, 'src/bpmn/seeds/index.json'), 'utf8'));
  const { createRRGraph } = await import('../src/data/rr-tree.mjs');
  const { PENDIENTES } = await import('../src/data/pendientes.mjs');

  const grafo = createRRGraph();
  const nodos = Array.isArray(grafo?.nodes) ? grafo.nodes.length : 0;

  const nombresCarril = new Set();
  for (const proceso of crudo['procesos.json']?.proceso ?? []) {
    for (const nombre of proceso?.carrilPendientes ?? []) {
      const texto = String(nombre ?? '').trim();
      if (texto) nombresCarril.add(texto);
    }
  }

  return {
    nodos,
    procesos: (crudo['procesos.json']?.proceso ?? []).length,
    diagramas: (catalogo?.procesos ?? []).length,
    areas: (crudo['empresa.json']?.area ?? []).length,
    lineas: (crudo['empresa.json']?.lineaNegocio ?? []).length,
    clientes: (crudo['clientes.json']?.cliente ?? []).length,
    roles: (crudo['equipo.json']?.rol ?? []).length,
    personas: (crudo['equipo.json']?.persona ?? []).length,
    proyectos: (crudo['proyectos.json']?.proyecto ?? []).length,
    sistemas: (crudo['proyectos.json']?.sistema ?? []).length,
    huecos: PENDIENTES.length,
    carriles: nombresCarril.size,
  };
}

/**
 * Compara, colección por colección, lo que cuenta la puerta con lo que tiene
 * el índice.
 *
 * @param {Record<string, number>} cuentas
 * @param {object} indice
 * @returns {{ok: boolean, diferencias: Array<{tipo: string, etiqueta: string, puerta: number, indice: number}>, denominador: number}}
 */
export function compararColecciones(cuentas, indice) {
  const diferencias = [];
  let denominador = 0;
  for (const coleccion of COLECCIONES_A_COMPARAR) {
    const deLaPuerta = Number(cuentas?.[coleccion.cuenta] ?? 0);
    const delIndice = (indice?.porTipo?.[coleccion.tipo] ?? []).length;
    denominador += deLaPuerta;
    if (deLaPuerta !== delIndice) {
      diferencias.push({
        tipo: coleccion.tipo,
        etiqueta: coleccion.etiqueta,
        puerta: deLaPuerta,
        indice: delIndice,
      });
    }
  }
  return { ok: diferencias.length === 0, diferencias, denominador };
}

// ─────────────────────────────────────────────────────────────────────────
// M3 · la trazabilidad
// ─────────────────────────────────────────────────────────────────────────

/**
 * Cuenta las entradas del índice por estado de procedencia y dice cuántas
 * van **sin documento** (las que se rotulan «Sin documentar»).
 *
 * @param {object} indice
 * @returns {{ok: boolean, denominador: number, porProcedencia: Record<string, number>, sinDocumentar: number, sinEstado: Array<object>}}
 */
export function trazabilidad(indice) {
  const entradas = indice?.entradas ?? [];
  const porProcedencia = {};
  for (const procedencia of PROCEDENCIAS) porProcedencia[procedencia] = 0;
  const sinEstado = [];
  for (const entrada of entradas) {
    const procedencia = String(entrada?.procedencia ?? '');
    if (!PROCEDENCIAS.includes(procedencia)) {
      sinEstado.push({ id: entrada?.id ?? '', tipo: entrada?.tipo ?? '', procedencia: procedencia || '(ninguna)' });
      continue;
    }
    porProcedencia[procedencia] += 1;
  }
  const sinDocumentar = (indice?.sinDocumentar ?? []).length;
  return {
    ok: sinEstado.length === 0,
    denominador: entradas.length,
    porProcedencia,
    sinDocumentar,
    sinEstado,
  };
}

/**
 * El mensaje de M3: las fichas sin procedencia completa.
 *
 * @param {object} resultado el resultado de `trazabilidad()`
 * @returns {string}
 */
export function mensajeM3(resultado) {
  if (!resultado?.sinEstado?.length) return '';
  const lista = resultado.sinEstado
    .map((entrada) => `${entrada.tipo}:${entrada.id} (procedencia «${entrada.procedencia}»)`)
    .join(' · ');
  return `Hay ${resultado.sinEstado.length} ficha(s) del índice en un estado de procedencia imposible: ${lista}. `
    + 'Una ficha tiene que llevar `fuente` y `corte`, o el rótulo «Sin documentar».';
}

// ─────────────────────────────────────────────────────────────────────────
// La puerta
// ─────────────────────────────────────────────────────────────────────────

/** El commit actual (para la evidencia). */
export async function commitActual(raiz = RAIZ) {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const ejecutar = promisify(execFile);
  try {
    const { stdout } = await ejecutar('git', ['rev-parse', 'HEAD'], { cwd: raiz });
    return stdout.trim();
  } catch {
    return '';
  }
}

/**
 * Corre la puerta.
 *
 * @returns {Promise<object>} el veredicto
 */
export async function correr() {
  const modo = etiquetaDeModo('cobertura');
  const bloquea = modo === `modo: ${MODO_BLOQUEO}`;
  const commit = await commitActual();

  // El índice, por el camino de la app (la base como módulo JSON).
  let indice;
  try {
    const [{ construirIndice }, { BASE }, { createRRGraph }, { PENDIENTES }] = await Promise.all([
      import('../src/core/indice.mjs'),
      import('../src/data/base/index.mjs'),
      import('../src/data/rr-tree.mjs'),
      import('../src/data/pendientes.mjs'),
    ]);
    const catalogo = JSON.parse(await readFile(resolve(RAIZ, 'src/bpmn/seeds/index.json'), 'utf8'));
    indice = construirIndice({ mapa: createRRGraph(), base: BASE, catalogo: catalogo.procesos ?? [], huecos: PENDIENTES });
  } catch (error) {
    return {
      ok: false,
      modo,
      commit,
      sinMirar: true,
      mensaje: `No se pudo construir el índice: ${error.message}`,
      m1: null,
      m2: null,
      m3: null,
    };
  }

  // M1 · la cobertura del índice.
  let cuentas;
  try {
    cuentas = await contarRegistros();
  } catch (error) {
    return {
      ok: false,
      modo,
      commit,
      sinMirar: true,
      mensaje: `No se pudieron leer los ficheros de la base: ${error.message}`,
      m1: null,
      m2: null,
      m3: null,
    };
  }
  const comparacion = compararColecciones(cuentas, indice);
  const sinProcedencia = (indice.entradas ?? []).filter((entrada) => {
    const procedencia = String(entrada?.procedencia ?? '');
    if (!procedencia) return true;
    const tieneFuente = Boolean(String(entrada?.fuente ?? '').trim());
    const tieneCorte = Boolean(String(entrada?.corte ?? '').trim());
    return procedencia === PROCEDENCIA_COMPLETA ? !(tieneFuente && tieneCorte) : (tieneFuente && tieneCorte);
  });
  const m1 = {
    ok: comparacion.ok && sinProcedencia.length === 0,
    denominador: comparacion.denominador,
    colecciones: COLECCIONES_A_COMPARAR.map((coleccion) => ({
      tipo: coleccion.tipo,
      etiqueta: coleccion.etiqueta,
      puerta: cuentas[coleccion.cuenta] ?? 0,
      indice: (indice.porTipo?.[coleccion.tipo] ?? []).length,
    })),
    diferencias: comparacion.diferencias,
    sinProcedencia: sinProcedencia.map((entrada) => `${entrada.tipo}:${entrada.id}`),
  };

  // M2 · la cobertura de la guía.
  let html = '';
  let pasos = [];
  try {
    html = await readFile(resolve(RAIZ, 'index.html'), 'utf8');
    ({ PASOS_GUIA: pasos } = await import('../src/app/guia.mjs'));
  } catch (error) {
    return {
      ok: false,
      modo,
      commit,
      sinMirar: true,
      mensaje: `No se pudo leer el HTML o la guía: ${error.message}`,
      m1,
      m2: null,
      m3: null,
    };
  }
  const controles = controlesDelHtml(html);
  const guia = controlesSinTexto(controles, pasos);
  // Qué selectores contó y con qué reglas (para que el número no viva en la
  // cabeza de nadie).
  const familias = {};
  for (const control of controles) {
    const clave = `${control.atributo}|${control.valor}`;
    familias[clave] = (familias[clave] ?? 0) + 1;
  }
  const m2 = {
    ok: guia.ok,
    denominador: controles.length,
    familias,
    reglas: {
      booleanosDeAccion: [...BOOLEANOS_ACCION],
      excluidos: [...EXCLUIDOS_M2],
      etiquetasDeControl: [...ETIQUETAS_CONTROL],
    },
    faltan: guia.faltan,
  };

  // M3 · la trazabilidad.
  const m3 = trazabilidad(indice);

  const problemas = [];
  if (!m1.ok) {
    if (m1.diferencias.length) {
      const lista = m1.diferencias
        .map((diferencia) => `${diferencia.etiqueta}: la puerta cuenta ${diferencia.puerta} y el índice tiene ${diferencia.indice}`)
        .join(' · ');
      problemas.push(`M1 · el índice no cubre todo lo que hay en el repo: ${lista}.`);
    }
    if (m1.sinProcedencia.length) {
      problemas.push(`M1 · hay fichas sin fuente y sin corte que no dicen «Sin documentar»: ${m1.sinProcedencia.join(' · ')}.`);
    }
  }
  if (!m2.ok) problemas.push(`M2 · ${mensajeM2(m2.faltan)}`);
  if (!m3.ok) problemas.push(`M3 · ${mensajeM3(m3)}`);

  return {
    ok: problemas.length === 0,
    modo,
    commit,
    sinMirar: false,
    mensaje: problemas.join(' '),
    m1,
    m2,
    m3,
    indice: indice.resumen,
    bloquea,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// El script (cuando se corre como comando)
// ─────────────────────────────────────────────────────────────────────────

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const veredicto = await correr();
  const resumen = {
    generadoEn: new Date().toISOString(),
    commit: veredicto.commit,
    fecha: new Date().toISOString().slice(0, 10),
    puerta: 'verificar:cobertura',
    modo: veredicto.modo,
    ok: veredicto.ok,
    sinMirar: veredicto.sinMirar,
    m1: veredicto.m1,
    m2: veredicto.m2,
    m3: veredicto.m3,
    indice: veredicto.indice ?? null,
    mensaje: veredicto.mensaje,
  };
  await writeFile(resolve(RAIZ, 'docs/fusion/COBERTURA.json'), `${JSON.stringify(resumen, null, 2)}\n`, 'utf8');

  console.log(`${veredicto.modo} · puerta de cobertura`);
  if (veredicto.sinMirar) {
    console.error(`✘ ${veredicto.mensaje}`);
    process.exit(1);
  }
  // Los denominadores se **imprimen**: el número no vive en la cabeza de nadie.
  console.log(`M1 · cobertura del índice: ${veredicto.m1?.denominador ?? 0} registros en los ficheros del repo`);
  for (const coleccion of veredicto.m1?.colecciones ?? []) {
    const marca = coleccion.puerta === coleccion.indice ? '✔' : '✘';
    console.log(`   ${marca} ${coleccion.etiqueta}: ficheros ${coleccion.puerta} · índice ${coleccion.indice}`);
  }
  console.log(`M2 · cobertura de la guía: ${veredicto.m2?.denominador ?? 0} controles en index.html`);
  const porFamilia = {};
  for (const clave of Object.keys(veredicto.m2?.familias ?? {})) {
    const familia = clave.split('|')[0];
    porFamilia[familia] = (porFamilia[familia] ?? 0) + 1;
  }
  console.log(`   ${Object.entries(porFamilia).map(([familia, numero]) => `${familia} (${numero})`).join(' · ')}`);
  console.log(`M3 · trazabilidad: ${veredicto.m3?.denominador ?? 0} fichas en el índice · ${veredicto.m3?.sinDocumentar ?? 0} sin documento (rotuladas «Sin documentar»)`);
  if (veredicto.ok) {
    console.log('✔ el índice cubre el repo, la guía cubre los controles y toda ficha dice de dónde sale.');
  } else {
    console.warn(`✘ ${veredicto.mensaje}`);
    if (veredicto.modo === `modo: ${MODO_BLOQUEO}`) process.exit(1);
  }
}
