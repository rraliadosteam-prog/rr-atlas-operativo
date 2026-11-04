// La puerta de cobertura (fase 2 · ítem 79).
//
//   node --test scripts/verificar-cobertura.test.mjs
//
// Qué comprueba esta prueba:
//
// 1. **El denominador de M2 está fijado aquí**, no en la puerta: es el número
//    real de controles de `index.html` después de aplicar la fase. Si el
//    HTML cambia, esta prueba se pone roja y **alguien decide** (el número no
//    se ajusta solo).
// 2. **La regla de los controles** (qué es control y qué no) con un HTML de
//    ejemplo.
// 3. **M2 avisa** de los controles que la guía no explica, con su línea.
// 4. **M1 cuenta lo que dice**: compara colección por colección y ve la
//    diferencia.
// 5. **M3 cuenta los cuatro estados de `procedencia`** y **no disimula** un
//    `sin-fuente`: una ficha sin documento se cuenta como tal.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BOOLEANOS_ACCION,
  EXCLUIDOS_M2,
  compararColecciones,
  controlesDelHtml,
  controlesSinTexto,
  contarRegistros,
  mensajeM2,
  trazabilidad,
} from './verificar-cobertura.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * El denominador de M2: el número de controles de `index.html` **después** de
 * aplicar la fase (ítem 79 · R8: la constante no vive en la puerta).
 *
 * La regla: un `data-*` **con valor** en un elemento de control (`button`,
 * `input`, `select`, `textarea`, `a` con `href`, `summary`), más los `data-*`
 * **booleanos** de acción; quedan fuera los contenedores (`data-bpmn-pane`,
 * `data-bpmn-panel`) y los campos del inspector (`data-bpmn-campo`).
 */
const DENOMINADOR_M2 = 76;

test('el denominador de M2 es el número real de controles de index.html', async () => {
  const html = await readFile(resolve(RAIZ, 'index.html'), 'utf8');
  const controles = controlesDelHtml(html);
  assert.equal(controles.length, DENOMINADOR_M2, 'el denominador de M2 cambió: hay que revisarlo');
});

test('la regla de los controles: con valor en un control, y los booleanos de acción', () => {
  const html = [
    '<button data-action="avisos">Novedades</button>',
    '<input data-search-input type="search">',
    '<select data-filter="area"></select>',
    '<a data-bpmn-link href="#/bpmn">BPMN</a>',
    '<summary data-rail-panel>Controles</summary>',
    '<section data-bpmn-pane="diagrama"></section>',
    '<input data-bpmn-campo="nombre">',
    '<button data-avisos-cerrar>×</button>',
    '<p data-node-count>120</p>',
    '<button data-bpmn-menu-mas>Más</button>',
    '<div data-datos-resumen></div>',
  ].join('\n');
  const pares = controlesDelHtml(html).map((control) => `${control.atributo}|${control.valor}`);
  // Lo que sí tiene que estar:
  assert.ok(pares.includes('data-action|avisos'), 'un botón con valor es control');
  assert.ok(pares.includes('data-search-input|'), 'un `data-*` booleano de acción es control');
  assert.ok(pares.includes('data-filter|area'), 'un `select` con valor es control');
  assert.ok(pares.includes('data-bpmn-menu-mas|'), 'un booleano de acción en un `details` es control');
  // Lo que **no** puede estar:
  assert.ok(!pares.includes('data-bpmn-pane|diagrama'), 'los contenedores de panel no son control');
  assert.ok(!pares.includes('data-bpmn-campo|nombre'), 'los campos del inspector no son control (se explican como grupo)');
  assert.ok(!pares.includes('data-node-count|'), 'los contadores no son control');
  assert.ok(!pares.includes('data-datos-resumen|'), 'los resúmenes no son control');
  assert.ok(pares.includes('data-avisos-cerrar|'), 'el botón de cerrar de «Novedades» sí es control');
  // El borde de la regla: un `data-*` **sin valor** que no está en las
  // familias de acción **no** se cuenta, aunque el elemento sea un enlace o
  // un `summary`.
  assert.ok(!pares.includes('data-bpmn-link|'), 'un booleano que no es de acción no se cuenta');
  assert.ok(!pares.includes('data-rail-panel|'), 'un `summary` con un booleano que no es de acción no se cuenta');
});

test('las familias de booleanos y las exclusiones son las escritas', () => {
  assert.deepEqual([...BOOLEANOS_ACCION], [
    'data-pref',
    'data-confirmar-cancelar',
    'data-confirmar-aceptar',
    'data-ajustes-',
    'data-bpmn-menu-mas',
    'data-bpmn-back',
    'data-datos-back',
    'data-search-input',
    'data-bpmn-search',
    'data-avisos-cerrar',
  ]);
  assert.deepEqual([...EXCLUIDOS_M2], ['data-bpmn-pane', 'data-bpmn-campo']);
});

test('M2 avisa de los controles que la guía no explica, con su línea', () => {
  const html = [
    '<button data-action="avisos">Novedades</button>',
    '<button data-action="inventado">Otra cosa</button>',
  ].join('\n');
  const controles = controlesDelHtml(html);
  const pasos = [{ controles: [{ atributo: 'data-action', valor: 'avisos', texto: 'Abre las novedades.' }] }];
  const resultado = controlesSinTexto(controles, pasos);
  assert.equal(resultado.ok, false);
  assert.equal(resultado.faltan.length, 1);
  assert.equal(resultado.faltan[0].atributo, 'data-action');
  assert.equal(resultado.faltan[0].valor, 'inventado');
  assert.equal(resultado.faltan[0].linea, 2);
  const mensaje = mensajeM2(resultado.faltan);
  assert.ok(mensaje.includes('data-action="inventado"'), 'el mensaje dice qué selector falta');
  assert.ok(mensaje.includes('index.html:2'), 'el mensaje dice en qué línea');
  assert.ok(mensaje.includes('src/app/guia.mjs'), 'el mensaje dice qué hacer');
});

test('M2 no se queja cuando la guía explica todo', () => {
  const html = '<button data-action="avisos">Novedades</button>';
  const controles = controlesDelHtml(html);
  const pasos = [{ controles: [{ atributo: 'data-action', valor: 'avisos', texto: 'Abre las novedades.' }] }];
  assert.equal(controlesSinTexto(controles, pasos).ok, true);
});

test('M1 compara colección por colección y ve la diferencia', () => {
  const cuentas = { areas: 1, clientes: 11 };
  const indice = { porTipo: { area: [{ id: 'a' }], cliente: [{ id: 'b' }, { id: 'c' }] } };
  const resultado = compararColecciones(cuentas, indice);
  assert.equal(resultado.ok, false, 'hay una diferencia y la puerta la ve');
  assert.equal(resultado.diferencias.length, 1);
  assert.equal(resultado.diferencias[0].tipo, 'cliente');
  assert.equal(resultado.diferencias[0].puerta, 11);
  assert.equal(resultado.diferencias[0].indice, 2);
});

test('M1 cuenta los ficheros del repo por su cuenta y cuadra con el índice', async () => {
  const cuentas = await contarRegistros();
  assert.equal(cuentas.areas, 8);
  assert.equal(cuentas.clientes, 11);
  assert.equal(cuentas.procesos, 45);
  assert.equal(cuentas.diagramas, 16);
  assert.equal(cuentas.nodos, 120);
  assert.equal(cuentas.huecos, 21);
  assert.equal(cuentas.carriles, 12);
});

test('M3 cuenta los cuatro estados de procedencia y no disimula el sin-fuente', () => {
  const indice = {
    entradas: [
      { id: 'a', tipo: 'proceso', fuente: '20_Empresa/equipo.md', corte: '2026-09-26', procedencia: 'completa' },
      { id: 'b', tipo: 'nodo', fuente: '', corte: '', procedencia: 'sin-fuente' },
      { id: 'c', tipo: 'nodo', fuente: '20_Empresa/equipo.md', corte: '', procedencia: 'fuente-incompleta' },
      { id: 'd', tipo: 'nodo', fuente: '', corte: '', procedencia: 'sin-publicar' },
    ],
    sinDocumentar: [{ id: 'b' }, { id: 'c' }, { id: 'd' }],
  };
  const resultado = trazabilidad(indice);
  assert.equal(resultado.ok, true);
  assert.equal(resultado.denominador, 4);
  assert.deepEqual(resultado.porProcedencia, {
    completa: 1,
    'sin-fuente': 1,
    'fuente-incompleta': 1,
    'sin-publicar': 1,
  });
  assert.equal(resultado.sinDocumentar, 3, 'las tres fichas sin documento se cuentan (no se disimulan)');
});

test('M3 falla cuando una ficha está en un estado imposible', () => {
  const indice = {
    entradas: [{ id: 'a', tipo: 'nodo', fuente: '', corte: '', procedencia: 'inventada' }],
    sinDocumentar: [],
  };
  const resultado = trazabilidad(indice);
  assert.equal(resultado.ok, false);
  assert.equal(resultado.sinEstado.length, 1);
  assert.equal(resultado.sinEstado[0].id, 'a');
});
