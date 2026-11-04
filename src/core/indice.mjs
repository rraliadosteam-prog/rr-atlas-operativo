/**
 * El índice del Atlas: **las 293 fichas** de la empresa (fase 2 · ítem 73).
 *
 * Este módulo es **puro**: sin DOM, sin red y sin reloj. Recibe los datos
 * ya cargados y devuelve el índice. Quien lo carga (el shell y la vista
 * Datos) es `src/core/fuentes.mjs`, que es el único que baja ficheros.
 *
 * ## Las doce clases
 *
 * | `tipo` | De dónde sale | Con los datos de hoy |
 * |---|---|---|
 * | `nodo` | `createRRGraph()` (`src/data/rr-tree.mjs`) | 120 |
 * | `proceso` | `base.proceso` (`src/data/base/procesos.json`) | 45 |
 * | `diagrama` | `src/bpmn/seeds/index.json` → `procesos[]` | 16 |
 * | `area` | `base.area` | 8 |
 * | `linea` | `base.lineaNegocio` | 8 |
 * | `cliente` | `base.cliente` | 11 |
 * | `rol` | `base.rol` | 23 |
 * | `persona` | `base.persona` | 7 |
 * | `proyecto` | `base.proyecto` | 10 |
 * | `sistema` | `base.sistema` | 12 |
 * | `hueco` | `src/data/pendientes.mjs` | 21 |
 * | `carril` | `base.proceso[].carrilPendientes` (nombres únicos) | 12 |
 * | | | **293** |
 *
 * ## `estado` y `procedencia` (D15)
 *
 * · `estado` es el estado **del dato**: el vocabulario de RR, **sin
 *   traducir** (D12). En los huecos y en los nombres de carril es
 *   `sin confirmar`: el índice **no rellena**.
 * · `procedencia` es el estado **de la fuente**. Los cuatro valores son los
 *   del ítem 21 (nivel «entrada»): `completa` · `sin-fuente` ·
 *   `fuente-incompleta` · `sin-publicar`.
 *
 * **Por qué `sin-publicar` no lo lleva ninguna entrada hoy:** el valor dice
 * «la fuente es un documento interno» (ítem 95). Con los datos de hoy, los
 * **124 registros de la base** tienen esa clase de fuente (viven en la bóveda
 * de RR), así que, si `sin-publicar` ganara a `completa`, el número de
 * fichas «con procedencia distinta de `completa`» sería **259** y no los
 * **136** que el dueño aprobó (respuesta 2A · D18) y que la puerta M3
 * imprime (ítem 79). **Manda el 136**: `completa` significa «trae `fuente`
 * **y** `corte»», y el carácter interno de una fuente lo cuenta el **nombre
 * humano** de esa fuente («material interno del proyecto (no publicado)»),
 * no el estado de la ficha. El valor queda **reservado** para el día en que
 * una fuente interna necesite su propio estado: la puerta lo cuenta.
 *
 * ## Las piezas (respuesta 1A del dueño)
 *
 * Una **pieza** es una cosa de la empresa que aparece en más de un sitio:
 * el mismo proceso está en el mapa, en la base y tiene un diagrama. La
 * regla de emparejamiento es la del **Anexo A** de la especificación
 * (semilla · `rol-bot-` · líneas · títulos) y produce **49 parejas** con los
 * datos de hoy: **10 piezas de tres fichas**, **29 de dos** y **205 de una**
 * → **N = 244 piezas distintas** sobre 293 fichas.
 *
 * **No hay tabla de equivalencias escrita a mano**: cada pareja sale de una
 * de las cinco reglas, que son mecánicas. La **única** excepción está
 * escrita y documentada: «SaaS restaurantes» (el mapa) = «SaaS Resto» (la
 * base). Lo que la regla **no** empareja, no se empareja.
 *
 * ## Las rutas
 *
 * `ruta` es `null` cuando no hay ruta real: **la fase 2 no inventa
 * rutas**. Las que el enrutador entiende son cuatro (`RUTAS_SOPORTADAS`, en
 * `src/core/rr-tree.mjs`): `#/datos`, `#/bpmn/<id>`, `#flujo/<id>` y
 * `#proceso/<id>`. El índice **no emite rutas de flujo** (la vista que las
 * usa baja un fichero que no viaja en `dist/`).
 */

import { PENDIENTES } from '../data/pendientes.mjs';
import { RUTAS_SOPORTADAS } from './rr-tree.mjs';

/** Los doce valores literales de `tipo` (salen en pantalla y en el DOM). */
export const TIPOS_INDICE = Object.freeze([
  'nodo',
  'proceso',
  'diagrama',
  'area',
  'linea',
  'cliente',
  'rol',
  'persona',
  'proyecto',
  'sistema',
  'hueco',
  'carril',
]);

/** El título visible de cada grupo. */
export const TITULOS_TIPO = Object.freeze({
  nodo: 'Cuadros del mapa',
  proceso: 'Procesos de la base',
  diagrama: 'Diagramas',
  area: 'Áreas',
  linea: 'Líneas de negocio',
  cliente: 'Clientes',
  rol: 'Roles',
  persona: 'Personas',
  proyecto: 'Proyectos',
  sistema: 'Sistemas',
  hueco: 'Puntos por confirmar',
  carril: 'Columnas y bloques de los diagramas',
});

/** El plural de cada grupo: `[singular, plural]`. */
export const PLURALES_TIPO = Object.freeze({
  nodo: ['cuadro', 'cuadros'],
  proceso: ['proceso', 'procesos'],
  diagrama: ['diagrama', 'diagramas'],
  area: ['área', 'áreas'],
  linea: ['línea de negocio', 'líneas de negocio'],
  cliente: ['cliente', 'clientes'],
  rol: ['rol', 'roles'],
  persona: ['persona', 'personas'],
  proyecto: ['proyecto', 'proyectos'],
  sistema: ['sistema', 'sistemas'],
  hueco: ['punto por confirmar', 'puntos por confirmar'],
  carril: ['columna o bloque', 'columnas y bloques'],
});

/** Los cuatro estados de la procedencia de una ficha (ítem 21, nivel «entrada»). */
export const PROCEDENCIA_COMPLETA = 'completa';
export const PROCEDENCIA_SIN_FUENTE = 'sin-fuente';
export const PROCEDENCIA_FUENTE_INCOMPLETA = 'fuente-incompleta';
export const PROCEDENCIA_SIN_PUBLICAR = 'sin-publicar';

/** Los cuatro valores, en una lista (la puerta los cuenta). */
export const PROCEDENCIAS = Object.freeze([
  PROCEDENCIA_COMPLETA,
  PROCEDENCIA_SIN_FUENTE,
  PROCEDENCIA_FUENTE_INCOMPLETA,
  PROCEDENCIA_SIN_PUBLICAR,
]);

/** El rótulo de lo que no tiene documento (respuesta 2A del dueño · D18). */
export const ROTULO_SIN_DOCUMENTAR = 'Sin documentar';

/**
 * El estado de la fuente de una ficha.
 *
 * @param {string} fuente
 * @param {string} corte
 * @returns {'completa'|'sin-fuente'|'fuente-incompleta'}
 */
export function procedenciaDe(fuente, corte) {
  const tieneFuente = Boolean(String(fuente ?? '').trim());
  const tieneCorte = Boolean(String(corte ?? '').trim());
  if (!tieneFuente) return PROCEDENCIA_SIN_FUENTE;
  if (!tieneCorte) return PROCEDENCIA_FUENTE_INCOMPLETA;
  return PROCEDENCIA_COMPLETA;
}

/**
 * El rótulo que se escribe en pantalla cuando a una ficha le falta el
 * documento. **No es «sin confirmar»**: son dos cosas distintas (D18) y el
 * dueño lo decidió así (respuesta 2A).
 */
export function sinDocumentar(entrada) {
  return entrada?.procedencia !== PROCEDENCIA_COMPLETA;
}

/**
 * El título de un grupo con su número: «120 cuadros», «1 proceso».
 *
 * @param {string} tipo
 * @param {number} numero
 * @returns {string}
 */
export function tituloDeGrupo(tipo, numero) {
  const par = PLURALES_TIPO[tipo] ?? ['', ''];
  const total = Number.isFinite(numero) ? numero : 0;
  return `${total} ${total === 1 ? par[0] : par[1]}`;
}

// ─────────────────────────────────────────────────────────────────────────
// La regla de emparejamiento (Anexo A)
// ─────────────────────────────────────────────────────────────────────────

/** Las palabras vacías que se sacan antes de comparar (Anexo A.2). */
export const PALABRAS_VACIAS = Object.freeze([
  'de', 'la', 'el', 'los', 'las', 'y', 'a', 'al', 'en', 'un', 'una', 'que',
  'para', 'con', 'por', 'su', 'sus', 'se', 'lo', 'e', 'o', 'más', 'sin',
  'cada', 'sobre', 'tras', 'ante', 'entre', 'es', 'son',
]);

const VACIAS = new Set(PALABRAS_VACIAS.map((palabra) => palabra.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));

/**
 * Deja una palabra en singular.
 *
 * Es una regla **mecánica** y corta: `bots` → `bot`, `clientes` → `cliente`,
 * `playbooks` → `playbook`. No es un lemmatizador: no inventa nada, solo
 * quita la `s` final (o la `es` final) de las palabras que la llevan.
 */
export function singular(palabra) {
  const texto = String(palabra ?? '');
  if (texto.length > 3 && texto.endsWith('ces')) return `${texto.slice(0, -3)}c`;
  if (texto.length > 3 && texto.endsWith('es')) return `${texto.slice(0, -2)}e`;
  if (texto.length > 2 && texto.endsWith('s') && !texto.endsWith('ss')) return texto.slice(0, -1);
  return texto;
}

/**
 * Normaliza un nombre para compararlo (Anexo A.2, paso 2).
 *
 * @param {string} texto
 * @param {{ quitarBot?: boolean }} [opciones] `quitarBot` saca la palabra
 *   «bot» de los dos lados (es lo que hace la regla R2).
 * @returns {string} las palabras normalizadas, **ordenadas** (el orden no
 *   importa: dos nombres son el mismo si sus palabras son las mismas).
 */
export function normalizarNombre(texto, { quitarBot = false } = {}) {
  const plano = String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const palabras = plano
    .split(/\s+/)
    .filter(Boolean)
    .filter((palabra) => !VACIAS.has(palabra))
    .filter((palabra) => !(quitarBot && palabra === 'bot'))
    .map(singular);
  return [...new Set(palabras)].sort().join(' ');
}

/**
 * El índice de Jaccard de dos nombres normalizados: las palabras que
 * comparten, dividido por las que tienen en total.
 */
export function jaccard(uno, otro) {
  const a = new Set(String(uno ?? '').split(' ').filter(Boolean));
  const b = new Set(String(otro ?? '').split(' ').filter(Boolean));
  if (!a.size || !b.size) return 0;
  const comunes = [...a].filter((palabra) => b.has(palabra)).length;
  const total = new Set([...a, ...b]).size;
  return total ? comunes / total : 0;
}

/**
 * El título del mapa **sin el código** («AL-1 · Alianzas y referidos» →
 * «Alianzas y referidos»). El código **no es parte del nombre**: sin este
 * paso la regla da 45 parejas en vez de 49 (Anexo A.4).
 */
export function tituloSinCodigo(nodo) {
  const titulo = String(nodo?.title ?? '');
  const codigo = String(nodo?.shortTitle ?? '').trim();
  if (codigo && titulo.startsWith(`${codigo} · `)) return titulo.slice(codigo.length + 3).trim();
  return titulo.trim();
}

/**
 * La **única** excepción documentada de la regla: el mapa llama «SaaS
 * restaurantes» a la línea que la base llama «SaaS Resto». La evidencia está
 * en el propio repo: esa línea del mapa lleva el bot «Bot Resto SaaS».
 */
export const EXCEPCION_LINEAS = Object.freeze({
  'line-restaurantes': 'linea-saas-resto',
});

// ─────────────────────────────────────────────────────────────────────────
// Las fichas
// ─────────────────────────────────────────────────────────────────────────

/** Los nodos del mapa, en el orden en que los da el grafo. */
function nodosDelMapa(mapa) {
  if (Array.isArray(mapa)) return mapa;
  if (Array.isArray(mapa?.nodes)) return mapa.nodes;
  return [];
}

/** La lista de una colección de la base (o una lista vacía). */
function coleccion(base, clave) {
  const lista = base?.[clave];
  return Array.isArray(lista) ? lista : [];
}

/** Un texto limpio (sin `undefined` ni `null`). */
function texto(valor) {
  return String(valor ?? '').trim();
}

/**
 * La clave única de una ficha: `tipo:id`. Dos fichas nunca colisionan.
 */
export function claveDe(entrada) {
  return `${entrada.tipo}:${entrada.id}`;
}

/** Las 120 fichas del mapa. */
function fichasNodo(nodo, descartadas) {
  const id = texto(nodo?.id);
  const titulo = texto(nodo?.title);
  const fuente = texto(nodo?.source);
  return {
    entrada: {
      tipo: 'nodo',
      id,
      titulo,
      resumen: texto(nodo?.desc),
      // La ruta del mapa es `#proceso/<id>` (sin barra después de la
      // almohadilla: es lo que el enrutador entiende).
      ruta: id ? `#proceso/${encodeURIComponent(id)}` : null,
      fuente,
      corte: texto(nodo?.corte),
      estado: texto(nodo?.status),
      procedencia: procedenciaDe(fuente, texto(nodo?.corte)),
    },
    empareja: {
      claseNodo: texto(nodo?.type),
      tituloSinCodigo: tituloSinCodigo(nodo),
    },
  };
}

/** Las 45 fichas de los procesos de la base (con su `detalle`). */
function fichasProceso(proceso) {
  const fuente = texto(proceso?.fuente);
  const corte = texto(proceso?.corte);
  return {
    entrada: {
      tipo: 'proceso',
      id: texto(proceso?.id),
      titulo: texto(proceso?.nombre),
      resumen: texto(proceso?.descripcion),
      ruta: null,
      fuente,
      corte,
      estado: texto(proceso?.estado),
      procedencia: procedenciaDe(fuente, corte),
      // Los seis campos que ya existen en `procesos.json`: **no** son
      // entradas aparte (si lo fueran, el número de fichas subiría).
      detalle: {
        objetivo: texto(proceso?.objetivo),
        disparador: texto(proceso?.disparador),
        resultado: texto(proceso?.resultado),
        carriles: Array.isArray(proceso?.carriles) ? [...proceso.carriles] : [],
        kpis: Array.isArray(proceso?.kpis) ? [...proceso.kpis] : [],
        sistemas: Array.isArray(proceso?.sistemasIds) ? [...proceso.sistemasIds] : [],
      },
    },
    empareja: { semilla: texto(proceso?.semilla) },
  };
}

/** Las 16 fichas de los diagramas. */
function fichasDiagrama(diagrama) {
  const id = texto(diagrama?.id);
  const area = texto(diagrama?.area);
  return {
    entrada: {
      tipo: 'diagrama',
      id,
      titulo: texto(diagrama?.titulo),
      resumen: area ? `Diagrama de ${area}` : 'Diagrama',
      ruta: id ? `#/bpmn/${encodeURIComponent(id)}` : null,
      // El `fuente` y el `corte` del catálogo están **a nivel de fichero**
      // (`src/bpmn/seeds/index.json`) y `cargarCatalogo()` los descarta:
      // por eso estas 16 fichas no tienen procedencia.
      fuente: '',
      corte: '',
      estado: texto(diagrama?.estado),
      procedencia: PROCEDENCIA_SIN_FUENTE,
    },
    empareja: { archivo: texto(diagrama?.archivo) },
  };
}

/** Una ficha de la base (área, línea, cliente, rol, persona, proyecto, sistema). */
function fichasRegistro(tipo, registro) {
  const fuente = texto(registro?.fuente);
  const corte = texto(registro?.corte);
  return {
    entrada: {
      tipo,
      id: texto(registro?.id),
      titulo: texto(registro?.nombre),
      resumen: texto(registro?.descripcion),
      ruta: null,
      fuente,
      corte,
      estado: texto(registro?.estado),
      procedencia: procedenciaDe(fuente, corte),
    },
    empareja: {},
  };
}

/** Una ficha de hueco («sin confirmar»: el índice **no rellena**). */
function fichasHueco(hueco) {
  const fuente = texto(hueco?.fuente);
  const corte = texto(hueco?.corte);
  return {
    entrada: {
      tipo: 'hueco',
      id: texto(hueco?.id),
      titulo: texto(hueco?.titulo),
      resumen: texto(hueco?.detalle),
      ruta: null,
      fuente,
      corte,
      estado: texto(hueco?.estado) || 'sin confirmar',
      procedencia: procedenciaDe(fuente, corte),
    },
    empareja: {},
  };
}

/**
 * Las 12 fichas de los nombres de carril.
 *
 * Un nombre de carril **no** tiene fecha propia: muestra el `corte` del
 * proceso que lo nombra (la más reciente, si aparece en varios). **No se
 * inventa ninguna fecha de revisión.**
 */
function fichasCarril(nombres, procesos) {
  const fichas = [];
  for (const nombre of nombres) {
    const dito = texto(nombre);
    if (!dito) continue;
    const nombradores = procesos.filter((proceso) => {
      const lista = Array.isArray(proceso?.carrilPendientes) ? proceso.carrilPendientes : [];
      return lista.some((item) => texto(item) === dito);
    });
    const conCorte = nombradores
      .filter((proceso) => texto(proceso?.corte))
      .sort((uno, otro) => texto(otro.corte).localeCompare(texto(uno.corte)));
    const primero = conCorte[0] ?? nombradores[0] ?? null;
    const fuente = texto(primero?.fuente);
    const corte = texto(primero?.corte);
    fichas.push({
      entrada: {
        tipo: 'carril',
        id: dito,
        titulo: dito,
        resumen: nombradores.length
          ? `Lo nombran: ${nombradores.map((proceso) => texto(proceso?.nombre)).filter(Boolean).join(', ')}`
          : '',
        ruta: null,
        fuente,
        corte,
        // Un carril **no** tiene responsable con nombre: sale «sin confirmar».
        estado: 'sin confirmar',
        procedencia: procedenciaDe(fuente, corte),
      },
      empareja: {},
    });
  }
  return fichas;
}

// ─────────────────────────────────────────────────────────────────────────
// Las piezas (Anexo A)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Empareja las fichas con la regla del Anexo A y devuelve las piezas.
 *
 * @param {Array<{entrada: object, empareja: object}>} fichas
 * @returns {{ piezas: object[], parejas: Array<{regla: string, a: string, b: string}> }}
 *   `parejas` son las parejas **exactas** que produjo la regla (con su
 *   regla), para que la prueba las pueda comparar una por una.
 */
export function armarPiezas(fichas) {
  const porClave = new Map();
  for (const ficha of fichas) porClave.set(claveDe(ficha.entrada), ficha);

  const parejas = [];

  // R1 · la semilla: un proceso de la base y un diagrama son la misma pieza
  // si el campo `semilla` del proceso es **exactamente** el nombre del
  // fichero `.bpmn` del diagrama.
  for (const ficha of fichas) {
    const semilla = ficha.empareja?.semilla;
    if (!semilla) continue;
    for (const otra of fichas) {
      if (otra.entrada.tipo !== 'diagrama') continue;
      if (otra.empareja?.archivo !== semilla) continue;
      parejas.push({ a: ficha, b: otra, regla: 'R1' });
    }
  }

  // R2 · `rol-bot-`: un nodo `bot` del mapa y un rol de la base son la misma
  // pieza si el rol **empieza por `rol-bot-`** y sus nombres normalizados
  // son iguales (quitando la palabra «bot» de los dos lados).
  for (const ficha of fichas) {
    if (ficha.empareja?.claseNodo !== 'bot') continue;
    const nombre = normalizarNombre(ficha.entrada.titulo, { quitarBot: true });
    if (!nombre) continue;
    for (const otra of fichas) {
      if (otra.entrada.tipo !== 'rol') continue;
      if (!String(otra.entrada.id).startsWith('rol-bot-')) continue;
      if (normalizarNombre(otra.entrada.titulo, { quitarBot: true }) !== nombre) continue;
      parejas.push({ a: ficha, b: otra, regla: 'R2' });
    }
  }

  // R3 · líneas: un nodo `line` del mapa y una línea de negocio de la base
  // son la misma pieza si sus nombres normalizados son iguales. Con **una
  // excepción documentada** («SaaS restaurantes» ↔ «SaaS Resto»).
  for (const ficha of fichas) {
    if (ficha.empareja?.claseNodo !== 'line') continue;
    const nombre = normalizarNombre(ficha.entrada.titulo);
    for (const otra of fichas) {
      if (otra.entrada.tipo !== 'linea') continue;
      const mismo = nombre && nombre === normalizarNombre(otra.entrada.titulo);
      const excepcion = EXCEPCION_LINEAS[ficha.entrada.id] === otra.entrada.id;
      if (!mismo && !excepcion) continue;
      parejas.push({ a: ficha, b: otra, regla: excepcion && !mismo ? 'R3-excepcion' : 'R3' });
    }
  }

  // R4 y R5 · títulos: un proceso del mapa (los 49 de `processRows`) y un
  // proceso de la base son la misma pieza si sus títulos normalizados son
  // idénticos (R4), o si uno contiene al otro o sus palabras coinciden en
  // ≥ 0,5 de su unión (R5).
  for (const ficha of fichas) {
    if (ficha.empareja?.claseNodo !== 'process') continue;
    const nombre = normalizarNombre(ficha.empareja.tituloSinCodigo);
    if (!nombre) continue;
    for (const otra of fichas) {
      if (otra.entrada.tipo !== 'proceso') continue;
      const otro = normalizarNombre(otra.entrada.titulo);
      if (!otro) continue;
      if (nombre === otro) {
        parejas.push({ a: ficha, b: otra, regla: 'R4' });
        continue;
      }
      const contiene = nombre.includes(otro) || otro.includes(nombre);
      const indice = jaccard(nombre, otro);
      if (contiene || indice >= 0.5) parejas.push({ a: ficha, b: otra, regla: 'R5' });
    }
  }

  // Las piezas son las **componentes conexas** de las parejas: dos fichas
  // están en la misma pieza si hay una cadena de parejas que las une.
  const padre = new Map();
  const buscar = (clave) => {
    let actual = clave;
    while (padre.get(actual) !== actual) {
      padre.set(actual, padre.get(padre.get(actual)));
      actual = padre.get(actual);
    }
    return actual;
  };
  const unir = (uno, otro) => {
    const a = buscar(uno);
    const b = buscar(otro);
    if (a !== b) padre.set(a, b);
  };
  for (const ficha of fichas) padre.set(claveDe(ficha.entrada), claveDe(ficha.entrada));
  for (const pareja of parejas) {
    unir(claveDe(pareja.a.entrada), claveDe(pareja.b.entrada));
  }

  const grupos = new Map();
  for (const ficha of fichas) {
    const raiz = buscar(claveDe(ficha.entrada));
    if (!grupos.has(raiz)) grupos.set(raiz, { formas: [], reglas: new Set() });
    grupos.get(raiz).formas.push(ficha.entrada);
  }
  for (const pareja of parejas) {
    const raiz = buscar(claveDe(pareja.a.entrada));
    grupos.get(raiz).reglas.add(pareja.regla);
  }

  // El orden de las piezas es el de las fichas: el primero que aparece.
  const piezas = [];
  const vistos = new Set();
  for (const ficha of fichas) {
    const raiz = buscar(claveDe(ficha.entrada));
    if (vistos.has(raiz)) continue;
    vistos.add(raiz);
    const grupo = grupos.get(raiz);
    piezas.push({
      id: raiz,
      titulo: grupo.formas[0]?.titulo ?? raiz,
      formas: grupo.formas,
      reglas: [...grupo.reglas],
    });
  }
  return {
    piezas,
    parejas: parejas.map((pareja) => ({
      regla: pareja.regla,
      a: claveDe(pareja.a.entrada),
      b: claveDe(pareja.b.entrada),
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// El índice
// ─────────────────────────────────────────────────────────────────────────

/**
 * Arma el índice de la empresa.
 *
 * @param {object} [datos]
 * @param {object|Array} [datos.mapa] el grafo del mapa (`{nodes, edges}`) o
 *   la lista de nodos; **local**, sin red
 * @param {object} [datos.base] la base compuesta (las once colecciones)
 * @param {Array} [datos.catalogo] los diagramas de `src/bpmn/seeds/index.json`
 * @param {Array} [datos.huecos] los huecos; por defecto, los del módulo local
 * @returns {{
 *   entradas: object[],
 *   porTipo: Record<string, object[]>,
 *   piezas: object[],
 *   descartadas: Array<{tipo: string, id: string, motivo: string}>,
 *   sinDocumentar: object[],
 *   resumen: object,
 * }}
 */
export function construirIndice({ mapa, base, catalogo, huecos } = {}) {
  const descartadas = [];
  const fichas = [];

  // 1 · los cuadros del mapa (120).
  for (const nodo of nodosDelMapa(mapa)) {
    const ficha = fichasNodo(nodo, descartadas);
    if (!ficha.entrada.titulo) {
      descartadas.push({ tipo: 'nodo', id: ficha.entrada.id, motivo: 'sin-titulo' });
      continue;
    }
    fichas.push(ficha);
  }

  // 2 · los procesos de la base (45).
  const procesos = coleccion(base, 'proceso');
  for (const proceso of procesos) {
    const ficha = fichasProceso(proceso);
    if (!ficha.entrada.titulo) {
      descartadas.push({ tipo: 'proceso', id: ficha.entrada.id, motivo: 'sin-titulo' });
      continue;
    }
    fichas.push(ficha);
  }

  // 3 · los diagramas (16).
  for (const diagrama of Array.isArray(catalogo) ? catalogo : []) {
    const ficha = fichasDiagrama(diagrama);
    if (!ficha.entrada.titulo) {
      descartadas.push({ tipo: 'diagrama', id: ficha.entrada.id, motivo: 'sin-titulo' });
      continue;
    }
    fichas.push(ficha);
  }

  // 4 · las siete colecciones de la base.
  for (const [tipo, clave] of [
    ['area', 'area'],
    ['linea', 'lineaNegocio'],
    ['cliente', 'cliente'],
    ['rol', 'rol'],
    ['persona', 'persona'],
    ['proyecto', 'proyecto'],
    ['sistema', 'sistema'],
  ]) {
    for (const registro of coleccion(base, clave)) {
      const ficha = fichasRegistro(tipo, registro);
      if (!ficha.entrada.titulo) {
        descartadas.push({ tipo, id: ficha.entrada.id, motivo: 'sin-titulo' });
        continue;
      }
      fichas.push(ficha);
    }
  }

  // 5 · los huecos (21): vienen con su fuente y su corte.
  const listaHuecos = huecos === undefined ? PENDIENTES : huecos;
  for (const hueco of Array.isArray(listaHuecos) ? listaHuecos : []) {
    const ficha = fichasHueco(hueco);
    if (!ficha.entrada.titulo) {
      descartadas.push({ tipo: 'hueco', id: ficha.entrada.id, motivo: 'sin-titulo' });
      continue;
    }
    fichas.push(ficha);
  }

  // 6 · los nombres de carril (12): los nombres únicos de
  // `base.proceso[].carrilPendientes`.
  const nombresCarril = new Set();
  for (const proceso of procesos) {
    const lista = Array.isArray(proceso?.carrilPendientes) ? proceso.carrilPendientes : [];
    for (const nombre of lista) {
      const texto = String(nombre ?? '').trim();
      if (texto) nombresCarril.add(texto);
    }
  }
  for (const ficha of fichasCarril([...nombresCarril], procesos)) {
    if (!ficha.entrada.titulo) {
      descartadas.push({ tipo: 'carril', id: ficha.entrada.id, motivo: 'sin-titulo' });
      continue;
    }
    fichas.push(ficha);
  }

  const entradas = fichas.map((ficha) => ficha.entrada);

  const porTipo = {};
  for (const tipo of TIPOS_INDICE) porTipo[tipo] = [];
  for (const entrada of entradas) {
    if (!porTipo[entrada.tipo]) porTipo[entrada.tipo] = [];
    porTipo[entrada.tipo].push(entrada);
  }

  const { piezas, parejas } = armarPiezas(fichas);

  // Lo que no tiene documento (respuesta 2A del dueño · D18): las fichas
  // **sin `fuente` y sin `corte`**. Con los datos de hoy son **136** (los
  // 120 cuadros del mapa y los 16 diagramas).
  const sinDocumentarEntradas = entradas.filter((entrada) => sinDocumentar(entrada));

  const porProcedencia = {};
  for (const procedencia of PROCEDENCIAS) porProcedencia[procedencia] = 0;
  for (const entrada of entradas) {
    porProcedencia[entrada.procedencia] = (porProcedencia[entrada.procedencia] ?? 0) + 1;
  }

  // Las fichas que describen una pieza que ya aparece en otra parte.
  const conVariasFormas = piezas.filter((pieza) => pieza.formas.length > 1);

  const resumen = {
    fichas: entradas.length,
    piezas: piezas.length,
    porTipo: Object.fromEntries(TIPOS_INDICE.map((tipo) => [tipo, porTipo[tipo].length])),
    porProcedencia,
    sinDocumentar: sinDocumentarEntradas.length,
    fichasConVariasFormas: conVariasFormas.reduce((suma, pieza) => suma + pieza.formas.length, 0),
    piezasConVariasFormas: conVariasFormas.length,
    descartadas: descartadas.length,
  };

  return { entradas, porTipo, piezas, parejas, descartadas, sinDocumentar: sinDocumentarEntradas, resumen };
}

/**
 * Las rutas que el enrutador no entiende. Con los datos de hoy son **0**:
 * el índice **no inventa ninguna ruta** (ítem 73).
 *
 * @param {object} indice
 * @returns {Array<{tipo: string, id: string, ruta: string}>}
 */
export function rutasNoSoportadas(indice) {
  const rutas = [];
  for (const entrada of indice?.entradas ?? []) {
    if (!entrada.ruta) continue;
    if (!RUTAS_SOPORTADAS.some((ruta) => ruta.patron.test(entrada.ruta))) {
      rutas.push({ tipo: entrada.tipo, id: entrada.id, ruta: entrada.ruta });
    }
  }
  return rutas;
}

/**
 * Las piezas que casan con una palabra.
 *
 * Una pieza casa si **alguna de sus formas** casa: el buscador muestra
 * **un resultado por pieza** (respuesta 1A del dueño).
 *
 * @param {object} indice
 * @param {string} consulta
 * @returns {object[]} las piezas que casan
 */
export function piezasQueCasan(indice, consulta) {
  const texto = String(consulta ?? '').trim().toLowerCase();
  if (!texto) return [];
  const coincide = (entrada) => {
    const titulo = String(entrada?.titulo ?? '').toLowerCase();
    if (titulo.includes(texto)) return true;
    const id = String(entrada?.id ?? '').toLowerCase();
    return id.includes(texto);
  };
  return (indice?.piezas ?? []).filter((pieza) => pieza.formas.some(coincide));
}
