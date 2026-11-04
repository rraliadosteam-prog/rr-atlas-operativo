/**
 * Un solo sitio para los fallos del Atlas (fase 2 · ítem 86).
 *
 * Antes de la fase 2 el repo no tenía **ni una** línea de `console.` en
 * `src/`: los fallos se resolvían en silencio (o, peor, con un `0` en
 * pantalla). Aquí queda el rastro: una sola línea por degradación, con un
 * prefijo que se puede buscar (`[atlas]`), el origen, el mensaje y los datos
 * en JSON.
 *
 * La forma es literal:
 *
 *   [atlas] base · no se pudo cargar la base (HTTP 404) · {"fuente":"clientes.json"}
 *   [atlas] indice · una entrada sin titulo · {"descartadas":1}
 *
 * Si no hay datos, la línea **no** lleva el separador final:
 *
 *   [atlas] base · no se pudo cargar la base (HTTP 0)
 *
 * Dos niveles, y solo dos:
 *
 * · `aviso` (el de por defecto): algo **no se pudo** hacer — una fuente que
 *   no llegó. Va a `console.warn`.
 * · `error`: algo llegó pero está **mal** — la fuente llegó y le falta una
 *   clave. Va a `console.error`.
 *
 * `registrar()` no lanza y no devuelve nada: registra y sigue.
 */

/** Los dos niveles de la tabla de estados de la fase 2. */
export const NIVELES = Object.freeze({ aviso: 'aviso', error: 'error' });

/** Prefijo de todas las líneas: es lo que se busca en la consola. */
export const PREFIJO = '[atlas]';

/**
 * El nivel que corresponde a cada estado de grupo (`sin-fuente`,
 * `fuente-incompleta`, `fuente-vazia`).
 *
 * · `sin-fuente`: la fuente **no llegó** → aviso (no es culpa del dato).
 * · `fuente-incompleta`: la fuente **llegó pero le falta una clave** →
 *   error (algo llegó y está mal).
 * · `fuente-vazia`: la fuente llegó y trae la clave con cero elementos →
 *   aviso (el 0 es un dato, no un fallo).
 */
export function nivelParaEstado(estado) {
  return estado === 'fuente-incompleta' ? NIVELES.error : NIVELES.aviso;
}

/**
 * Escribe **una** línea con el prefijo `[atlas]`.
 *
 * @param {string} origen  de dónde viene el fallo («base», «indice»…)
 * @param {string} mensaje qué pasó, en una frase
 * @param {object} [datos] detalles; si es `undefined`, la línea no lleva el
 *   separador final
 * @param {'aviso'|'error'} [nivel] `aviso` por defecto
 * @returns {void}
 */
export function registrar(origen, mensaje, datos, nivel = NIVELES.aviso) {
  const linea = datos === undefined
    ? `${PREFIJO} ${origen} · ${mensaje}`
    : `${PREFIJO} ${origen} · ${mensaje} · ${JSON.stringify(datos)}`;
  if (nivel === NIVELES.error) console.error(linea);
  else console.warn(linea);
}
