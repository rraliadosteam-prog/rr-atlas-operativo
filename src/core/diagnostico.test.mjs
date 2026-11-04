// El registro de fallos del Atlas (fase 2 · ítem 87).
//
//   node --test src/core/diagnostico.test.mjs
//
// Se comprueba que `registrar()` escribe **una sola línea**, con el prefijo
// `[atlas]`, con el origen y el mensaje; que el nivel decide si va a
// `console.warn` o a `console.error`; que la línea **no** lleva el separador
// final cuando no hay datos; y que los dos estados de degradación **no** se
// mezclan: «sin-fuente» es un aviso y «fuente-incompleta» es un error.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { NIVELES, PREFIJO, nivelParaEstado, registrar } from './diagnostico.mjs';

/** Captura lo que se escribe en la consola mientras corre la función. */
function capturar(fn) {
  const avisos = [];
  const errores = [];
  const avisoOriginal = console.warn;
  const errorOriginal = console.error;
  console.warn = (...partes) => { avisos.push(partes.join(' ')); };
  console.error = (...partes) => { errores.push(partes.join(' ')); };
  try {
    fn();
  } finally {
    console.warn = avisoOriginal;
    console.error = errorOriginal;
  }
  return { avisos, errores };
}

test('registrar escribe una sola línea con el prefijo, el origen y el mensaje', () => {
  const { avisos, errores } = capturar(() => {
    registrar('base', 'no se pudo cargar la base (HTTP 404)', { fuente: 'clientes.json' });
  });
  assert.equal(avisos.length, 1);
  assert.equal(errores.length, 0);
  assert.equal(avisos[0], '[atlas] base · no se pudo cargar la base (HTTP 404) · {"fuente":"clientes.json"}');
});

test('sin datos, la línea no lleva el separador final', () => {
  const { avisos } = capturar(() => {
    registrar('base', 'no se pudo cargar la base (HTTP 0)');
  });
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0], '[atlas] base · no se pudo cargar la base (HTTP 0)');
  assert.equal(avisos[0].endsWith(' · '), false);
});

test('el nivel por defecto es «aviso» y va a console.warn', () => {
  const { avisos, errores } = capturar(() => {
    registrar('base', 'algo se degradó');
  });
  assert.equal(avisos.length, 1);
  assert.equal(errores.length, 0);
});

test('«aviso» va a console.warn y «error» a console.error', () => {
  const { avisos, errores } = capturar(() => {
    registrar('base', 'se degradó', { clave: 1 }, NIVELES.aviso);
    registrar('indice', 'llegó pero está mal', { descartadas: 1 }, NIVELES.error);
  });
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0], '[atlas] base · se degradó · {"clave":1}');
  assert.equal(errores.length, 1);
  assert.equal(errores[0], '[atlas] indice · llegó pero está mal · {"descartadas":1}');
});

test('los dos estados de degradación no se mezclan', () => {
  assert.equal(nivelParaEstado('sin-fuente'), 'aviso');
  assert.equal(nivelParaEstado('fuente-incompleta'), 'error');
  assert.equal(nivelParaEstado('fuente-vazia'), 'aviso');

  const { avisos, errores } = capturar(() => {
    registrar('base', 'la fuente no llegó', { grupo: 'base' }, nivelParaEstado('sin-fuente'));
    registrar('base', 'la fuente llegó pero le falta una clave', { grupo: 'base' }, nivelParaEstado('fuente-incompleta'));
  });
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].includes('la fuente no llegó'), true);
  assert.equal(errores.length, 1);
  assert.equal(errores[0].includes('le falta una clave'), true);
});

test('registrar no lanza y no devuelve nada útil', () => {
  const { avisos } = capturar(() => {
    const resultado = registrar('base', 'algo');
    assert.equal(resultado, undefined);
  });
  assert.equal(avisos.length, 1);
});

test('el prefijo es el que se busca en la consola', () => {
  assert.equal(PREFIJO, '[atlas]');
});
