// La capa de texto del Atlas (fase 2 · ítem 24).
//
//   node --test src/core/texto.test.mjs
//
// Se comprueban dos cosas:
//
// 1. `neutralizar()`: un caso por marcador, el texto sin marcadores (queda
//    igual) y la **idempotencia** (neutralizar dos veces da lo mismo que
//    una: importa porque la banda se repinta en cada paso).
// 2. `separarNotas()`: los **nueve casos** de la tabla del ítem 23, uno por
//    uno, y el caso de un texto con «· corte 2026-09-26» (la fecha se
//    conserva en la nota).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MARCADORES, neutralizar, separarNotas } from './texto.mjs';

// ── neutralizar ───────────────────────────────────────────────────────────

test('cada marcador se sustituye por su texto y se anota que estaba', () => {
  const casos = [
    ['[CIFRA]', 'importe sin cifras'],
    ['CLIENTE_A', 'cliente A'],
    ['CLIENTE_B', 'cliente B'],
    ['CLIENTE_C', 'cliente C'],
    ['CLIENTE_D', 'cliente D'],
    ['CLIENTE_E', 'cliente E'],
    ['PERSONA_1', 'persona sin identificar'],
    ['PERSONA_2', 'persona sin identificar'],
    ['PERSONA_3', 'persona sin identificar'],
    ['PERSONA_4', 'persona sin identificar'],
  ];
  for (const [marcador, sustituto] of casos) {
    const resultado = neutralizar(`Texto con ${marcador} dentro.`);
    assert.equal(resultado.texto, `Texto con ${sustituto} dentro.`, `falla ${marcador}`);
    assert.deepEqual(resultado.marcadoresPresentes, [marcador], `falla ${marcador}`);
  }
});

test('la lista de marcadores es la canónica y está completa', () => {
  const ids = MARCADORES.map((marcador) => marcador.id);
  assert.equal(ids.length, 10);
  assert.ok(ids.includes('[CIFRA]'));
  for (const letra of ['A', 'B', 'C', 'D', 'E']) assert.ok(ids.includes(`CLIENTE_${letra}`));
  for (const numero of ['1', '2', '3', '4']) assert.ok(ids.includes(`PERSONA_${numero}`));
});

test('el emparejamiento es de palabra completa', () => {
  const resultado = neutralizar('CLIENTE_AA y [CIFRA]X y PERSONA_10');
  assert.equal(resultado.texto, 'CLIENTE_AA y [CIFRA]X y PERSONA_10');
  assert.deepEqual(resultado.marcadoresPresentes, []);
});

test('un texto sin marcadores queda igual', () => {
  const texto = 'El tablero solo muestra: nunca se edita a mano.';
  const resultado = neutralizar(texto);
  assert.equal(resultado.texto, texto);
  assert.deepEqual(resultado.marcadoresPresentes, []);
});

test('neutralizar es idempotente', () => {
  const una = neutralizar('Gana [CIFRA] con CLIENTE_A y PERSONA_1');
  const dos = neutralizar(una.texto);
  assert.equal(dos.texto, una.texto);
  assert.deepEqual(dos.marcadoresPresentes, []);
});

// ── separarNotas: los nueve casos de la tabla ────────────────────────────

test('caso 1 · la nota entera, sin etiquetas', () => {
  const { notas, fuente, corte } = separarNotas('sync_corte.py lo publica. El tablero solo muestra: nunca se edita a mano.');
  assert.equal(notas, 'sync_corte.py lo publica. El tablero solo muestra: nunca se edita a mano.');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 2 · la nota entera, sin etiquetas', () => {
  const { notas, fuente, corte } = separarNotas('Almacén · la única fuente de los números.');
  assert.equal(notas, 'Almacén · la única fuente de los números.');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 3 · la fuente sale de la etiqueta pegada a los dos puntos', () => {
  const { notas, fuente, corte } = separarNotas('17 de 20 firmadas: [CIFRA]. 3 sin firmar: [CIFRA]. **Fuente: captura.json.**');
  assert.equal(notas, '17 de 20 firmadas: [CIFRA]. 3 sin firmar: [CIFRA].');
  assert.equal(fuente, 'captura.json.');
  assert.equal(corte, '');
});

test('caso 4 · la nota entera, sin etiquetas', () => {
  const { notas, fuente, corte } = separarNotas('…cuál es la fuente. Se escribe solo si cambió…');
  assert.equal(notas, '…cuál es la fuente. Se escribe solo si cambió…');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 5 · la nota entera, sin etiquetas', () => {
  const { notas, fuente, corte } = separarNotas('…en el mapa de fuentes y en el índice…');
  assert.equal(notas, '…en el mapa de fuentes y en el índice…');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 6 · la nota entera, sin etiquetas', () => {
  const { notas, fuente, corte } = separarNotas('El orden de autoridad entre fuentes…');
  assert.equal(notas, 'El orden de autoridad entre fuentes…');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 7 · la nota entera, sin etiquetas', () => {
  const { notas, fuente, corte } = separarNotas('…el dato se busca en la fuente real…');
  assert.equal(notas, '…el dato se busca en la fuente real…');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 8 · «fuentes:» no es una etiqueta (la palabra tiene que ser entera)', () => {
  const { notas, fuente, corte } = separarNotas('Tiene que decir de dónde salió: **fuentes:** en el frontmatter…');
  assert.equal(notas, 'Tiene que decir de dónde salió: **fuentes:** en el frontmatter…');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('caso 9 · los dos puntos no pegados a la palabra no son una etiqueta', () => {
  const { notas, fuente, corte } = separarNotas('La **fuente** del embudo: 13 etapas y 6 segmentos.');
  assert.equal(notas, 'La **fuente** del embudo: 13 etapas y 6 segmentos.');
  assert.equal(fuente, '');
  assert.equal(corte, '');
});

test('un texto con «· corte 2026-09-26» conserva la fecha en la nota', () => {
  const { notas, fuente, corte } = separarNotas('El corte · corte 2026-09-26 · sigue');
  assert.equal(notas, 'El corte · corte 2026-09-26 · sigue');
  assert.equal(corte, '');
  assert.equal(fuente, '');
});

// ── separarNotas: la regla completa ──────────────────────────────────────

test('la etiqueta se extiende hasta el final de la línea', () => {
  const { notas, fuente } = separarNotas('Una línea\nFuente: documento.md\nOtra línea');
  assert.equal(notas, 'Una línea\nOtra línea');
  assert.equal(fuente, 'documento.md');
});

test('la etiqueta puede ir al principio de la línea o tras un terminador', () => {
  const alPrincipio = separarNotas('Fuente: documento.md');
  assert.equal(alPrincipio.fuente, 'documento.md');
  const trasTerminador = separarNotas('La nota. Fuente: documento.md');
  assert.equal(trasTerminador.fuente, 'documento.md');
  assert.equal(trasTerminador.notas, 'La nota.');
});

test('se admite un espacio entre la palabra y los dos puntos', () => {
  const { fuente } = separarNotas('Fuente : documento.md');
  assert.equal(fuente, 'documento.md');
});

test('si hay dos etiquetas del mismo tipo en la línea, gana la primera', () => {
  const { fuente } = separarNotas('Fuente: primero.md · Fuente: segundo.md');
  assert.equal(fuente, 'primero.md · Fuente: segundo.md');
});

test('la fuente y el corte salen de líneas distintas', () => {
  const { notas, fuente, corte } = separarNotas('La nota.\nFuente: documento.md\nCorte: 2026-09-26');
  assert.equal(notas, 'La nota.');
  assert.equal(fuente, 'documento.md');
  assert.equal(corte, '2026-09-26');
});

test('el valor conserva su punto final tal cual', () => {
  const { fuente } = separarNotas('Fuente: documento.md.');
  assert.equal(fuente, 'documento.md.');
});

test('cuántos marcadores hay en un texto (los que se tapan al pintar)', async () => {
  const { contarMarcadores } = await import('./texto.mjs');
  assert.equal(contarMarcadores(''), 0);
  assert.equal(contarMarcadores('nada que tapar'), 0);
  assert.equal(contarMarcadores('un CLIENTE_A y otro CLIENTE_A'), 2);
  assert.equal(contarMarcadores('CLIENTE_A y PERSONA_1'), 2);
  // Los marcadores se cuentan como **palabras enteras**.
  assert.equal(contarMarcadores('CLIENTE_AA'), 0);
});
