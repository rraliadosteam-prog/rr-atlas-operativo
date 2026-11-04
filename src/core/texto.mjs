/**
 * Texto de presentación del Atlas (fase 2 · ítem 23).
 *
 * Aquí viven las dos cosas de texto que se usan en más de un sitio:
 *
 * 1. `neutralizar()`: la capa que **tapa los marcadores** de las semillas
 *    (`[CIFRA]`, `CLIENTE_A`…`CLIENTE_E`, `PERSONA_1`…`PERSONA_4`) cuando se
 *    pinta el lienzo. Solo afecta a la **presentación**: el XML y el lienzo
 *    conservan el nombre original. Es una capa **aparte** del filtro de
 *    material sensible (`findSensitive`, `src/core/process-model.mjs`): una
 *    lista dice «qué se tapa al pintar» y la otra «qué es material delicado».
 *    No se fusionan.
 *
 * 2. `separarNotas()`: la **una sola copia** de la regla que separa la nota
 *    de la **fuente** y del **corte**. Antes vivía duplicada, con el mismo
 *    código, en `src/app/bpmn-view.mjs` y `src/bpmn/entry.mjs`.
 *
 * La regla de «Fuente:» y «Corte:», escrita para que no haya dos versiones:
 *
 * > **Etiqueta** = la palabra `fuente` o `corte` (en mayúscula o minúscula)
 * > **pegada a los dos puntos** (se admite **un** espacio entre la palabra y
 * > los dos puntos: `fuente :`), **y** solo cuenta si está **al principio de
 * > una línea** **o** **precedida por un terminador de frase** (`.` `;` `!`
 * > `?`) **y un espacio**.
 * > La etiqueta se extiende **hasta el final de la línea**.
 * > Si en la misma línea hay **dos** etiquetas del mismo tipo, **gana la
 * > primera**.
 * > Lo que quede después de quitar las etiquetas es la nota; el texto **no se
 * > inventa ni se completa** (el valor conserva su punto final tal cual).
 * > **La palabra tiene que ser la palabra entera**: `fuentes:` **no** es una
 * > etiqueta, y `corte` dentro de `sync_corte.py` tampoco.
 */

/**
 * La lista canónica de lo que se neutraliza al pintar.
 *
 * Los marcadores van **desnudos** en los ficheros (`CLIENTE_A`,
 * `PERSONA_1`); la forma con corchetes (`[CIFRA]`) es la que aparece en los
 * textos de documentación. El emparejamiento es de **palabra completa**:
 * `CLIENTE_AA` no es `CLIENTE_A`.
 */
export const MARCADORES = Object.freeze([
  { id: '[CIFRA]', patron: /(?<![A-Za-z0-9_])\[\s*CIFRA\s*\](?![A-Za-z0-9_])/g, sustituto: 'importe sin cifras' },
  { id: 'CLIENTE_A', patron: /\bCLIENTE_A\b/g, sustituto: 'cliente A' },
  { id: 'CLIENTE_B', patron: /\bCLIENTE_B\b/g, sustituto: 'cliente B' },
  { id: 'CLIENTE_C', patron: /\bCLIENTE_C\b/g, sustituto: 'cliente C' },
  { id: 'CLIENTE_D', patron: /\bCLIENTE_D\b/g, sustituto: 'cliente D' },
  { id: 'CLIENTE_E', patron: /\bCLIENTE_E\b/g, sustituto: 'cliente E' },
  { id: 'PERSONA_1', patron: /\bPERSONA_1\b/g, sustituto: 'persona sin identificar' },
  { id: 'PERSONA_2', patron: /\bPERSONA_2\b/g, sustituto: 'persona sin identificar' },
  { id: 'PERSONA_3', patron: /\bPERSONA_3\b/g, sustituto: 'persona sin identificar' },
  { id: 'PERSONA_4', patron: /\bPERSONA_4\b/g, sustituto: 'persona sin identificar' },
]);

/**
 * Tapa los marcadores de un texto para poderlo pintar.
 *
 * @param {string} texto
 * @returns {{ texto: string, marcadoresPresentes: string[] }} el texto
 *   neutralizado y los marcadores que se encontraron (en el orden de
 *   `MARCADORES`).
 */
export function neutralizar(texto) {
  const original = String(texto ?? '');
  let salida = original;
  const marcadoresPresentes = [];
  for (const marcador of MARCADORES) {
    // `match` con una regex global no deja `lastIndex` a medias: se puede
    // volver a usar la misma regex sin sorpresas.
    if (!salida.match(marcador.patron)) continue;
    marcadoresPresentes.push(marcador.id);
    salida = salida.replace(marcador.patron, marcador.sustituto);
  }
  return { texto: salida, marcadoresPresentes };
}

/** Las etiquetas que la regla entiende: la palabra entera, con dos puntos. */
const RE_ETIQUETA = /(\*{1,2}|_{1,2})?(fuente|corte)[ \t]*:/gi;
/** Un terminador de frase seguido de espacio: «… . Fuente: x». */
const RE_TERMINADOR = /[.;!?][ \t]+$/;

/**
 * Busca las etiquetas válidas de una línea.
 *
 * @returns {Array<{ etiqueta: string, inicio: number, fin: number, valor: string }>}
 */
function etiquetasDe(linea) {
  const candidatas = [];
  RE_ETIQUETA.lastIndex = 0;
  let coincidencia = RE_ETIQUETA.exec(linea);
  while (coincidencia) {
    const antes = linea.slice(0, coincidencia.index);
    // La etiqueta solo cuenta al principio de la línea (con el markdown
    // delante) o tras un terminador de frase y un espacio.
    if (antes.trim() === '' || RE_TERMINADOR.test(antes)) {
      candidatas.push({
        etiqueta: coincidencia[2].toLowerCase(),
        inicio: coincidencia.index,
        fin: coincidencia.index + coincidencia[0].length,
        valor: linea.slice(coincidencia.index + coincidencia[0].length),
      });
    }
    coincidencia = RE_ETIQUETA.exec(linea);
  }
  return candidatas;
}

/** Limpia el valor de una etiqueta: nada de markdown ni espacios de más. */
function limpiarValor(valor) {
  return String(valor ?? '')
    .trimStart()
    .replace(/\s+$/, '')
    .replace(/[*_]+\s*$/, '')
    .replace(/\s+$/, '');
}

/**
 * Separa la nota de la fuente y del corte.
 *
 * @param {string} texto la documentación del nodo
 * @returns {{ notas: string, fuente: string, corte: string }}
 */
export function separarNotas(texto) {
  const lineas = [];
  let fuente = '';
  let corte = '';
  for (const linea of String(texto ?? '').split('\n')) {
    const candidatas = etiquetasDe(linea);
    if (!candidatas.length) {
      lineas.push(linea);
      continue;
    }
    // El valor de una etiqueta termina donde empieza la siguiente etiqueta
    // de la misma línea (la etiqueta se extiende hasta el final de la línea).
    for (const [indice, candidata] of candidatas.entries()) {
      const siguiente = candidatas[indice + 1];
      const bruto = siguiente ? linea.slice(candidata.fin, siguiente.inicio) : candidata.valor;
      const valor = limpiarValor(bruto);
      if (candidata.etiqueta === 'fuente' && !fuente) fuente = valor;
      if (candidata.etiqueta === 'corte' && !corte) corte = valor;
    }
    // Lo que queda de la línea es la nota (la etiqueta se la come entera).
    const resto = linea.slice(0, candidatas[0].inicio).trimEnd();
    if (resto) lineas.push(resto);
  }
  return { notas: lineas.join('\n').trim(), fuente, corte };
}
