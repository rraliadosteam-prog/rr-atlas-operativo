// El índice del Atlas (fase 2 · ítem 74).
//
//   node --test src/core/indice.test.mjs
//
// La prueba **no** usa `construirIndice()` para comprobar `construirIndice()`:
// los números están **fijos como constantes** contra las fuentes reales del
// repo, y las **49 parejas** de la regla del Anexo A están **escritas** una
// por una. Si el repo gana o pierde una pieza, esta prueba avisa y alguien
// decide (no se adjusts el número a mano).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PROCEDENCIA_COMPLETA,
  PROCEDENCIA_FUENTE_INCOMPLETA,
  PROCEDENCIA_SIN_FUENTE,
  PROCEDENCIA_SIN_PUBLICAR,
  PLURALES_TIPO,
  ROTULO_SIN_DOCUMENTAR,
  TITULOS_TIPO,
  TIPOS_INDICE,
  construirIndice,
  jaccard,
  normalizarNombre,
  piezasQueCasan,
  procedenciaDe,
  rutasNoSoportadas,
  singular,
  tituloDeGrupo,
  tituloSinCodigo,
} from './indice.mjs';
import { RUTAS_SOPORTADAS, rutaSoportada } from './rr-tree.mjs';
import { BASE } from '../data/base/index.mjs';
import { createRRGraph, processRows } from '../data/rr-tree.mjs';
import { PENDIENTES } from '../data/pendientes.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const leerCatalogo = async () => {
  const crudo = await readFile(resolve(RAIZ, 'src/bpmn/seeds/index.json'), 'utf8');
  return JSON.parse(crudo).procesos;
};

/** El índice con los datos de hoy (el mismo camino que la app). */
const indiceDeHoy = async () => {
  const catalogo = await leerCatalogo();
  return construirIndice({ mapa: createRRGraph(), base: BASE, catalogo });
};

// ── Las doce clases y su número (fase 2 · ítem 73) ─────────────────────────

test('las doce clases tienen el número que dice la especificación', async () => {
  const indice = await indiceDeHoy();

  assert.equal(indice.entradas.length, 293);
  assert.deepEqual(indice.resumen.porTipo, {
    nodo: 120,
    proceso: 45,
    diagrama: 16,
    area: 8,
    linea: 8,
    cliente: 11,
    rol: 23,
    persona: 7,
    proyecto: 10,
    sistema: 12,
    hueco: 21,
    carril: 12,
  });
  assert.equal(indice.descartadas.length, 0);
});

test('los doce tipos literales, sus títulos y sus plurales son los escritos', () => {
  assert.deepEqual([...TIPOS_INDICE], [
    'nodo', 'proceso', 'diagrama', 'area', 'linea', 'cliente',
    'rol', 'persona', 'proyecto', 'sistema', 'hueco', 'carril',
  ]);
  assert.deepEqual(TITULOS_TIPO, {
    nodo: 'Cuadros del mapa',
    proceso: 'Procesos de la base',
    diagrama: 'Diagramas',
    area: 'Áreas',
    linea: 'Líneas de negocio',
    cliente: 'Clientes',
    rol: 'Roles',
    persona: 'Personas',
    proyecto: 'Proyectos',
    sistema: 'Sistemas',
    hueco: 'Puntos por confirmar',
    carril: 'Columnas y bloques de los diagramas',
  });
  assert.equal(tituloDeGrupo('nodo', 120), '120 cuadros');
  assert.equal(tituloDeGrupo('nodo', 1), '1 cuadro');
  assert.equal(tituloDeGrupo('carril', 12), '12 columnas y bloques');
  assert.equal(tituloDeGrupo('hueco', 21), '21 puntos por confirmar');
  assert.equal(tituloDeGrupo('linea', 8), '8 líneas de negocio');
  assert.equal(tituloDeGrupo('rol', 1), '1 rol');
  // El plural se calcula con el número: no hay ningún plural escrito a mano.
  for (const tipo of TIPOS_INDICE) {
    assert.equal(PLURALES_TIPO[tipo].length, 2);
  }
});

// ── Cada ficha: lo que tiene y lo que no ─────────────────────────────────

test('ninguna ficha viene sin tipo, sin id o sin título', async () => {
  const indice = await indiceDeHoy();
  for (const entrada of indice.entradas) {
    assert.ok(entrada.tipo, 'una ficha sin tipo');
    assert.ok(entrada.id, 'una ficha sin id');
    assert.ok(entrada.titulo, 'una ficha sin título');
    assert.equal(typeof entrada.resumen, 'string');
    assert.equal(typeof entrada.fuente, 'string');
    assert.equal(typeof entrada.corte, 'string');
    assert.equal(typeof entrada.estado, 'string');
  }
});

test('toda ficha trae fuente y corte, o una procedencia visible', async () => {
  const indice = await indiceDeHoy();
  for (const entrada of indice.entradas) {
    const conLosDos = Boolean(entrada.fuente.trim()) && Boolean(entrada.corte.trim());
    assert.ok(
      conLosDos || entrada.procedencia !== PROCEDENCIA_COMPLETA,
      `la ficha ${entrada.tipo}:${entrada.id} no dice de dónde sale`,
    );
  }
});

test('las 136 fichas sin fuente ni corte son las del mapa y las de los diagramas', async () => {
  const indice = await indiceDeHoy();
  const sinDocumentar = indice.sinDocumentar;
  assert.equal(sinDocumentar.length, 136);
  assert.equal(sinDocumentar.filter((entrada) => entrada.tipo === 'nodo').length, 120);
  assert.equal(sinDocumentar.filter((entrada) => entrada.tipo === 'diagrama').length, 16);
  // Los 21 «sin confirmar» **no** se mezclan con estas 136 (D18).
  assert.equal(sinDocumentar.filter((entrada) => entrada.tipo === 'hueco').length, 0);
  assert.equal(indice.entradas.filter((entrada) => entrada.tipo === 'hueco').length, 21);
  // Y el rótulo de pantalla es el que el dueño decidió (respuesta 2A).
  assert.equal(ROTULO_SIN_DOCUMENTAR, 'Sin documentar');
});

test('la procedencia de una entrada: completa, sin-fuente o fuente-incompleta', async () => {
  assert.equal(procedenciaDe('20_Empresa/equipo.md', '2026-09-26'), PROCEDENCIA_COMPLETA);
  assert.equal(procedenciaDe('', ''), PROCEDENCIA_SIN_FUENTE);
  assert.equal(procedenciaDe('  ', undefined), PROCEDENCIA_SIN_FUENTE);
  assert.equal(procedenciaDe('atlas_mapa/inventario_v0.md', ''), PROCEDENCIA_FUENTE_INCOMPLETA);
  // `sin-publicar` está en el vocabulario (ítem 21) pero **ninguna** ficha
  // lo lleva hoy: el número que el dueño aprobó (136) manda.
  assert.equal(PROCEDENCIA_SIN_PUBLICAR, 'sin-publicar');
});

test('una fuente ausente devuelve «sin-fuente» sin lanzar', async () => {
  const indice = construirIndice({
    mapa: createRRGraph(),
    base: { ...BASE, proceso: [{ id: 'proceso-x', nombre: 'Un proceso', fuente: '', corte: '2026-01-01' }] },
    catalogo: [],
  });
  const ficha = indice.entradas.find((entrada) => entrada.id === 'proceso-x');
  assert.equal(ficha.procedencia, PROCEDENCIA_SIN_FUENTE);
});

test('una fuente incompleta devuelve «fuente-incompleta»', async () => {
  const indice = construirIndice({
    mapa: createRRGraph(),
    base: { ...BASE, proceso: [{ id: 'proceso-y', nombre: 'Otro proceso', fuente: 'mega prompt §6.1', corte: '' }] },
    catalogo: [],
  });
  const ficha = indice.entradas.find((entrada) => entrada.id === 'proceso-y');
  assert.equal(ficha.procedencia, PROCEDENCIA_FUENTE_INCOMPLETA);
});

test('una entrada sin título se cuenta como descartada (no desaparece en silencio)', async () => {
  const indice = construirIndice({
    mapa: { nodes: [{ id: 'nodo-sin-titulo', type: 'process', title: '' }] },
    base: {},
    catalogo: [],
    huecos: [],
  });
  assert.equal(indice.entradas.length, 0);
  assert.equal(indice.descartadas.length, 1);
  assert.equal(indice.descartadas[0].motivo, 'sin-titulo');
  assert.equal(indice.descartadas[0].tipo, 'nodo');
});

// ── Las rutas: ninguna inventada ─────────────────────────────────────────

test('ninguna ruta que emite el índice es una ruta que el enrutador no entiende', async () => {
  const indice = await indiceDeHoy();
  assert.deepEqual(rutasNoSoportadas(indice), []);
  for (const entrada of indice.entradas) {
    if (!entrada.ruta) continue;
    assert.ok(rutaSoportada(entrada.ruta), `ruta no soportada: ${entrada.ruta}`);
  }
});

test('las cuatro rutas son las que el enrutador entiende hoy', () => {
  assert.deepEqual(RUTAS_SOPORTADAS.map((ruta) => ruta.nombre), ['datos', 'bpmn', 'flujo', 'proceso']);
  assert.ok(rutaSoportada('#/datos'));
  assert.ok(rutaSoportada('#/bpmn/algun_id'));
  assert.ok(rutaSoportada('#flujo/algun_id'));
  assert.ok(rutaSoportada('#proceso/algun_id'));
  // `#/proceso/<id>` **no** funciona: la ruta mala no falla, no hace nada.
  assert.equal(rutaSoportada('#/proceso/algun_id'), false);
});

test('solo los 136 cuadros y diagramas tienen a dónde ir', async () => {
  const indice = await indiceDeHoy();
  const conRuta = indice.entradas.filter((entrada) => entrada.ruta);
  assert.equal(conRuta.length, 136);
  assert.equal(conRuta.filter((entrada) => entrada.tipo === 'nodo').length, 120);
  assert.equal(conRuta.filter((entrada) => entrada.tipo === 'diagrama').length, 16);
  // El cuadro del mapa: `#proceso/<id>`, **sin barra** después de la almohadilla.
  const cuadro = conRuta.find((entrada) => entrada.tipo === 'nodo');
  assert.ok(cuadro.ruta.startsWith('#proceso/'));
  // El diagrama: `#/bpmn/<id>`.
  const diagrama = conRuta.find((entrada) => entrada.tipo === 'diagrama');
  assert.ok(diagrama.ruta.startsWith('#/bpmn/'));
  // El índice **no** emite rutas de flujo (esa vista está muerta en producción).
  assert.equal(indice.entradas.filter((entrada) => String(entrada.ruta ?? '').startsWith('#flujo/')).length, 0);
});

// ── Los huecos y los carriles: se cuentan, no se rellenan ────────────────

test('los 21 huecos salen con su fuente y su corte, y «sin confirmar»', async () => {
  const indice = await indiceDeHoy();
  const huecos = indice.entradas.filter((entrada) => entrada.tipo === 'hueco');
  assert.equal(huecos.length, 21);
  for (const hueco of huecos) {
    assert.ok(hueco.fuente, `el hueco ${hueco.id} no dice de dónde sale`);
    assert.ok(hueco.corte, `el hueco ${hueco.id} no dice hasta qué fecha`);
    assert.equal(hueco.estado, 'sin confirmar');
  }
});

test('la regla de los 6 + 6 de los nombres de carril', async () => {
  const indice = await indiceDeHoy();
  const carriles = indice.entradas.filter((entrada) => entrada.tipo === 'carril');
  assert.equal(carriles.length, 12);
  const anotaciones = carriles.filter((entrada) => entrada.titulo.startsWith('Equipo RR · ')).length;
  assert.equal(anotaciones, 6);
  assert.equal(carriles.length - anotaciones, 6);
  // Los nombres de carril salen «sin confirmar»: el índice **no rellena**.
  for (const carril of carriles) assert.equal(carril.estado, 'sin confirmar');
});

// ── Las piezas (respuesta 1A del dueño · Anexo A) ────────────────────────

/** Las 49 parejas del Anexo A, **escritas una por una**. */
const PAREJAS = Object.freeze([
  // R1 · la semilla exacta del fichero del diagrama (16).
  ['R1', 'proceso:proceso-gobierno-documental', 'diagrama:gobierno_como_se_gobierna_la_documentacion'],
  ['R1', 'proceso:proceso-de-donde-sale-la-respuesta', 'diagrama:informacion_de_donde_sale_la_respuesta'],
  ['R1', 'proceso:proceso-oportunidad-cliente', 'diagrama:ventas_como_una_oportunidad_se_convierte_en_cliente'],
  ['R1', 'proceso:proceso-alianzas', 'diagrama:alianzas_como_nace_una_alianza'],
  ['R1', 'proceso:proceso-despues-de-firmar', 'diagrama:clientes_que_pasa_despues_de_que_firman'],
  ['R1', 'proceso:proceso-desarrollo-produccion', 'diagrama:desarrollo_como_llega_un_producto_de_software_a_produccion'],
  ['R1', 'proceso:proceso-produccion-pieza', 'diagrama:produccion_como_se_hace_una_pieza'],
  ['R1', 'proceso:proceso-despues-de-entregar', 'diagrama:clientes_que_pasa_despues_de_entregar'],
  ['R1', 'proceso:proceso-como-entra-y-sale-la-plata', 'diagrama:finanzas_como_entra_y_se_sale_la_plata'],
  ['R1', 'proceso:proceso-facturacion-cuenta-cobro', 'diagrama:finanzas_como_entra_un_peso_a_la_cuenta'],
  ['R1', 'proceso:proceso-pagos-colaboradores', 'diagrama:finanzas_como_se_le_paga_a_alguien'],
  ['R1', 'proceso:proceso-la-quincena', 'diagrama:finanzas_la_quincena'],
  ['R1', 'proceso:proceso-uso-de-ia', 'diagrama:ia_como_se_usa_la_ia_en_rr_aliados'],
  ['R1', 'proceso:proceso-trabajo-a-agente', 'diagrama:ia_como_se_convierte_un_trabajo_repetitivo_en_un_agente'],
  ['R1', 'proceso:proceso-soporte', 'diagrama:soporte_como_se_resuelve_un_problema_de_un_cliente'],
  ['R1', 'proceso:proceso-firma-contrato', 'diagrama:legal_como_se_firma_un_contrato'],
  // R2 · el rol `rol-bot-` con el bot del mapa (14).
  ['R2', 'nodo:bot-captacion', 'rol:rol-bot-captacion'],
  ['R2', 'nodo:bot-bot-ropa-saas', 'rol:rol-bot-ropa-saas'],
  ['R2', 'nodo:bot-bot-resto-saas', 'rol:rol-bot-resto-saas'],
  ['R2', 'nodo:bot-bot-buen-puente', 'rol:rol-bot-buen-puente'],
  ['R2', 'nodo:bot-bot-creadores', 'rol:rol-bot-creadores'],
  ['R2', 'nodo:bot-marca-rr', 'rol:rol-bot-marca-rr'],
  ['R2', 'nodo:bot-media-manager', 'rol:rol-bot-media-manager'],
  ['R2', 'nodo:bot-fin', 'rol:rol-bot-fin'],
  ['R2', 'nodo:bot-gains', 'rol:rol-bot-gains'],
  ['R2', 'nodo:bot-becas-y-exposicion', 'rol:rol-bot-becas-exposicion'],
  ['R2', 'nodo:bot-pingui', 'rol:rol-bot-pingui'],
  ['R2', 'nodo:bot-secre', 'rol:rol-bot-secre'],
  ['R2', 'nodo:bot-botardo-bot-fin', 'rol:rol-bot-botardo'],
  ['R2', 'nodo:bot-atlas', 'rol:rol-bot-atlas'],
  // R3 · la línea de negocio con su línea del mapa (7; una con excepción).
  ['R3', 'nodo:line-ropa', 'linea:linea-saas-ropa'],
  ['R3-excepcion', 'nodo:line-restaurantes', 'linea:linea-saas-resto'],
  ['R3', 'nodo:line-buen-puente', 'linea:linea-buen-puente'],
  ['R3', 'nodo:line-creadores', 'linea:linea-creadores'],
  ['R3', 'nodo:line-a-la-medida', 'linea:linea-desarrollo-medida'],
  ['R3', 'nodo:line-contenido', 'linea:linea-contenido'],
  ['R3', 'nodo:line-otras', 'linea:linea-otras'],
  // R4 · el título idéntico (5).
  ['R4', 'nodo:process-al-1', 'proceso:proceso-alianzas'],
  ['R4', 'nodo:process-in-4', 'proceso:proceso-firma-contrato'],
  ['R4', 'nodo:process-in-6', 'proceso:proceso-soporte'],
  ['R4', 'nodo:process-in-12', 'proceso:proceso-gobierno-documental'],
  ['R4', 'nodo:process-in-13', 'proceso:proceso-de-donde-sale-la-respuesta'],
  // R5 · el título evidente (7).
  ['R5', 'nodo:process-cp-2', 'proceso:proceso-produccion-pieza'],
  ['R5', 'nodo:process-pl-1', 'proceso:proceso-playbooks-segmento'],
  ['R5', 'nodo:process-in-1', 'proceso:proceso-facturacion-cuenta-cobro'],
  ['R5', 'nodo:process-in-2', 'proceso:proceso-pagos-colaboradores'],
  ['R5', 'nodo:process-in-3', 'proceso:proceso-la-quincena'],
  ['R5', 'nodo:process-in-10', 'proceso:proceso-trabajo-a-agente'],
  ['R5', 'nodo:process-in-14', 'proceso:proceso-talento'],
]);

test('la regla empareja exactamente las 49 parejas del Anexo A', async () => {
  const indice = await indiceDeHoy();
  const obtenidas = indice.parejas
    .map((pareja) => [pareja.regla, pareja.a, pareja.b])
    .sort();
  const esperadas = PAREJAS.map(([regla, a, b]) => [regla, a, b]).sort();
  assert.equal(obtenidas.length, 49);
  assert.deepEqual(obtenidas, esperadas);
  // Y cada pareja es una relación entre dos fichas de la misma pieza.
  for (const pareja of indice.parejas) {
    const pieza = indice.piezas.find((item) => item.formas.some((forma) => `${forma.tipo}:${forma.id}` === pareja.a));
    assert.ok(pieza, `la pareja ${pareja.a} no está en ninguna pieza`);
    assert.ok(pieza.formas.some((forma) => `${forma.tipo}:${forma.id}` === pareja.b));
  }
});

test('el recuento de piezas: 244 (10 de tres, 29 de dos y 205 de una)', async () => {
  const indice = await indiceDeHoy();
  assert.equal(indice.piezas.length, 244);
  const deTres = indice.piezas.filter((pieza) => pieza.formas.length === 3);
  const deDos = indice.piezas.filter((pieza) => pieza.formas.length === 2);
  const deUna = indice.piezas.filter((pieza) => pieza.formas.length === 1);
  assert.equal(deTres.length, 10);
  assert.equal(deDos.length, 29);
  assert.equal(deUna.length, 205);
  // 10 × 3 + 29 × 2 + 205 × 1 = 293 fichas.
  assert.equal(deTres.length * 3 + deDos.length * 2 + deUna.length, 293);
  // 293 − 49 = 244.
  assert.equal(indice.entradas.length - 49, indice.piezas.length);
});

test('las 88 fichas con más de una forma se agrupan en 39 piezas', async () => {
  const indice = await indiceDeHoy();
  assert.equal(indice.resumen.fichasConVariasFormas, 88);
  assert.equal(indice.resumen.piezasConVariasFormas, 39);
});

test('cada pieza dice qué fichas la forman, y la clave `tipo:id` es única', async () => {
  const indice = await indiceDeHoy();
  const claves = new Set();
  for (const entrada of indice.entradas) {
    const clave = `${entrada.tipo}:${entrada.id}`;
    assert.equal(claves.has(clave), false, `la clave ${clave} está repetida`);
    claves.add(clave);
  }
  for (const pieza of indice.piezas) {
    assert.ok(pieza.formas.length >= 1);
    for (const forma of pieza.formas) assert.ok(claves.has(`${forma.tipo}:${forma.id}`));
  }
  // Toda ficha está en una pieza (ninguna se pierde).
  const enPiezas = indice.piezas.reduce((suma, pieza) => suma + pieza.formas.length, 0);
  assert.equal(enPiezas, 293);
});

// ── La regla, por dentro ─────────────────────────────────────────────────

test('la normalización quita tildes, palabras vacías y plurales', () => {
  assert.equal(normalizarNombre('Alianzas y referidos'), 'alianza referido');
  assert.equal(normalizarNombre('Bot Captación'), 'bot captacion');
  assert.equal(normalizarNombre('Bot Captación', { quitarBot: true }), 'captacion');
  assert.equal(normalizarNombre('Botardo', { quitarBot: true }), 'botardo');
  assert.equal(normalizarNombre('Bot Botardo', { quitarBot: true }), 'botardo');
  assert.equal(normalizarNombre('Bot Becas y Exposicion', { quitarBot: true }), 'beca exposicion');
  assert.equal(normalizarNombre('Bot Becas de Exposición', { quitarBot: true }), 'beca exposicion');
  assert.equal(singular('bots'), 'bot');
  assert.equal(singular('clientes'), 'cliente');
  assert.equal(singular('playbooks'), 'playbook');
});

test('el índice de Jaccard es el que dice el Anexo A', () => {
  assert.equal(jaccard('produccion pieza publicacion', 'produccion pieza contenido'), 0.5);
  assert.equal(jaccard('playbook comercial segmento', 'playbook segmento'), 2 / 3);
  assert.equal(jaccard('', 'algo'), 0);
});

test('el título del mapa se compara sin el código', () => {
  assert.equal(tituloSinCodigo({ title: 'AL-1 · Alianzas y referidos', shortTitle: 'AL-1' }), 'Alianzas y referidos');
  assert.equal(tituloSinCodigo({ title: 'Sin código' }), 'Sin código');
  // Sin quitar el código la regla daría 45 parejas, no 49 (Anexo A.4).
  assert.equal(processRows.length, 49);
});

// ── El buscador: un resultado por pieza ──────────────────────────────────

test('el buscador devuelve una pieza por resultado, con sus formas', async () => {
  const indice = await indiceDeHoy();
  const piezas = piezasQueCasan(indice, 'Bot Fin');
  assert.equal(piezas.length, 1);
  assert.deepEqual(piezas[0].formas.map((forma) => forma.tipo), ['nodo', 'rol']);
  assert.equal(piezas[0].formas[0].id, 'bot-fin');
  assert.equal(piezas[0].formas[1].id, 'rol-bot-fin');
});

test('el buscador encuentra un proceso de la base, un cliente y un punto por confirmar', async () => {
  const indice = await indiceDeHoy();
  assert.ok(piezasQueCasan(indice, 'Gobierno documental').length >= 1);
  assert.ok(piezasQueCasan(indice, 'BOGA').length >= 1);
  assert.ok(piezasQueCasan(indice, 'SLA de soporte').length >= 1);
});

test('una palabra que no está no devuelve nada', async () => {
  const indice = await indiceDeHoy();
  assert.deepEqual(piezasQueCasan(indice, 'palabra que no existe 12345'), []);
  assert.deepEqual(piezasQueCasan(indice, '   '), []);
});
