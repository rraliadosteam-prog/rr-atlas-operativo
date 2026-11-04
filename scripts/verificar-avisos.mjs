// La puerta de avisos (fase 2 · ítem 78).
//
//   node scripts/verificar-avisos.mjs
//
// Qué comprueba: que **todo cambio avisa a Rosas** sea una regla y no un
// deseo.
//
// ## El contrato (decisión del dueño, respuesta 3C · D19)
//
// La puerta **no cambia** respecto del diseño vigente
// (`docs/design_draft_v3_1.md`, P2.7 · pieza 2): sigue comparando
// **`archivos` + `fecha**`. Lo que la v2.0 proponía (comparar «entradas
// nuevas respecto de la base») y la ampliación del conjunto vigilado
// **quedan anulados**.
//
// · **Contra qué se compara:** contra el **diff de la MR**:
//   `git diff --name-only <base>…HEAD`. La base llega en la variable
//   `ATLAS_BASE_REF` (la escribe el workflow, ítem 89). A mano, la base por
//   defecto es `origin/main`.
// · **El conjunto vigilado** es el del diseño vigente, sin cambios: todo
//   `src/`, `index.html`, `public/grafo/` y `package.json`; además, la MR
//   tiene que actualizar `CHANGELOG.md`.
// · **Qué dispara el fallo:** que haya algún archivo vigilado en el diff y
//   que **no exista** una entrada del registro que lo cubra. «Cubrir» = que
//   la entrada tenga ese archivo en `archivos` **y** su `fecha` sea
//   **posterior o igual** a la fecha del commit más reciente que lo tocó.
//   La comparación es **por día** (la `fecha` de una entrada es un día y el
//   commit tiene hora): con «posterior» a secas, la MR del día de la
//   entrega no pasaría.
// · **Una entrada por MR**, no por versión: el campo `version` es
//   informativo.
// · **El `CHANGELOG.md` es un consumidor** del registro, no su fuente: la
//   puerta comprueba que su última versión sea la misma que la `version` de
//   la última entrada.
// · **El formato del registro** (los nueve campos del ítem 76, en orden, con
//   `id` único) también se valida aquí: es lo que consume el script de
//   fuera del repo (A8), así que, si la puerta lo valida, el script siempre
//   se puede rehacer.
//
// ## Si la puerta no puede mirar, no pasa
//
// Si no se puede calcular el diff, la puerta **avisa y sale con 1**
// (también en modo aviso): una puerta que no ha mirado nada no puede salir
// en verde.
//
// ## El modo
//
// Vive en `scripts/puertas.config.mjs` (versionado): `null` = «avisa».
// La puerta imprime el modo en cada ejecución.
//
// Salida: `docs/fusion/AVISOS.json` (con el commit y la fecha).

import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { etiquetaDeModo, MODO_BLOQUEO } from './puertas.config.mjs';

const ejecutar = promisify(execFile);
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** La base por defecto cuando no llega `ATLAS_BASE_REF` (a mano). */
export const BASE_POR_DEFECTO = 'origin/main';

/** La variable de entorno que trae la base del diff. */
export const VARIABLE_BASE = 'ATLAS_BASE_REF';

/**
 * ¿Este archivo está en el conjunto vigilado?
 *
 * El conjunto es el del diseño vigente, **sin cambios**: todo `src/`,
 * `index.html`, `public/grafo/` y `package.json`.
 *
 * @param {string} ruta la ruta relativa al repo
 * @returns {boolean}
 */
export function esVigilado(ruta) {
  const limpio = String(ruta ?? '').trim().replace(/^\.\//, '').replace(/\\/g, '/');
  if (!limpio) return false;
  if (limpio === 'index.html') return true;
  if (limpio === 'package.json') return true;
  if (limpio.startsWith('src/')) return true;
  if (limpio.startsWith('public/grafo/')) return true;
  return false;
}

/**
 * La frase que la puerta pide escribir (literal, para que no haya que
 * inventarla).
 *
 * @param {string} archivo el archivo sin cubrir
 * @returns {string}
 */
export function mensajeFalta(archivo) {
  return `Falta el aviso del cambio en \`${archivo}\`. Añade una entrada en \`src/data/avisos.json\` `
    + 'con: `id` (`<AAAA-MM-DD>-<n>`), `fecha` (hoy; la comparación es **por día**, así que la entrada '
    + 'de hoy cubre los commits de hoy), `titulo` (una línea), `queCambia` (qué cambió y por qué), '
    + '`archivos` (la lista de arriba), `paraRevisar` (qué tiene que hacer una persona para '
    + 'comprobarlo) y `tocaDatos` / `cierraHuecos` (`false`).';
}

/**
 * La última versión del `CHANGELOG.md` (la primera cabecera `## X.Y.Z`).
 *
 * @param {string} texto el contenido del changelog
 * @returns {string} la versión, o `''` si no hay ninguna
 */
export function versionDelChangelog(texto) {
  const cabecera = String(texto ?? '').match(/^##\s+v?(\d+\.\d+\.\d+)/m);
  return cabecera ? cabecera[1] : '';
}

/**
 * La última entrada del registro (la más reciente: el array va en orden
 * cronológico, el más antiguo primero).
 *
 * @param {Array} avisos
 * @returns {object|null}
 */
export function ultimaEntrada(avisos) {
  if (!Array.isArray(avisos) || !avisos.length) return null;
  return avisos[avisos.length - 1];
}

/**
 * ¿Esta entrada cubre este archivo?
 *
 * «Cubrir» = que la entrada tenga el archivo en `archivos` **y** su `fecha`
 * sea **posterior o igual** a la fecha del commit más reciente que lo tocó
 * (la comparación es por día).
 *
 * @param {object} entrada
 * @param {string} archivo
 * @param {string} fecha la fecha del commit (`AAAA-MM-DD`)
 * @returns {boolean}
 */
export function cubre(entrada, archivo, fecha) {
  const lista = Array.isArray(entrada?.archivos) ? entrada.archivos : [];
  if (!lista.includes(archivo)) return false;
  const fechaEntrada = String(entrada?.fecha ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaEntrada)) return false;
  return fechaEntrada >= String(fecha ?? '');
}

/**
 * Qué archivos del diff **no** cubre ninguna entrada del registro.
 *
 * @param {object} datos
 * @param {string[]} datos.archivos los archivos del diff
 * @param {Array} datos.entradas el registro
 * @param {(archivo: string) => string|Promise<string>} datos.fechaDeArchivo la fecha del último commit que lo tocó
 * @returns {Promise<{ok: boolean, sinCubrir: Array<{archivo: string, fecha: string}>}>}
 */
export async function evaluarCobertura({ archivos = [], entradas = [], fechaDeArchivo = () => '' } = {}) {
  const sinCubrir = [];
  for (const archivo of archivos) {
    if (!esVigilado(archivo)) continue;
    const fecha = await fechaDeArchivo(archivo);
    const cubierto = (Array.isArray(entradas) ? entradas : []).some((entrada) => cubre(entrada, archivo, fecha));
    if (!cubierto) sinCubrir.push({ archivo, fecha });
  }
  return { ok: sinCubrir.length === 0, sinCubrir };
}

/**
 * El conjunto de archivos del diff (los que están vigilados y los que no:
 * la puerta los imprime todos, para que se vea qué se miró).
 *
 * @param {string[]} archivos
 * @returns {{vigilados: string[], otros: string[]}}
 */
export function repartir(archivos = []) {
  const vigilados = [];
  const otros = [];
  for (const archivo of archivos) {
    (esVigilado(archivo) ? vigilados : otros).push(archivo);
  }
  return { vigilados, otros };
}

/** Corre un comando de git y devuelve su salida (o `null` si falla). */
async function git(args) {
  try {
    const { stdout } = await ejecutar('git', args, { cwd: RAIZ, maxBuffer: 8 * 1024 * 1024 });
    return stdout;
  } catch {
    return null;
  }
}

/** La base del diff: la del entorno, o la de por defecto. */
export function baseDelDiff(env = process.env) {
  const base = String(env?.[VARIABLE_BASE] ?? '').trim();
  return base || BASE_POR_DEFECTO;
}

/**
 * Los archivos del diff contra la base.
 *
 * · Con una **rama** (`origin/main`): `git diff --name-only <base>...HEAD`
 *   (tres puntos: la base de mezcla).
 * · Con un **SHA** (el `before` de un `push`): `git diff --name-only <sha>..HEAD`
 *   (dos puntos: el `before` ya es antepasado de `HEAD`; con tres puntos el
 *   diff se mediría contra la base de mezcla, que no es lo que pasó en ese
 *   push).
 *
 * @param {string} base
 * @returns {Promise<string[]|null>} `null` si el diff no se pudo calcular
 */
export async function archivosDelDiff(base) {
  const separador = /^[0-9a-f]{40}$/i.test(String(base ?? '').trim()) ? '..' : '...';
  const salida = await git(['diff', '--name-only', `${base}${separador}HEAD`]);
  if (salida === null) return null;
  return salida.split('\n').map((linea) => linea.trim()).filter(Boolean);
}

/**
 * Los cambios **sin commitear** (la puerta no los ve: el diff es entre
 * commits). Se avisa de ellos para que nadie se crea que la puerta miró lo
 * que está en el disco.
 *
 * @returns {Promise<string[]>}
 */
export async function cambiosSinCommitear() {
  const salida = await git(['status', '--porcelain']);
  if (salida === null) return [];
  return salida.split('\n').map((linea) => linea.trim()).filter(Boolean);
}

/**
 * La fecha (`AAAA-MM-DD`) del commit más reciente que tocó un archivo.
 *
 * @param {string} archivo
 * @returns {Promise<string>} la fecha, o `''` si no se pudo saber
 */
export async function fechaDeArchivo(archivo) {
  const salida = await git(['log', '-1', '--format=%cs', '--', archivo]);
  if (salida === null) return '';
  return salida.trim().split('\n')[0]?.trim() ?? '';
}

/** El commit actual (para la evidencia). */
export async function commitActual() {
  const salida = await git(['rev-parse', 'HEAD']);
  return salida ? salida.trim() : '';
}

/**
 * Corre la puerta.
 *
 * @param {object} [opciones]
 * @param {object} [opciones.env] el entorno (para la base)
 * @param {string[]} [opciones.archivos] el diff (para las pruebas)
 * @param {Array} [opciones.entradas] el registro (para las pruebas)
 * @returns {Promise<object>} el veredicto
 */
export async function correr({ env = process.env, archivos = null, entradas = null } = {}) {
  const modo = etiquetaDeModo('avisos');
  const bloquea = modo === `modo: ${MODO_BLOQUEO}`;

  // 1 · el diff.
  const base = baseDelDiff(env);
  const diff = archivos ?? await archivosDelDiff(base);
  if (!diff) {
    return {
      ok: false,
      modo,
      bloquea,
      base,
      sinMirar: true,
      mensaje: `No se pudo calcular el diff contra «${base}»: la puerta no ha mirado nada y no puede salir en verde.`,
      sinCubrir: [],
      archivo: '',
      commit: await commitActual(),
    };
  }

  // 1b · el validador del registro (se carga **dentro** del `try`: si el
  // módulo de la app se rompe, la puerta dice qué pasó en vez de morir con
  // una traza de Node).
  let validarRegistro;
  try {
    ({ validarRegistro } = await import('../src/app/avisos.mjs'));
  } catch (error) {
    return {
      ok: false,
      modo,
      bloquea,
      base,
      sinMirar: true,
      mensaje: `No se pudo cargar el validador del registro (\`src/app/avisos.mjs\`): ${error.message}`,
      sinCubrir: [],
      archivo: '',
      commit: await commitActual(),
    };
  }

  // 2 · el registro (si no viene dado).
  let registro = entradas;
  if (!registro) {
    try {
      const crudo = await readFile(resolve(RAIZ, 'src/data/avisos.json'), 'utf8');
      registro = JSON.parse(crudo);
    } catch (error) {
      return {
        ok: false,
        modo,
        bloquea,
        base,
        sinMirar: true,
        mensaje: `No se pudo leer \`src/data/avisos.json\`: ${error.message}`,
        sinCubrir: [],
        archivo: '',
        commit: await commitActual(),
      };
    }
  }

  // 3 · el formato del registro (el que consume el script de fuera, A8).
  const formato = validarRegistro(registro);
  if (!formato.ok) {
    return {
      ok: false,
      modo,
      bloquea,
      base,
      sinMirar: false,
      mensaje: `El registro de novedades no cumple el formato (${formato.errores.join(' · ')}).`,
      sinCubrir: [],
      archivo: '',
      commit: await commitActual(),
    };
  }

  // 4 · la cobertura del diff.
  const fechas = new Map();
  const veredicto = await evaluarCobertura({
    archivos: diff,
    entradas: registro,
    fechaDeArchivo: async (archivo) => {
      if (!fechas.has(archivo)) fechas.set(archivo, await fechaDeArchivo(archivo));
      return fechas.get(archivo);
    },
  });

  // 5 · el changelog: es un consumidor del registro, no su fuente.
  const hayVigilados = diff.some((archivo) => esVigilado(archivo));
  let changelog = null;
  if (hayVigilados) {
    const enDiff = diff.includes('CHANGELOG.md');
    let texto = '';
    try {
      texto = await readFile(resolve(RAIZ, 'CHANGELOG.md'), 'utf8');
    } catch {
      texto = '';
    }
    const version = versionDelChangelog(texto);
    const ultima = ultimaEntrada(registro);
    changelog = {
      enDiff,
      version,
      versionDeLaUltimaEntrada: ultima?.version ?? '',
      coincide: Boolean(version) && version === ultima?.version,
    };
  }

  const sinCubrir = veredicto.sinCubrir;
  const problemas = [];
  if (sinCubrir.length) problemas.push(mensajeFalta(sinCubrir[0].archivo));
  if (changelog && !changelog.enDiff) {
    problemas.push('La MR cambia archivos vigilados y no actualiza el `CHANGELOG.md`.');
  }
  if (changelog && !changelog.coincide) {
    problemas.push(
      `La última versión del \`CHANGELOG.md\` (${changelog.version || '—'}) no es la misma que la `
      + `\`version\` de la última entrada del registro (${changelog.versionDeLaUltimaEntrada || '—'}).`,
    );
  }

  return {
    ok: problemas.length === 0,
    modo,
    bloquea,
    base,
    sinMirar: false,
    mensaje: problemas.join(' '),
    sinCubrir,
    archivo: sinCubrir[0]?.archivo ?? '',
    changelog,
    commit: await commitActual(),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// El script (cuando se corre como comando)
// ─────────────────────────────────────────────────────────────────────────

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const veredicto = await correr();
  const sinCommitear = await cambiosSinCommitear();
  const resumen = {
    generadoEn: new Date().toISOString(),
    commit: veredicto.commit,
    fecha: new Date().toISOString().slice(0, 10),
    puerta: 'verificar:avisos',
    modo: veredicto.modo,
    bloquea: veredicto.bloquea ?? false,
    base: veredicto.base,
    ok: veredicto.ok,
    sinMirar: veredicto.sinMirar,
    sinCubrir: veredicto.sinCubrir,
    cambiosSinCommitear: sinCommitear,
    changelog: veredicto.changelog ?? null,
    mensaje: veredicto.mensaje,
  };
  await writeFile(resolve(RAIZ, 'docs/fusion/AVISOS.json'), `${JSON.stringify(resumen, null, 2)}\n`, 'utf8');

  console.log(`${veredicto.modo} · puerta de avisos`);
  // Qué diff se está midiendo: sin esto, un aviso en local puede parecer un
  // fallo de la puerta cuando lo que falta es commitear.
  console.log(`diff medido: ${veredicto.base}…HEAD (los cambios sin commitear NO se miden)`);
  if (sinCommitear.length) {
    console.warn(`⚠ hay ${sinCommitear.length} cambio(s) sin commitear en el disco: la puerta no los ve.`);
  }
  if (veredicto.ok) {
    console.log('✔ todo cambio del diff tiene su entrada en el registro.');
  } else if (veredicto.sinMirar) {
    console.error(`✘ ${veredicto.mensaje}`);
  } else {
    console.warn(`✘ ${veredicto.mensaje}`);
    for (const falta of veredicto.sinCubrir) {
      console.warn(`   · ${falta.archivo} (último commit: ${falta.fecha || 'desconocida'})`);
    }
  }
  // La puerta **no** puede dar verde sin haber mirado: si no pudo calcular
  // el diff (o leer el registro), sale con 1 **también en modo aviso**.
  if (veredicto.sinMirar) process.exit(1);
  if (!veredicto.ok && veredicto.modo === `modo: ${MODO_BLOQUEO}`) process.exit(1);
}
