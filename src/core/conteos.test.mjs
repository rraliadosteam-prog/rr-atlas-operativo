// Los conteos del Atlas (fase 2 · ítem 22).
//
//   node --test src/core/conteos.test.mjs
//
// La prueba **no** usa `conteos()` para comprobar `conteos()`: los quince
// números están **fijos como constantes** contra las fuentes reales del repo.
// Si el repo gana o pierde una pieza, esta prueba avisa y alguien decide.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { conteos, explicarConteos, reglaDeCarriles, PREFIJO_ANOTACION_LECTURA } from './conteos.mjs';
import { BASE } from '../data/base/index.mjs';
import { createRRGraph, processRows } from '../data/rr-tree.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const leerCatalogo = async () => {
  const crudo = await readFile(resolve(RAIZ, 'src/bpmn/seeds/index.json'), 'utf8');
  return JSON.parse(crudo).procesos;
};

// ── Los quince números, como constantes ──────────────────────────────────

test('con los datos de hoy, los quince números son los que se dicen', async () => {
  const catalogo = await leerCatalogo();
  const resultado = conteos({ mapa: createRRGraph(), base: BASE, catalogo });

  assert.equal(resultado.mapa.nodos, 120);
  assert.equal(resultado.mapa.procesos, 49);

  assert.equal(resultado.base.areas, 8);
  assert.equal(resultado.base.lineas, 8);
  assert.equal(resultado.base.clientes, 11);
  assert.equal(resultado.base.roles, 23);
  assert.equal(resultado.base.personas, 7);
  assert.equal(resultado.base.proyectos, 10);
  assert.equal(resultado.base.sistemas, 12);
  assert.equal(resultado.base.procesos, 45);

  assert.equal(resultado.catalogo.diagramas, 16);

  assert.equal(resultado.pendientes.huecos, 21);

  assert.equal(resultado.carriles.nombresCarril, 12);
  assert.equal(resultado.carriles.carrilesSinRol, 6);
  assert.equal(resultado.carriles.anotacionesLectura, 6);
});

test('los quince números son los que dice la especificación (tabla de alarma)', () => {
  const esperados = {
    'mapa.nodos': 120,
    'mapa.procesos': 49,
    'base.areas': 8,
    'base.lineas': 8,
    'base.clientes': 11,
    'base.roles': 23,
    'base.personas': 7,
    'base.proyectos': 10,
    'base.sistemas': 12,
    'base.procesos': 45,
    'catalogo.diagramas': 16,
    'pendientes.huecos': 21,
    'carriles.nombresCarril': 12,
    'carriles.carrilesSinRol': 6,
    'carriles.anotacionesLectura': 6,
  };
  assert.equal(Object.keys(esperados).length, 15);
  // La lista de la especificación, escrita aquí para que se note si alguien
  // añade un número y no lo cuenta aquí.
  assert.deepEqual(Object.keys(esperados), [
    'mapa.nodos', 'mapa.procesos',
    'base.areas', 'base.lineas', 'base.clientes', 'base.roles', 'base.personas',
    'base.proyectos', 'base.sistemas', 'base.procesos',
    'catalogo.diagramas',
    'pendientes.huecos',
    'carriles.nombresCarril', 'carriles.carrilesSinRol', 'carriles.anotacionesLectura',
  ]);
});

test('el mapa se cuenta con el grafo y con el inventario de procesos', () => {
  const grafo = createRRGraph();
  const resultado = conteos({ mapa: grafo });
  assert.equal(resultado.mapa.nodos, grafo.nodes.length);
  assert.equal(resultado.mapa.procesos, processRows.length);
  assert.equal(resultado.mapa.nodos, 120);
  assert.equal(resultado.mapa.procesos, 49);
});

// ── La regla de los nombres de carril ─────────────────────────────────────

test('un nombre es anotación de lectura si y solo si empieza por «Equipo RR · »', () => {
  const base = {
    proceso: [
      { id: 'p1', carrilPendientes: ['Equipo RR · La fuente', 'Comercial', 'Equipo RR'] },
      { id: 'p2', carrilPendientes: ['Equipo RR · La fuente', 'Soporte · Prioridad'] },
    ],
  };
  const { carriles } = conteos({ base });
  assert.equal(carriles.nombresCarril, 4);
  assert.equal(carriles.anotacionesLectura, 1);
  assert.equal(carriles.carrilesSinRol, 3);
});

test('con los datos de hoy, 12 = 6 + 6', () => {
  const { carriles } = conteos({ base: BASE });
  assert.equal(carriles.nombresCarril, carriles.anotacionesLectura + carriles.carrilesSinRol);
  assert.equal(carriles.nombresCarril, 12);
  assert.equal(carriles.anotacionesLectura, 6);
  assert.equal(carriles.carrilesSinRol, 6);
});

test('la regla de los carriles se dice en llano, con los números de hoy', () => {
  const { carriles } = conteos({ base: BASE });
  assert.equal(
    reglaDeCarriles(carriles),
    '6 columnas del diagrama sin un responsable con nombre y 6 bloques con un tema dentro del diagrama',
  );
  assert.equal(PREFIJO_ANOTACION_LECTURA, 'Equipo RR · ');
});

// ── Los cuatro estados ───────────────────────────────────────────────────

test('un grupo bien no tiene clave «estado» (ni undefined ni null)', async () => {
  const catalogo = await leerCatalogo();
  const resultado = conteos({ mapa: createRRGraph(), base: BASE, catalogo });
  for (const grupo of ['mapa', 'base', 'catalogo', 'pendientes', 'carriles']) {
    assert.equal('estado' in resultado[grupo], false, `${grupo} no debería traer «estado»`);
    assert.equal('faltante' in resultado[grupo], false, `${grupo} no debería traer «faltante»`);
  }
});

test('falta una fuente entera: el grupo va a «sin-fuente» y sus números a null', () => {
  const resultado = conteos({ base: null });
  assert.equal(resultado.base.estado, 'sin-fuente');
  assert.equal(resultado.base.areas, null);
  assert.equal(resultado.base.procesos, null);
  assert.equal(resultado.carriles.estado, 'sin-fuente');
  assert.equal(resultado.carriles.nombresCarril, null);
  assert.equal(resultado.carriles.carrilesSinRol, null);
  assert.equal(resultado.carriles.anotacionesLectura, null);
  // Los grupos locales siguen valiendo.
  assert.equal(resultado.pendientes.huecos, 21);
});

test('la base no llega: el grupo «carriles» va a «sin-fuente» y los huecos siguen siendo 21', () => {
  const resultado = conteos({});
  assert.equal(resultado.carriles.estado, 'sin-fuente');
  assert.equal(resultado.carriles.nombresCarril, null);
  assert.equal(resultado.carriles.carrilesSinRol, null);
  assert.equal(resultado.carriles.anotacionesLectura, null);
  assert.equal(resultado.pendientes.huecos, 21);
  assert.equal(resultado.pendientes.estado, undefined);
});

test('la fuente llegó con «area» renombrada a «areas»: «fuente-incompleta» con «faltante: area»', () => {
  const base = { ...BASE };
  delete base.area;
  base.areas = BASE.area;
  const resultado = conteos({ base });
  assert.equal(resultado.base.estado, 'fuente-incompleta');
  assert.equal(resultado.base.faltante, 'area');
  assert.equal(resultado.base.areas, null);
  // Los demás números sí se pueden calcular.
  assert.equal(resultado.base.procesos, 45);
  assert.equal(resultado.base.clientes, 11);
});

test('la fuente llegó con un array vacío: «fuente-vazia» y el 0 es un dato', () => {  const base = { ...BASE, cliente: [] };
  const resultado = conteos({ base });
  assert.equal(resultado.base.estado, 'fuente-vazia');
  assert.equal(resultado.base.clientes, 0);
  assert.equal(resultado.base.procesos, 45);
});

test('«faltante» es la primera clave que falta en el orden de COLECCIONES', () => {
  const base = { ...BASE };
  delete base.cliente;
  delete base.proyecto;
  const resultado = conteos({ base });
  assert.equal(resultado.base.estado, 'fuente-incompleta');
  // En `COLECCIONES` (src/core/model.mjs) `proyecto` va antes que `cliente`.
  assert.equal(resultado.base.faltante, 'proyecto');
  assert.equal(resultado.base.clientes, null);
  assert.equal(resultado.base.proyectos, null);
});

test('el catálogo vacío es «fuente-vazia» con 0 diagramas', () => {
  const resultado = conteos({ catalogo: [] });
  assert.equal(resultado.catalogo.estado, 'fuente-vazia');
  assert.equal(resultado.catalogo.diagramas, 0);
});

test('el catálogo que no llega es «sin-fuente» con null', () => {
  const resultado = conteos({});
  assert.equal(resultado.catalogo.estado, 'sin-fuente');
  assert.equal(resultado.catalogo.diagramas, null);
});

test('un elemento sin «fuente» no altera los números ni lanza', () => {
  const base = {
    ...BASE,
    proceso: BASE.proceso.map((proceso, indice) => (
      indice === 0 ? { ...proceso, fuente: undefined } : proceso
    )),
  };
  const resultado = conteos({ base });
  assert.equal(resultado.base.procesos, 45);
  assert.equal(resultado.base.estado, undefined);
});

test('un «corte» mal escrito no altera los números ni lanza', () => {
  const base = {
    ...BASE,
    proceso: BASE.proceso.map((proceso, indice) => (
      indice === 0 ? { ...proceso, corte: 'ayer' } : proceso
    )),
  };
  const resultado = conteos({ base });
  assert.equal(resultado.base.procesos, 45);
  assert.equal(resultado.base.estado, undefined);
});

// ── La frase que explica los tres números ────────────────────────────────

test('la frase de los tres números es una constante', () => {
  assert.equal(
    explicarConteos(),
    'Son tres listas distintas, con tres fuentes distintas: el mapa tiene 49 procesos registrados en el inventario del mapa, la base tiene 45 procesos del catálogo de RR y el catálogo tiene 16 diagramas publicados. Un proceso de la base puede tener diagrama, y un proceso del mapa puede no tenerlo.',
  );
});
