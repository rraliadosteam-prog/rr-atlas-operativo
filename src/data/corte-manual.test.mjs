import test from 'node:test';
import assert from 'node:assert/strict';
import { CORTE, ESTADOS_CLIENTE } from './corte-manual.mjs';

test('corte operativo: clientes con estado conocido, detalle y etiqueta honesta', () => {
  assert.equal(CORTE.clientes.length, 12);
  const estados = new Set(ESTADOS_CLIENTE.map(([e]) => e));
  for (const cliente of CORTE.clientes) {
    assert.ok(estados.has(cliente.estado), cliente.nombre);
    assert.ok(cliente.detalle, cliente.nombre);
    assert.ok(cliente.certeza, cliente.nombre);
  }
  assert.match(CORTE.etiqueta, /4-dic-2026/);
  assert.match(CORTE.etiqueta, /no es en vivo/);
});

test('corte operativo: conserva los pendientes informados por Dirección', () => {
  const porNombre = new Map(CORTE.clientes.map((cliente) => [cliente.nombre, cliente]));
  assert.equal(porNombre.get('Candilejas + 553')?.estado, 'pausado');
  assert.equal(porNombre.get('C2LS')?.estado, 'programado');
  assert.equal(porNombre.get('BOGA')?.estado, 'pendiente');
  assert.match(porNombre.get('Villa Padel')?.detalle ?? '', /5-dic/);
  assert.match(porNombre.get('BOGA')?.detalle ?? '', /no contabilizado/);
});

test('corte operativo: desarrollos e inventario no inventan estados cerrados', () => {
  for (const desarrollo of CORTE.desarrollos) {
    assert.ok(['verde', 'mostaza', 'rojo'].includes(desarrollo.semaforo), desarrollo.nombre);
    assert.doesNotMatch(desarrollo.nombre, /gen[eé]rico/i);
  }
  assert.ok(CORTE.desarrollosInventariados.length >= CORTE.desarrollos.length);
  assert.ok(CORTE.desarrollosInventariados.includes('RR Adquisición de Talentos'));
});

test('corte operativo: muestra los diez macroflujos de Drive', () => {
  assert.equal(CORTE.macroflujos.length, 10);
  assert.ok(CORTE.macroflujos.every((flujo) => flujo.nombre && flujo.recorrido));
});
