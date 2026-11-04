// El módulo de fuentes (fase 2 · ítem 85).
//
//   node --test src/core/fuentes.test.mjs
//
// Prueba de Node con un `fetch` falso:
//
// 1. dos llamadas **simultáneas** → **una** petición.
// 2. una carga que falla → la promesa **se borra** y el siguiente intento
//    **vuelve a pedir**.
// 3. la carga del catálogo y la de la base son **independientes**: si una
//    falla, la otra no se cae.
// 4. `estadoDeCarga()` devuelve los cuatro estados en el orden correcto.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ESTADOS_CARGA,
  cargarAvisos,
  cargarBase,
  cargarCatalogo,
  cargarSemilla,
  errorDeCarga,
  estadoDeCarga,
  obtenerConteos,
} from './fuentes.mjs';

/** Un `fetch` falso que cuenta las peticiones y sirve respuestas de mentira. */
function fetchFalso({ archivos = {}, fallos = new Set(), cuerpo = {} } = {}) {
  const llamadas = [];
  const fake = async (url) => {
    llamadas.push(url);
    const nombre = String(url).split('/').pop();
    if (fallos.has(nombre)) {
      return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    }
    if (nombre in archivos) {
      const valor = archivos[nombre];
      return {
        ok: true,
        status: 200,
        json: async () => valor,
        text: async () => (typeof valor === 'string' ? valor : JSON.stringify(valor)),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => cuerpo[nombre] ?? {},
      text: async () => '',
    };
  };
  return { fake, llamadas };
}

/** Los cinco ficheros de la base, con una forma que `componerBase` entiende. */
const BASE_FALSA = {
  'empresa.json': { empresa: { id: 'empresa-rr' }, area: [], lineaNegocio: [] },
  'equipo.json': { rol: [], persona: [] },
  'clientes.json': { cliente: [] },
  'proyectos.json': { proyecto: [], sistema: [] },
  'procesos.json': { proceso: [] },
};

async function conFetchFalso(opciones, fn) {
  const original = globalThis.fetch;
  const { fake, llamadas } = fetchFalso(opciones);
  globalThis.fetch = fake;
  try {
    return await fn(llamadas);
  } finally {
    globalThis.fetch = original;
  }
}

test('dos llamadas simultáneas hacen una sola petición', async () => {
  await conFetchFalso({ archivos: BASE_FALSA }, async (llamadas) => {
    const [uno, otro] = await Promise.all([cargarBase('/prueba-una'), cargarBase('/prueba-una')]);
    assert.equal(llamadas.length, 5, 'hubo más de una petición por fichero');
    assert.deepEqual(uno, otro);
    // Y una tercera llamada, más tarde, tampoco vuelve a pedir.
    await cargarBase('/prueba-una');
    assert.equal(llamadas.length, 5);
  });
});

test('una carga que falla borra la promesa y el siguiente intento vuelve a pedir', async () => {
  await conFetchFalso({ archivos: BASE_FALSA, fallos: new Set(['clientes.json']) }, async (llamadas) => {
    await assert.rejects(() => cargarBase('/prueba-fallo'), /No se pudo cargar clientes\.json \(HTTP 404\)\./);
    assert.equal(estadoDeCarga('base:/prueba-fallo'), ESTADOS_CARGA.FALLIDA);
    assert.ok(errorDeCarga('base:/prueba-fallo'));
    const antes = llamadas.length;
    await assert.rejects(() => cargarBase('/prueba-fallo'));
    assert.ok(llamadas.length > antes, 'el reintento no volvió a pedir');
  });
});

test('el catálogo y la base son independientes: si una falla, la otra no se cae', async () => {
  await conFetchFalso({
    archivos: { ...BASE_FALSA, 'index.json': { procesos: [{ id: 'a' }, { id: 'b' }] } },
    fallos: new Set(['index.json']),
  }, async () => {
    await assert.rejects(() => cargarCatalogo('/prueba-independiente'), /No se pudo cargar index\.json \(HTTP 404\)\./);
    const base = await cargarBase('/prueba-independiente');
    assert.ok(base, 'la base se cayó con el fallo del catálogo');
    assert.equal(estadoDeCarga('base:/prueba-independiente'), ESTADOS_CARGA.CARGADA);
  });
});

test('estadoDeCarga devuelve los cuatro estados en el orden correcto', async () => {
  await conFetchFalso({ archivos: BASE_FALSA, fallos: new Set(['clientes.json']) }, async () => {
    assert.equal(estadoDeCarga('base:/prueba-estados'), ESTADOS_CARGA.NO_CARGADA);
    const carga = cargarBase('/prueba-estados');
    assert.equal(estadoDeCarga('base:/prueba-estados'), ESTADOS_CARGA.CARGANDO);
    await carga.catch(() => {});
    assert.equal(estadoDeCarga('base:/prueba-estados'), ESTADOS_CARGA.FALLIDA);
  });

  await conFetchFalso({ archivos: BASE_FALSA }, async () => {
    assert.equal(estadoDeCarga('base:/prueba-cargada'), ESTADOS_CARGA.NO_CARGADA);
    await cargarBase('/prueba-cargada');
    assert.equal(estadoDeCarga('base:/prueba-cargada'), ESTADOS_CARGA.CARGADA);
  });
});

test('el estado se puede pedir con la clave corta', async () => {
  await conFetchFalso({ archivos: BASE_FALSA }, async () => {
    await cargarBase('/prueba-corta');
    assert.equal(estadoDeCarga('base'), ESTADOS_CARGA.CARGADA);
  });
});

test('la base compuesta trae las once colecciones y la empresa', async () => {
  await conFetchFalso({ archivos: BASE_FALSA }, async () => {
    const base = await cargarBase('/prueba-empresa');
    for (const coleccion of ['area', 'rol', 'persona', 'lineaNegocio', 'cliente', 'proyecto', 'sistema', 'proceso', 'paso', 'fragmento', 'tarea']) {
      assert.ok(Array.isArray(base[coleccion]), `falta ${coleccion}`);
    }
    assert.equal(base.empresa?.id, 'empresa-rr');
  });
});

test('el catálogo devuelve el array de procesos', async () => {
  await conFetchFalso({ archivos: { 'index.json': { procesos: [{ id: 'a' }, { id: 'b' }] } } }, async () => {
    const catalogo = await cargarCatalogo('/prueba-catalogo');
    assert.ok(Array.isArray(catalogo));
    assert.equal(catalogo.length, 2);
  });
});

test('los avisos salen más recientes primero', async () => {
  const avisos = [
    { id: 'viejo', fecha: '2026-11-01' },
    { id: 'nuevo', fecha: '2026-11-03' },
    { id: 'medio', fecha: '2026-11-02' },
  ];
  await conFetchFalso({ archivos: { 'avisos.json': { avisos } } }, async () => {
    const cargados = await cargarAvisos('/prueba-avisos');
    assert.deepEqual(cargados.map((aviso) => aviso.id), ['nuevo', 'medio', 'viejo']);
  });
});

test('la semilla se baja como texto', async () => {
  await conFetchFalso({ archivos: { 'prueba.bpmn': '<bpmn/>' } }, async () => {
    const xml = await cargarSemilla('prueba.bpmn');
    assert.equal(xml, '<bpmn/>');
  });
});

test('el error de red es «HTTP 0» y el de una respuesta mala es «HTTP <status>»', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError('falló la red'); };
  try {
    await assert.rejects(() => cargarSemilla('sin-red.bpmn'), /No se pudo cargar sin-red\.bpmn \(HTTP 0\)\./);
  } finally {
    globalThis.fetch = original;
  }

  await conFetchFalso({ fallos: new Set(['sin-fichero.bpmn']) }, async () => {
    await assert.rejects(() => cargarSemilla('sin-fichero.bpmn'), /No se pudo cargar sin-fichero\.bpmn \(HTTP 404\)\./);
  });
});

test('una carga que falla deja una línea de rastro con el prefijo [atlas]', async () => {
  const original = console.warn;
  const lineas = [];
  console.warn = (...partes) => { lineas.push(partes.join(' ')); };
  try {
    await conFetchFalso({ fallos: new Set(['index.json']) }, async () => {
      await cargarCatalogo('/prueba-rastro').catch(() => {});
    });
  } finally {
    console.warn = original;
  }
  assert.equal(lineas.length, 1);
  assert.equal(lineas[0], '[atlas] catalogo · no se pudo cargar el catálogo de diagramas (HTTP 404) · {"fuente":"index.json"}');
});

test('un grupo de conteos degradado deja una línea de rastro con su nivel', async () => {
  const originalWarn = console.warn;
  const originalError = console.error;
  const avisos = [];
  const errores = [];
  console.warn = (...partes) => { avisos.push(partes.join(' ')); };
  console.error = (...partes) => { errores.push(partes.join(' ')); };
  try {
    // En esta sesión la base se cargó vacía (fichero de mentira): el grupo
    // «base» queda degradado y **deja rastro**.
    const resultado = obtenerConteos();
    assert.ok(resultado.base.estado, 'el grupo «base» no está degradado');
    assert.ok(avisos.length >= 1, 'no dejó rastro');
    assert.ok(avisos.some((linea) => linea.startsWith('[atlas] conteos ·')));
    // Un grupo incompleto es un **error**, no un aviso.
    assert.equal(errores.length, 0);
  } finally {
    console.warn = originalWarn;
    console.error = originalError;
  }
});
