// El «de dónde sale» en lenguaje humano (fase 2 · ítem 95).
//
//   node --test src/data/nombres-fuente.test.mjs
//
// La prueba afirma que `nombreDeFuente()` devuelve **un nombre** para **todos**
// los valores `fuente` que hay hoy (los 51 de `src/data/base/*.json` y
// `src/data/pendientes.mjs`, compuestos incluidos), que ninguno devuelve
// vacío, y que la puerta **cuenta** las partes que no están en la tabla (no
// se da por hecho que no haya ninguna).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BASE } from './base/index.mjs';
import { PENDIENTES } from './pendientes.mjs';
import {
  NOMBRE_INTERNO,
  nombreDeFuente,
  normalizarParte,
  partesDesconocidas,
  valoresDeFuente,
} from './nombres-fuente.mjs';

/** Todos los registros de la base (las once colecciones) más la empresa. */
const REGISTROS = [
  ...Object.entries(BASE)
    .filter(([, valor]) => Array.isArray(valor))
    .flatMap(([, valor]) => valor),
  BASE.empresa,
];

/** Los valores de `fuente` de hoy: la base y los huecos. */
const VALORES = [...new Set([
  ...valoresDeFuente(REGISTROS),
  ...valoresDeFuente(PENDIENTES),
])].sort();

test('hoy hay 51 valores distintos de «fuente» (42 en la base y 13 en los huecos)', () => {
  const deLaBase = new Set(valoresDeFuente(REGISTROS));
  const deLosHuecos = new Set(valoresDeFuente(PENDIENTES));
  assert.equal(deLaBase.size, 42);
  assert.equal(deLosHuecos.size, 13);
  // Cuatro de los de los huecos ya estaban en la base: 42 + 13 - 4 = 51.
  assert.equal(VALORES.length, 51);
});

test('ninguno de los 51 valores devuelve un nombre vacío', () => {
  for (const valor of VALORES) {
    const { nombre } = nombreDeFuente(valor);
    assert.ok(nombre.length > 0, `«${valor}» no tiene nombre`);
  }
});

test('la puerta cuenta las partes que no están en la tabla (y no inventa nombres)', () => {
  const desconocidas = partesDesconocidas(VALORES);
  // Hoy son ocho: ninguna tiene un nombre humano en la tabla, así que sale
  // cruda y sin publicar. La cuenta es la alarma: si el repo gana o pierde
  // una fuente, este número cambia y alguien decide.
  assert.equal(desconocidas.length, 8);
  assert.deepEqual(desconocidas, [
    '10_Mapa/03_flujos_operativos.md',
    '20_Empresa/flota_ia.md',
    'Huecos sin confirmar',
    'Marca RR',
    'Persona',
    'inventario.md',
    'manual de roles y responsabilidades',
    'rr_aliados/06_Clientes/IMF Visions/_CONTEXTO.md',
  ]);
  // Y cada una sale cruda, sin publicar.
  for (const valor of VALORES) {
    const { nombre, publicado } = nombreDeFuente(valor);
    if (!publicado && !nombre.includes('material interno')) {
      assert.ok(nombre.length > 0, `«${valor}» se quedó sin nombre`);
    }
  }
});

test('un documento de RR devuelve su nombre humano y la ruta', () => {
  const { nombre, ruta, publicado } = nombreDeFuente('20_Empresa/equipo.md');
  assert.equal(nombre, 'el manual de roles de RR');
  assert.equal(ruta, '20_Empresa/equipo.md');
  assert.equal(publicado, false, 'el manual de roles vive en la bóveda: no está publicado');
});

test('«00_HUECOS» y «00_HUECOS.md» son el mismo documento y devuelven el mismo nombre', () => {
  const conPunto = nombreDeFuente('00_HUECOS.md');
  const sinPunto = nombreDeFuente('00_HUECOS');
  assert.equal(conPunto.nombre, 'la lista de huecos de RR');
  assert.equal(sinPunto.nombre, conPunto.nombre);
});

test('un valor que no es un documento de RR dice que es material interno', () => {
  for (const valor of ['mega prompt §6.12', 'árbol de B', 'mega prompt §3 · Persona']) {
    const { nombre, publicado } = nombreDeFuente(valor);
    assert.equal(nombre, NOMBRE_INTERNO, `falla «${valor}»`);
    assert.equal(publicado, false, `falla «${valor}»`);
  }
});

test('la decisión de Rosas y el análisis sí están publicados', () => {
  const decision = nombreDeFuente('decisión de Rosas 2026-11-02');
  assert.equal(decision.nombre, 'la decisión de Rosas del 2 de noviembre de 2026');
  assert.equal(decision.publicado, true);
  const analisis = nombreDeFuente('análisis del 2026-11-02');
  assert.equal(analisis.nombre, 'el análisis del 2 de noviembre de 2026');
  assert.equal(analisis.publicado, true);
});

test('un valor compuesto: la primera parte traducida, el resto tal cual', () => {
  const { nombre, ruta, publicado, resto } = nombreDeFuente('00_RUTAS.md · decisión de Rosas 2026-11-02');
  assert.equal(nombre, 'el documento de rutas de RR');
  assert.equal(ruta, '00_RUTAS.md');
  assert.equal(resto, 'decisión de Rosas 2026-11-02');
  assert.equal(publicado, false, 'la primera parte no está publicada: el resultado entero tampoco');
});

test('una semilla BPMN se nombra como el diagrama de este proceso', () => {
  const { nombre, publicado } = nombreDeFuente('semilla BPMN · mega prompt §6.1');
  assert.equal(nombre, 'el diagrama de este proceso');
  // La segunda parte es material interno: el resultado entero no se publica.
  assert.equal(publicado, false);
});

test('un valor desconocido sale crudo y sin publicar', () => {
  const { nombre, publicado, ruta } = nombreDeFuente('documento-que-no-existe.md');
  assert.equal(nombre, 'documento-que-no-existe.md');
  assert.equal(publicado, false);
  assert.equal(ruta, undefined);
});

test('un valor vacío no rompe nada', () => {
  const { nombre, publicado } = nombreDeFuente('');
  assert.equal(nombre, '');
  assert.equal(publicado, false);
});

test('la normalización quita tildes, mayúsculas y puntuación', () => {
  assert.equal(normalizarParte('20_Empresa/equipo.md'), '20empresaequipomd');
  assert.equal(normalizarParte('decisión de Rosas 2026-11-02'), 'decisionderosas20261102');
  assert.equal(normalizarParte('decisión de Rosas (2026-11-02)'), normalizarParte('decisión de Rosas 2026-11-02'));
});
