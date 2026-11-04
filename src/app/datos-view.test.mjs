import { test } from 'node:test';
import assert from 'node:assert/strict';

import { COLECCIONES } from '../core/model.mjs';
import { crearStore } from '../core/store.mjs';
import { BASE } from '../data/base/index.mjs';
import {
  TITULOS_COLECCION,
  NUMEROS_DEL_ATLAS,
  cargarModulosDeTexto,
  describirDiff,
  resumenColecciones,
  resumenNumeros,
  resumirCarriles,
  resumirFuentes,
  textoCambio,
  textoDeCorteHumano,
  textoDeFuenteHumana,
} from './datos-view.mjs';

test('el resumen de la vista Datos trae las once colecciones del esquema v5', () => {
  const resumen = resumenColecciones(BASE);
  assert.equal(resumen.length, COLECCIONES.length);
  for (const fila of resumen) {
    assert.ok(TITULOS_COLECCION[fila.coleccion], `falta el título de ${fila.coleccion}`);
    assert.equal(typeof fila.total, 'number');
  }
  const procesos = resumen.find((fila) => fila.coleccion === 'proceso');
  assert.ok(procesos.total >= 40, 'el catálogo de procesos está incompleto');
});

test('el diff se describe en palabras: qué entra, qué sale y qué se toca', () => {
  const descritos = describirDiff([
    { coleccion: 'cliente', id: 'cliente-boga', tipo: 'cambiado', campos: ['estado'] },
    { coleccion: 'area', id: 'area-nueva', tipo: 'nuevo', campos: ['nombre'] },
    { coleccion: 'rol', id: 'rol-viejo', tipo: 'quitado', campos: [] },
  ]);
  assert.equal(descritos.length, 3);
  assert.equal(descritos[0].etiqueta, 'se toca');
  assert.equal(descritos[1].etiqueta, 'entra');
  assert.equal(descritos[2].etiqueta, 'sale');
  assert.match(textoCambio(descritos[0]), /se toca: Clientes · cliente-boga · estado/);
});

test('las fuentes y los cortes se listan sin perder ninguno', () => {
  const fuentes = resumirFuentes(BASE);
  assert.ok(fuentes.length > 3, 'hay muy pocas fuentes');
  for (const fila of fuentes) {
    assert.ok(fila.fuente.length > 0);
    assert.ok(fila.corte.length > 0);
    assert.ok(fila.registros > 0);
  }
  const total = fuentes.reduce((suma, fila) => suma + fila.registros, 0);
  const esperado = COLECCIONES.reduce((suma, coleccion) => suma + BASE[coleccion].length, 0);
  assert.equal(total, esperado, 'la lista de fuentes no cubre todos los registros');
});

test('el store de la vista Datos arranca en la base, sin cambios y validando', () => {
  const store = crearStore({ base: BASE });
  const estado = store.estado();
  assert.deepEqual(estado.diff, []);
  assert.equal(estado.schemaVersion, 5);
  const reporte = store.validar();
  assert.equal(reporte.ok, true, `errores: ${JSON.stringify(reporte.errores)}`);
});

test('exportar e importar desde la vista Datos es idempotente', () => {
  const store = crearStore({ base: BASE });
  const paquete = store.exportar();
  store.aplicar('cliente', 'cliente-boga', { estado: 'activo' });
  const conCambios = store.exportar();
  store.importar(conCambios);
  const repetido = store.exportar();
  assert.deepEqual(repetido, conCambios);
  assert.equal(repetido.schemaVersion, 5);
});

// ── Fase 2 · ítem 28 · los quince números y los nombres de carril ─────────

test('los quince números se pintan con su nombre en llano (y «—» si no se saben)', () => {
  const numeros = resumenNumeros({
    mapa: { nodos: 120, procesos: 49 },
    base: { areas: 8, lineas: 8, clientes: 11, roles: 23, personas: 7, proyectos: 10, sistemas: 12, procesos: 45 },
    catalogo: { diagramas: 16 },
    pendientes: { huecos: 21 },
    carriles: { nombresCarril: 12, carrilesSinRol: 6, anotacionesLectura: 6 },
  });
  assert.equal(numeros.length, 15);
  assert.equal(NUMEROS_DEL_ATLAS.length, 15);
  assert.equal(numeros[0].titulo, 'cuadros del mapa');
  assert.equal(numeros[0].valor, 120);
  assert.equal(numeros.at(-1).valor, 6);
  // Un grupo sin fuente: el número va en `null` (**nunca** 0) y se dice.
  const degradado = resumenNumeros({ mapa: { estado: 'sin-fuente', nodos: null, procesos: null } });
  assert.equal(degradado[0].valor, null);
  assert.equal(degradado[0].estado, 'sin-fuente');
});

test('los nombres de carril se agrupan con el proceso que los nombra', () => {
  const carriles = resumirCarriles(BASE.proceso);
  assert.equal(carriles.length, 12);
  const equipo = carriles.find((carril) => carril.nombre === 'Equipo RR');
  assert.ok(equipo, 'falta el nombre de carril «Equipo RR»');
  assert.ok(equipo.total >= 1);
  assert.ok(equipo.proceso, 'el carril no dice qué proceso lo nombra');
  // La fecha es la del proceso que lo nombra: **no se inventa** ninguna.
  assert.equal(equipo.corte, BASE.proceso.find((p) => p.id === equipo.proceso).corte);
  // Y el enlace va al diagrama de ese proceso (si tiene).
  assert.ok(equipo.ruta.startsWith('#/bpmn/'));
});

test('la fuente se escribe con su nombre humano y el corte como «Verificado hasta»', async () => {
  // Los módulos de texto se cargan con `await import()` (§4.2).
  await cargarModulosDeTexto();
  assert.equal(textoDeFuenteHumana('20_Empresa/equipo.md'), 'el manual de roles de RR');
  assert.equal(textoDeFuenteHumana(''), 'sin confirmar');
  assert.equal(textoDeCorteHumano('2026-09-26'), 'Verificado hasta: 26/09/2026');
  assert.equal(textoDeCorteHumano(''), 'Verificado hasta: —');
});

test('los nombres de carril se separan en los dos grupos (columna / bloque)', () => {
  const carriles = resumirCarriles(BASE.proceso);
  const columnas = carriles.filter((carril) => carril.grupo === 'columna');
  const bloques = carriles.filter((carril) => carril.grupo === 'bloque');
  assert.equal(columnas.length, 6);
  assert.equal(bloques.length, 6);
  // El criterio técnico no se escribe: solo se usa para separar.
  assert.ok(bloques.every((carril) => carril.nombre.startsWith('Equipo RR · ')));
  assert.ok(columnas.every((carril) => !carril.nombre.startsWith('Equipo RR · ')));
});
