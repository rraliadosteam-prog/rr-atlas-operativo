/**
 * La configuración de las puertas (fase 2 · ítems 78 y 79).
 *
 * ## Qué es
 *
 * Las puertas nuevas de la fase 2 (`verificar:cobertura` y
 * `verificar:avisos`) se pueden poner en **dos modos**:
 *
 * · **aviso**: la puerta dice qué falta, escribe su evidencia y **sale con
 *   0**. Sirve para probar la puerta sin romper el CI.
 * · **bloqueo**: la puerta dice qué falta y **sale con 1**. Es el modo que
 *   convierte «avisa a Rosas» en regla.
 *
 * ## Por qué el modo vive en un fichero aparte
 *
 * El modo es una **decisión**, no una constante clavada en el script: quien
 * cambia el modo tiene que poder ver el cambio en el diff (y el diff es lo
 * que la puerta de avisos lee). Por eso está en un fichero **versionado**,
 * con una versión propia.
 *
 * ## El contrato
 *
 * · `null` = **avisa** (no bloquea). Es el valor por defecto.
 * · `'bloqueo'` = **bloquea** (sale con 1).
 * · `'aviso'` = lo mismo que `null`, escrito de forma explícita.
 *
 * Los dos modos imprimen **en cada ejecución** en qué modo están: nadie
 * tiene que abrir el script para saberlo.
 */

/** La versión del formato de la configuración (si cambia, se lee otra vez). */
export const VERSION_PUERTAS = 1;

/** El modo que avisa y no bloquea. */
export const MODO_AVISO = 'aviso';

/** El modo que avisa y bloquea (sale con 1). */
export const MODO_BLOQUEO = 'bloqueo';

/**
 * La configuración: id de puerta → modo.
 *
 * `null` = avisa. Las dos puertas de la fase 2 arrancan **avisando**: la
 * primera semana con la puerta en verde se cambia a `'bloqueo'` con un
 * commit propio, y ese commit es la prueba de que el modo se decide
 * delante y no por accidente.
 */
export const PUERTAS = Object.freeze({
  cobertura: null,
  avisos: null,
});

/**
 * El modo de una puerta.
 *
 * @param {string} id 'cobertura' o 'avisos'
 * @returns {'aviso'|'bloqueo'}
 */
export function modoDePuerta(id) {
  const valor = PUERTAS[id];
  if (valor === MODO_BLOQUEO) return MODO_BLOQUEO;
  return MODO_AVISO;
}

/**
 * ¿Esta puerta bloquea (sale con 1) o solo avisa?
 *
 * @param {string} id
 * @returns {boolean}
 */
export function bloqueaPuerta(id) {
  return modoDePuerta(id) === MODO_BLOQUEO;
}

/**
 * El texto del modo, tal como se imprime en cada ejecución.
 *
 * @param {string} id
 * @returns {string} «modo: aviso» o «modo: bloqueo»
 */
export function etiquetaDeModo(id) {
  return bloqueaPuerta(id) ? 'modo: bloqueo' : 'modo: aviso';
}
