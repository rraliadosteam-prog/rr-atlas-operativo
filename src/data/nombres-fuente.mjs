/**
 * El «de dónde sale» en lenguaje humano (fase 2 · ítem 95).
 *
 * Los valores reales del campo `fuente` **no son rutas que alguien pueda
 * abrir** (`mega prompt §6.12`, `árbol de B`, `20_Empresa/equipo.md`…). Sin
 * esta tabla, la app muestra «mega prompt §6.12» en una reunión.
 *
 * Reglas:
 *
 * · El **nombre va primero**; la ruta exacta va detrás, en letra pequeña.
 * · Un valor que **no** es un documento de RR devuelve
 *   `material interno del proyecto (no publicado)` y `publicado: false`.
 *   **No se inventan títulos de documentos que no existen.**
 * · Un valor **desconocido** devuelve el valor crudo con `publicado: false` y
 *   **se cuenta** (para que la puerta lo diga): no se borra ni se inventa.
 *
 * La regla de los valores compuestos (en tres pasos):
 *
 * 1. Se parte el valor por « · » y se normaliza cada parte (sin tildes,
 *    minúsculas, sin puntuación).
 * 2. Cada parte se busca en la tabla. La parte que **no** se encuentra se
 *    queda **cruda** y se marca `publicado: false`.
 * 3. Se muestra la primera parte traducida y **el resto en letra pequeña**,
 *    tal cual. Si **alguna** parte es material interno, el resultado entero
 *    es `publicado: false`.
 *
 * Con esta regla, los 51 valores distintos de `fuente` que hay hoy se
 * resuelven con trece filas de tabla, y la puerta puede **contar** los
 * desconocidos en vez de encontrarlos uno por uno.
 */

/** El nombre de lo que no es un documento de RR. */
export const NOMBRE_INTERNO = 'material interno del proyecto (no publicado)';

/** Cómo se separa una fuente compuesta: « · ». */
export const SEPARADOR = ' · ';

/**
 * La tabla base: valor crudo → nombre humano y si está publicado.
 *
 * `00_HUECOS` y `00_HUECOS.md` son el mismo documento escrito de dos formas:
 * los dos filas devuelven el mismo nombre.
 */
const FILAS = Object.freeze([
  { valor: '20_Empresa/equipo.md', nombre: 'el manual de roles de RR', publicado: false },
  { valor: '20_Empresa/identidad.md', nombre: 'el documento de identidad de RR', publicado: false },
  { valor: '20_Empresa/proyectos.md', nombre: 'el documento de proyectos de RR', publicado: false },
  { valor: '20_Empresa/productos.md', nombre: 'el documento de productos de RR', publicado: false },
  { valor: '00_RUTAS.md', nombre: 'el documento de rutas de RR', publicado: false },
  { valor: '00_HUECOS', nombre: 'la lista de huecos de RR', publicado: false },
  { valor: '00_HUECOS.md', nombre: 'la lista de huecos de RR', publicado: false },
  { valor: 'Manual de los bots de RR (oct 2026)', nombre: 'el manual de los bots de RR (octubre 2026)', publicado: false },
  { valor: 'decisión de Rosas 2026-11-02', nombre: 'la decisión de Rosas del 2 de noviembre de 2026', publicado: true },
  { valor: 'análisis del 2026-11-02', nombre: 'el análisis del 2 de noviembre de 2026', publicado: true },
  { valor: 'árbol de B', nombre: NOMBRE_INTERNO, publicado: false },
  // La fila de la tabla es «semilla BPMN · …»: el diagrama de este proceso.
  // Un valor **suelto** «semilla BPMN» no es un documento de RR y se marca
  // como material interno (ver `nombreDeFuente`).
  { valor: 'semilla BPMN', nombre: 'el diagrama de este proceso', publicado: true },
  { valor: 'atlas_mapa/inventario_v0.md', nombre: 'el inventario del mapa (documento de RR que no está en el repo)', publicado: false },
]);

/** Los patrones: las partes que se repiten con números (mega prompt §N.N). */
const PATRONES = Object.freeze([
  { patron: /^megaprompt(\d|$)/, nombre: NOMBRE_INTERNO, publicado: false },
]);

/**
 * Normaliza una parte para poder compararla: sin tildes, en minúsculas y
 * sin puntuación.
 */
export function normalizarParte(parte) {
  return String(parte ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** La tabla, indexada por su clave normalizada. */
const TABLA = new Map(FILAS.map((fila) => [normalizarParte(fila.valor), fila]));

/** Busca una parte en la tabla (exacta o por patrón). */
function buscarParte(parte) {
  const clave = normalizarParte(parte);
  const fila = TABLA.get(clave);
  if (fila) return { encontrada: true, nombre: fila.nombre, publicado: fila.publicado };
  for (const patron of PATRONES) {
    if (patron.patron.test(clave)) {
      return { encontrada: true, nombre: patron.nombre, publicado: patron.publicado };
    }
  }
  return { encontrada: false, nombre: String(parte ?? '').trim(), publicado: false };
}

/**
 * El nombre humano de un valor de `fuente`.
 *
 * @param {string} valor el valor crudo del campo `fuente`
 * @returns {{ nombre: string, ruta: string|undefined, publicado: boolean, resto: string }}
 *   `nombre`: el nombre humano (el de la primera parte); `ruta`: el valor
 *   crudo de esa primera parte (la «ruta exacta», en letra pequeña);
 *   `publicado`: si el documento es público; `resto`: las demás partes, tal
 *   cual, para la letra pequeña.
 */
export function nombreDeFuente(valor) {
  const bruto = String(valor ?? '').trim();
  if (!bruto) return { nombre: '', ruta: undefined, publicado: false, resto: '' };
  const partes = bruto.split(SEPARADOR).map((parte) => parte.trim()).filter(Boolean);
  if (!partes.length) return { nombre: '', ruta: undefined, publicado: false, resto: '' };

  const resueltas = partes.map((parte) => buscarParte(parte));
  const primera = resueltas[0];
  const resto = partes.slice(1);

  // Un «semilla BPMN» **suelto** no es un documento de RR: es material
  // interno del proyecto. En un valor compuesto («semilla BPMN · …») lo que
  // se nombra es el diagrama de este proceso.
  const suelto = partes.length === 1 && normalizarParte(partes[0]) === 'sillabpmn';
  const nombre = suelto ? NOMBRE_INTERNO : primera.nombre;

  return {
    nombre,
    ruta: primera.encontrada ? partes[0] : undefined,
    publicado: resueltas.every((resuelta) => resuelta.publicado),
    resto: resto.join(SEPARADOR),
  };
}

/**
 * Las partes de una lista de fuentes que **no** están en la tabla.
 *
 * La puerta las cuenta: no se da por hecho que no haya ninguna.
 */
export function partesDesconocidas(valores = []) {
  const desconocidas = new Set();
  for (const valor of valores) {
    for (const parte of String(valor ?? '').split(SEPARADOR)) {
      const texto = parte.trim();
      if (!texto) continue;
      const clave = normalizarParte(texto);
      if (TABLA.has(clave)) continue;
      if (PATRONES.some((patron) => patron.patron.test(clave))) continue;
      desconocidas.add(texto);
    }
  }
  return [...desconocidas].sort();
}

/** Los valores de `fuente` distintos que hay en una lista de registros. */
export function valoresDeFuente(registros = []) {
  const valores = new Set();
  for (const registro of registros) {
    const fuente = String(registro?.fuente ?? '').trim();
    if (fuente) valores.add(fuente);
  }
  return [...valores];
}
