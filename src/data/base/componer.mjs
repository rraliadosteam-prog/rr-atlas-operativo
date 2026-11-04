/**
 * Arma la base v5 del Atlas con los archivos crudos de `src/data/base/`.
 *
 * Vive aparte de `index.mjs` porque el navegador carga esos archivos por
 * `fetch` (no como módulos JSON) y Node los importa como módulos: las dos
 * caminos usan esta misma función, así que la base es idéntica en los dos.
 *
 * Devuelve las once colecciones del esquema v5 **y** el registro de la
 * empresa (un objeto, fuera de las colecciones).
 */

export const ARCHIVOS_BASE = Object.freeze([
  'empresa.json',
  'equipo.json',
  'clientes.json',
  'proyectos.json',
  'procesos.json',
]);

/** Une los cinco archivos crudos en las once colecciones del esquema v5. */
export function componerBase({ empresa, equipo, clientes, proyectos, procesos } = {}) {
  const empresa_ = empresa ?? {};
  const equipo_ = equipo ?? {};
  const clientes_ = clientes ?? {};
  const proyectos_ = proyectos ?? {};
  const procesos_ = procesos ?? {};
  return {
    // El registro de la empresa (los 16 campos de `empresa.json:2-25`) sale
    // **fuera** de las colecciones: es un objeto, no una lista. El esquema
    // sigue en 5 (no se sube `SCHEMA_VERSION`), `importar()`/`exportar()` no
    // se tocan y el paquete exportado **no** lleva la empresa.
    empresa: empresa_.empresa ?? {},
    area: empresa_.area ?? [],
    rol: equipo_.rol ?? [],
    persona: equipo_.persona ?? [],
    lineaNegocio: empresa_.lineaNegocio ?? [],
    cliente: clientes_.cliente ?? [],
    proyecto: proyectos_.proyecto ?? [],
    sistema: proyectos_.sistema ?? [],
    proceso: procesos_.proceso ?? [],
    paso: [],
    fragmento: [],
    tarea: [],
  };
}
