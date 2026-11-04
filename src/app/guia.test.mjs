// La guía «Qué es esto» como dato (fase 2 · ítems 66 y 71).
//
//   node --test src/app/guia.test.mjs
//
// Lo que se comprueba aquí es lo que se puede comprobar sin navegador:
//
// 1. **Los diez pasos**: que están los diez, que cada uno tiene sus tres
//    líneas, su línea «para cuándo», su lista de fuentes y su fase.
// 2. **Las fuentes**: que la lista nunca está vacía y que ninguna entrada es
//    la propia especificación (nadie escribe «este documento» como fuente).
// 3. **Los controles**: que ningún par (atributo, valor) está repetido
//    entre pasos y que **todo** control de `index.html` tiene su entrada con
//    texto no vacío (esto es lo que comprueba la puerta M2, ítem 79).
// 4. **La copia del texto de RR**: que los 16 campos de `empresa.json`
//    coinciden con los del paso 1 (lo que la puerta `guia-app-paso-a-paso`
//    comprobará en el bloque 4/5, ítem 88).
// 5. **La fase**: que el número de fase **no** se escribe nunca en pantalla
//    y que un paso que todavía no llega dice «Pronto» con su razón debajo.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  EMPRESA_GUIA,
  FASE_ACTUAL,
  PASOS_GUIA,
  ROTULO_PRONTO,
  TEXTO_PRONTO,
  TOTAL_PASOS_GUIA,
  controlesDeGuia,
  indiceDePaso,
  pasoEstaListo,
  pasoPorId,
  textoDeFuentes,
} from './guia.mjs';

const RAIZ = resolve(import.meta.dirname, '..', '..');
const HTML = readFileSync(resolve(RAIZ, 'index.html'), 'utf8');
const EMPRESA = JSON.parse(readFileSync(resolve(RAIZ, 'src', 'data', 'base', 'empresa.json'), 'utf8'));

/** Los textos de un paso, juntados (para buscar una palabra). */
const textoDe = (paso) => [paso.titulo, paso.queEs, paso.queHace, paso.paraQueLoUsaRR, paso.paraCuando].join(' ');

// ── Los diez pasos ────────────────────────────────────────────────────────

test('La guía tiene diez pasos', () => {
  assert.equal(PASOS_GUIA.length, 10);
  assert.equal(TOTAL_PASOS_GUIA, 10);
});

test('Cada paso tiene las tres líneas, su «para cuándo», su fuente y su fase', () => {
  for (const paso of PASOS_GUIA) {
    assert.equal(typeof paso.id, 'string', `el paso ${paso.titulo} tiene id`);
    assert.ok(paso.id.trim(), `el paso ${paso.titulo} tiene id con texto`);
    assert.ok(paso.titulo.trim(), `el paso ${paso.id} tiene título`);
    for (const campo of ['queEs', 'queHace', 'paraQueLoUsaRR', 'paraCuando']) {
      assert.equal(typeof paso[campo], 'string', `el paso ${paso.id} tiene ${campo}`);
      assert.ok(paso[campo].trim().length > 10, `el paso ${paso.id} explica ${campo} (no está vacío)`);
    }
    assert.ok(Array.isArray(paso.fuente), `el paso ${paso.id} tiene la lista de fuentes`);
    assert.ok(paso.fuente.length > 0, `el paso ${paso.id} tiene al menos una fuente`);
    assert.ok(Number.isInteger(paso.fase), `el paso ${paso.id} tiene fase (un número)`);
    assert.ok(paso.fase >= 1, `el paso ${paso.id} tiene una fase real`);
    assert.ok(Array.isArray(paso.controles), `el paso ${paso.id} tiene la lista de controles`);
  }
});

test('Los ids de los pasos son únicos', () => {
  const ids = PASOS_GUIA.map((paso) => paso.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('El paso 7 y el paso 9 llevan su fase (4 y 3): todavía no llegan', () => {
  const paso7 = PASOS_GUIA[6];
  const paso9 = PASOS_GUIA[8];
  assert.equal(paso7.fase, 4);
  assert.equal(paso9.fase, 3);
  assert.ok(paso7.fase > FASE_ACTUAL, 'el paso 7 todavía no llega');
  assert.ok(paso9.fase > FASE_ACTUAL, 'el paso 9 todavía no llega');
  assert.equal(pasoEstaListo(paso7), false);
  assert.equal(pasoEstaListo(paso9), false);
});

test('Un paso que todavía no llega tiene su razón escrita', () => {
  for (const paso of PASOS_GUIA) {
    if (pasoEstaListo(paso)) continue;
    assert.equal(typeof paso.motivoPronto, 'string', `el paso ${paso.id} explica por qué no llega`);
    assert.ok(paso.motivoPronto.trim().length > 20, `el paso ${paso.id} explica su motivo con texto`);
  }
});

// ── La fase no se escribe en pantalla (D7) ────────────────────────────────

test('El número de fase no se escribe nunca en pantalla', () => {
  for (const paso of PASOS_GUIA) {
    assert.equal(/fase\s*\d/i.test(textoDe(paso)), false, `el paso ${paso.id} no habla de fases`);
    assert.equal(/fase/i.test(textoDe(paso)), false, `el paso ${paso.id} no habla de fases`);
    if (paso.motivoPronto) {
      assert.equal(/fase/i.test(paso.motivoPronto), false, `el motivo del paso ${paso.id} no habla de fases`);
    }
  }
});

test('El rótulo «Pronto» y el texto de «Lo preparamos…» están escritos', () => {
  assert.equal(ROTULO_PRONTO, 'Pronto');
  assert.equal(
    TEXTO_PRONTO,
    'Lo preparamos: esta parte todavía no está. Cuando llegue, se explicará aquí.',
  );
});

// ── Las fuentes ───────────────────────────────────────────────────────────

test('Ninguna fuente de un paso es la especificación', () => {
  for (const paso of PASOS_GUIA) {
    for (const fuente of paso.fuente) {
      assert.equal(typeof fuente, 'string', `la fuente del paso ${paso.id} es texto`);
      assert.ok(fuente.trim().length > 0, `la fuente del paso ${paso.id} no está vacía`);
      assert.equal(/spec/i.test(fuente), false, `la fuente «${fuente}» no puede ser la especificación`);
      assert.equal(/fase2|spec_fase/i.test(fuente), false, `la fuente «${fuente}» no puede ser la especificación`);
    }
  }
});

test('Las fuentes apuntan a archivos que existen en el repo', () => {
  for (const paso of PASOS_GUIA) {
    for (const fuente of paso.fuente) {
      const archivo = fuente.split(':')[0];
      assert.equal(existsSync(resolve(RAIZ, archivo)), true, `la fuente «${fuente}» del paso ${paso.id} existe en el repo`);
    }
  }
});

// ── Los controles (la puerta de cobertura, M2) ────────────────────────────

test('Ningún par (atributo, valor) está repetido entre pasos', () => {
  const vistos = new Map();
  for (const paso of PASOS_GUIA) {
    for (const control of paso.controles) {
      const clave = `${control.atributo}|${control.valor ?? ''}`;
      assert.equal(vistos.has(clave), false, `«${clave}» está repetido (en ${vistos.get(clave)} y en ${paso.id})`);
      vistos.set(clave, paso.id);
    }
  }
});

test('Cada control tiene su texto (M2: texto no vacío)', () => {
  for (const control of controlesDeGuia()) {
    assert.equal(typeof control.atributo, 'string');
    assert.ok(control.atributo.startsWith('data-'), `«${control.atributo}» es un atributo de control`);
    assert.equal(typeof control.valor, 'string', `«${control.atributo}» tiene valor (aunque sea vacío)`);
    assert.equal(typeof control.texto, 'string');
    assert.ok(control.texto.trim().length > 15, `«${control.atributo}=${control.valor}» tiene su explicación`);
    assert.ok(control.paso, 'cada control sabe a qué paso pertenece');
  }
});

test('Todo control de index.html tiene su entrada en la guía', () => {
  // Los pares (atributo, valor) de los controles del HTML: un elemento con
  // un `data-*` **con valor** que sea un control, más los `data-*` sin
  // valor que controlan una acción (la lista de la puerta, ítem 79).
  const booleanos = ['data-pref', 'data-confirmar-cancelar', 'data-confirmar-aceptar', 'data-ajustes-', 'data-bpmn-menu-mas', 'data-bpmn-back', 'data-datos-back', 'data-search-input', 'data-bpmn-search'];
  // El único que se excluye es `data-bpmn-pane`: son los `<section>` del
  // panel dividido (**contenedores**, no botones), como dice la puerta M2
  // (ítem 79). Los `data-bpmn-campo` y los `data-bpmn-panel` **no** se
  // excluyen: son controles de verdad y tienen su texto en el paso 4.
  const excluidos = ['data-bpmn-pane'];
  const pares = new Set();
  for (const elemento of HTML.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*?)>/g)) {
    const tag = elemento[1].toLowerCase();
    const attrs = elemento[2];
    const esControl = ['button', 'input', 'select', 'textarea'].includes(tag)
      || (tag === 'a' && /\shref=/.test(attrs))
      || (tag === 'summary');
    for (const atributo of attrs.matchAll(/(data-[a-z0-9-]+)(?:="([^"]*)")?/g)) {
      const nombre = atributo[1];
      if (excluidos.some((excluido) => nombre.startsWith(excluido))) continue;
      const valor = atributo[2] === undefined ? '' : atributo[2];
      if (valor !== '' && esControl) pares.add(`${nombre}|${valor}`);
      else if (valor === '' && booleanos.some((b) => nombre === b || nombre.startsWith(b))) pares.add(`${nombre}|`);
    }
  }
  const guia = new Set(controlesDeGuia().map((control) => `${control.atributo}|${control.valor}`));
  const faltan = [...pares].filter((par) => !guia.has(par));
  assert.deepEqual(faltan, [], 'todo control del HTML tiene su texto en la guía');
});

test('La guía no inventa controles que no existen: los tres de la fase están escritos', () => {
  const pares = new Set(controlesDeGuia().map((control) => `${control.atributo}|${control.valor}`));
  // Los que esta fase añade (ítem 70): el botón «Novedades», las dos
  // pestañas de la guía, sus dos botones de navegación, el panel «Todo lo
  // que hay» y el «Reintentar» de la caja de resultados.
  assert.ok(pares.has('data-action|avisos'), 'el botón «Novedades» está cubierto');
  assert.ok(pares.has('data-guia-pestana|que-es-esto'), 'la pestaña «Qué es esto» está cubierta');
  assert.ok(pares.has('data-guia-pestana|como-se-usa'), 'la pestaña «Cómo se usa» está cubierta');
  assert.ok(pares.has('data-guia-nav|anterior'), 'el botón «Anterior» está cubierto');
  assert.ok(pares.has('data-guia-nav|siguiente'), 'el botón «Siguiente paso» está cubierto');
  assert.ok(pares.has('data-indice-panel|todo-lo-que-hay'), 'el panel «Todo lo que hay» está cubierto');
  assert.ok(pares.has('data-buscar-reintentar|'), 'el botón «Reintentar» está cubierto');
});

// ── El texto de RR (copia literal, ítem 66) ───────────────────────────────

test('Los 16 campos de empresa.json coinciden con los del paso 1', () => {
  const campos = Object.keys(EMPRESA.empresa);
  assert.equal(campos.length, 16, 'empresa.json tiene 16 campos');
  assert.deepEqual(Object.keys(EMPRESA_GUIA).sort(), [...campos].sort(), 'la copia tiene los mismos campos');
  for (const campo of campos) {
    assert.deepEqual(EMPRESA_GUIA[campo], EMPRESA.empresa[campo], `el campo «${campo}» coincide`);
  }
  assert.equal(PASOS_GUIA[0].empresa, EMPRESA_GUIA, 'el paso 1 lleva la copia');
});

test('El paso 1 empieza por «RR Aliados es una empresa…» y dice el lema', () => {
  const paso1 = PASOS_GUIA[0];
  assert.ok(paso1.queEs.startsWith('RR Aliados es una empresa'), 'el paso 1 empieza por «RR Aliados es una empresa»');
  assert.ok(textoDe(paso1).includes('Con las manos en el fuego'), 'el paso 1 dice el lema');
  assert.ok(textoDe(paso1).includes(EMPRESA.empresa.razonSocial.split(' ')[0]), 'el paso 1 nombra a RR Aliados');
});

test('El paso 2 dice qué es el Atlas y para qué lo usan las cuatro áreas', () => {
  const paso2 = PASOS_GUIA[1];
  assert.ok(paso2.queEs.startsWith('El Atlas es el mapa de los procesos de RR'), 'el paso 2 dice qué es el Atlas');
  assert.ok(paso2.queEs.includes('No es el sistema donde RR cobra ni agenda'), 'el paso 2 dice lo que NO es');
  for (const area of ['Dirección', 'Comercial', 'Operaciones', 'Talento']) {
    assert.ok(textoDe(paso2).includes(area), `el paso 2 nombra a ${area}`);
  }
});

test('El paso 2 tiene el bloque «por dónde empezar» con sus tres puertas', () => {
  const bloque = PASOS_GUIA[1].porDondeEmpezar;
  assert.ok(Array.isArray(bloque) && bloque.length === 3, 'son tres puertas');
  const titulos = bloque.map((item) => item.titulo);
  assert.ok(titulos.some((titulo) => titulo.includes('buscador')), 'está el buscador');
  assert.ok(titulos.some((titulo) => titulo.includes('catálogo')), 'está el catálogo de diagramas');
  assert.ok(titulos.some((titulo) => titulo.includes('mapa')), 'está el mapa');
  for (const item of bloque) {
    assert.ok(Number.isInteger(item.paso) && item.paso >= 1 && item.paso <= 10, 'cada puerta apunta a un paso real');
    assert.ok(item.texto.trim().length > 10, 'cada puerta explica para qué sirve');
  }
});

// ── Los helpers ───────────────────────────────────────────────────────────

test('Los helpers de la guía no inventan pasos', () => {
  assert.equal(pasoPorId('que-es-rr').titulo, 'Qué es RR');
  assert.equal(pasoPorId('no-existe'), null);
  assert.equal(indiceDePaso('que-es-rr'), 1);
  assert.equal(indiceDePaso('ajustes-y-novedades'), 10);
  assert.equal(indiceDePaso('no-existe'), 0);
  assert.equal(pasoEstaListo(null), false);
  assert.equal(textoDeFuentes({ fuente: ['a', 'b'] }), 'a · b');
  assert.equal(textoDeFuentes({}), '');
});

// ── El diálogo (el markup es un contrato escrito) ────────────────────────

test('El diálogo de la guía tiene las dos pestañas y el navegador de pasos', () => {
  assert.match(HTML, /<dialog class="help-dialog" data-help-dialog/, 'el diálogo de la guía sigue siendo un <dialog>');
  assert.match(HTML, /data-guia-pestana="que-es-esto"/, 'la pestaña «Qué es esto»');
  assert.match(HTML, /data-guia-pestana="como-se-usa"/, 'la pestaña «Cómo se usa»');
  assert.match(HTML, /data-guia-nav="anterior"/, 'el botón «Anterior»');
  assert.match(HTML, /data-guia-nav="siguiente"/, 'el botón «Siguiente paso»');
  assert.match(HTML, /role="tablist"/, 'las pestañas son un tablist');
  assert.match(HTML, /role="tabpanel"/, 'los paneles son tabpanels');
  assert.match(HTML, /aria-live="polite"/, 'el cambio de paso se anuncia');
});

test('La pestaña «Qué es esto» es la que abre por defecto', () => {
  const pestana = HTML.match(/<button[^>]*data-guia-pestana="que-es-esto"[^>]*>/);
  assert.ok(pestana, 'la pestaña «Qué es esto» existe');
  assert.match(pestana[0], /aria-selected="true"/, '«Qué es esto» es la pestaña activa');
  const otra = HTML.match(/<button[^>]*data-guia-pestana="como-se-usa"[^>]*>/);
  assert.match(otra[0], /aria-selected="false"/, '«Cómo se usa» no es la activa');
});

test('El texto de los pasos no vive en el HTML (vive en el módulo)', () => {
  // Si el texto de RR estuviera en el HTML, la puerta no podría comprobar
  // que la copia es la buena: habría dos sitios que decir lo mismo.
  const dialogo = HTML.slice(HTML.indexOf('<dialog class="help-dialog"'), HTML.indexOf('</dialog>', HTML.indexOf('<dialog class="help-dialog"')));
  assert.equal(dialogo.includes('Con las manos en el fuego'), false, 'el lema de RR no está en el HTML');
  assert.equal(dialogo.includes('El Atlas es el mapa de los procesos'), false, 'la definición del Atlas no está en el HTML');
  assert.equal(/Arrastra un nodo/.test(dialogo), false, 'el resumen antiguo no está en el HTML');
});

test('No hay ninguna ruta «#/inicio» (la puerta «entrada-mapa» lo prohíbe)', () => {
  assert.equal(/#\/inicio/.test(HTML), false, 'ningún enlace apunta a #/inicio');
  // El enrutador vive en `src/app/rr-tree.mjs` (`applyHashRoute()`) y sus
  // patrones en `src/core/rr-tree.mjs` (`RUTAS_SOPORTADAS`).
  assert.equal(/#\/inicio/.test(readFileSync(resolve(RAIZ, 'src', 'app', 'rr-tree.mjs'), 'utf8')), false, 'ninguna ruta se llama «inicio»');
  assert.equal(/#\/inicio/.test(readFileSync(resolve(RAIZ, 'src', 'core', 'rr-tree.mjs'), 'utf8')), false, 'ningún patrón de ruta se llama «inicio»');
});
