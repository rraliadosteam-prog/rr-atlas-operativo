import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BASE, EMPRESA } from './index.mjs';
import { COLECCIONES, SCHEMA_VERSION, crearModelo, exportar, fusionar, importar, validar } from '../../core/model.mjs';
import { crearStore } from '../../core/store.mjs';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** Los 16 campos del registro de la empresa (`empresa.json:2-25`). */
const CAMPOS_EMPRESA = [
  'id', 'nombre', 'razonSocial', 'sede', 'constitucion', 'tagline',
  'posicionamiento', 'formaDeTrabajo', 'capacidades', 'principios',
  'descripcion', 'fuente', 'corte', 'estado', 'etiquetas', 'actualizadoEn',
];

test('la base v5 pasa el validador completo', () => {
  const reporte = validar(crearModelo(BASE));
  assert.deepEqual(reporte.errores, []);
  assert.equal(reporte.ok, true);
});

test('la base trae las colecciones del esquema v5', () => {
  for (const coleccion of COLECCIONES) {
    assert.ok(Array.isArray(BASE[coleccion]), `falta ${coleccion}`);
  }
  assert.ok(BASE.proceso.length >= 40, 'el catálogo de procesos está incompleto');
  assert.ok(BASE.cliente.length === 11, 'faltan clientes');
  assert.ok(BASE.rol.length >= 20, 'faltan roles');
});

test('toda entidad de la base lleva fuente y corte', () => {
  const entidades = fusionar(crearModelo(BASE)).entidades;
  for (const coleccion of COLECCIONES) {
    for (const registro of entidades[coleccion]) {
      assert.equal(typeof registro.fuente, 'string', `${coleccion}.${registro.id} sin fuente`);
      assert.equal(typeof registro.corte, 'string', `${coleccion}.${registro.id} sin corte`);
      assert.ok(registro.fuente.length > 0 && registro.corte.length > 0, `${coleccion}.${registro.id} con fuente o corte vacío`);
    }
  }
});

test('la base no trae cifras financieras', () => {
  const entidades = fusionar(crearModelo(BASE)).entidades;
  const texto = JSON.stringify(entidades);
  assert.equal(/\$\s?\d/.test(texto), false, 'hay un monto con signo de pesos');
  assert.equal(/\bCOP\b/.test(texto), false, 'hay una cifra en COP');
  assert.equal(/\d{1,3}(?:[.,]\d{3})+(?!\d)/.test(texto), false, 'hay un monto con separador de miles');
  assert.equal(/\b\d+\s*mes(es)?\s+de\s+runway\b/i.test(texto), false, 'hay una cifra de runway');
  assert.equal(/\bsaldo\b/i.test(texto), false, 'hay un saldo');
});

test('los 16 procesos con semilla BPMN están en estado válido', async () => {
  const index = JSON.parse(await readFile(resolve(root, 'src/bpmn/seeds/index.json'), 'utf8'));
  const entidades = fusionar(crearModelo(BASE)).entidades;
  for (const proceso of index.procesos) {
    const registro = entidades.proceso.find((item) => item.semilla === proceso.archivo);
    assert.ok(registro, `falta el proceso de la semilla ${proceso.archivo}`);
    assert.equal(registro.estadoBpmn, 'válido', `${proceso.archivo} no está en estado válido`);
  }
});

test('la empresa tiene identidad, capacidades y principios', () => {
  assert.equal(EMPRESA.razonSocial, 'RR ALIADOS S.A.S.');
  assert.ok(EMPRESA.capacidades.includes('Marca'));
  assert.ok(EMPRESA.principios.length >= 5);
  assert.equal(EMPRESA.fuente, '20_Empresa/identidad.md');
});

// ── Fase 2 · ítem 19 y 20: la empresa sale de la base, fuera de las colecciones

test('la empresa llega íntegra en la base, con sus 16 campos', () => {
  assert.deepEqual(Object.keys(BASE.empresa).sort(), [...CAMPOS_EMPRESA].sort());
  assert.equal(BASE.empresa.id, 'empresa-rr');
  // El lema se llama `tagline`: no hay campo «lema».
  assert.equal(BASE.empresa.tagline, 'Con las manos en el fuego');
  assert.ok(!('lema' in BASE.empresa));
  assert.equal(BASE.empresa.fuente, '20_Empresa/identidad.md');
  assert.equal(BASE.empresa.corte, '2026-09-26');
  assert.ok(Array.isArray(BASE.empresa.capacidades));
  assert.ok(Array.isArray(BASE.empresa.principios));
  assert.ok(Array.isArray(BASE.empresa.etiquetas));
});

test('la puerta de la base: las once colecciones son listas y la empresa es un objeto', () => {
  const base = BASE;
  for (const coleccion of COLECCIONES) assert.ok(Array.isArray(base[coleccion]));
  assert.equal(base.empresa?.id, 'empresa-rr');
  assert.ok(!COLECCIONES.includes('empresa'));
});

test('el esquema sigue en 5 y la empresa no entra en el esquema', () => {
  assert.equal(SCHEMA_VERSION, 5);
  assert.ok(!COLECCIONES.includes('empresa'));
});

test('importar y exportar siguen siendo idempotentes con la empresa en la base', () => {
  const paquete = exportar(crearModelo(BASE), { exportadoEn: '2026-11-04T00:00:00.000Z' });
  const reexportado = exportar(importar(paquete), { exportadoEn: '2026-11-04T00:00:00.000Z' });
  assert.deepEqual(reexportado, paquete);
  // El paquete exportado transporta el diff local, no el catálogo: la empresa
  // no viaja en él.
  assert.ok(!('empresa' in paquete.base));
  assert.ok(!('empresa' in paquete.cambios));
});

test('el store pierde la empresa en el borde (crearModelo solo recorre COLECCIONES)', () => {
  const store = crearStore({ base: BASE });
  const estado = store.estado();
  assert.ok(!('empresa' in estado.entidades));
  assert.throws(() => store.aplicar('empresa', 'empresa-rr', { nombre: 'otra' }), (error) => error.code === 'COLECCION');
});
