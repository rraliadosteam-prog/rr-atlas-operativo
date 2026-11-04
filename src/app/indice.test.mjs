// El índice en pantalla: el panel «Todo lo que hay» y la búsqueda global
// (fase 2 · ítem 75).
//
//   node --test src/app/indice.test.mjs
//
// Lo que se comprueba aquí es lo que se puede comprobar sin navegador:
//
// 1. **El markup** (que es un contrato escrito): la caja de resultados con
//    su `role`, su `aria-live` y sus dos grupos; el panel con su cabecera y
//    su lista de grupos. Lo comprueba `index.html`, que es el que la app
//    carga.
// 2. **Los estilos**: los tokens de marca (ningún color literal en el CSS
//    nuevo) y el token del estado «Sin documentar».
// 3. **Los textos**: los mensajes de la caja (cargando, tardando, fallo,
//    sin coincidencias) y el de una fuente que falta, que es una
//    **plantilla**.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  MENSAJES,
  SEGUNDOS_DE_ESPERA,
  mensajeDeFuentes,
  textoDeCorte,
  textoDeEnlace,
  textoDeFuente,
} from './indice.mjs';

const RAIZ = resolve(import.meta.dirname, '..', '..');
const HTML = readFileSync(resolve(RAIZ, 'index.html'), 'utf8');
const CSS_SHELL = readFileSync(resolve(RAIZ, 'src', 'styles', 'rr-tree.css'), 'utf8');
const CSS_DATOS = readFileSync(resolve(RAIZ, 'src', 'styles', 'datos.css'), 'utf8');

// ── El markup de la caja de resultados ───────────────────────────────────

test('la caja de resultados es una region con aria-live y sus dos grupos', () => {
  assert.match(
    HTML,
    /<div class="searchbar__resultados" data-buscar-resultados hidden\s+role="region" aria-live="polite"\s+aria-label="Resultados de la búsqueda en toda la empresa">/,
    'falta el contrato de la caja de resultados',
  );
  assert.match(HTML, /<section class="searchbar__grupo" data-buscar-grupo="mapa">/);
  assert.match(HTML, /<section class="searchbar__grupo" data-buscar-grupo="empresa">/);
  // El grupo del mapa va **primero**: es el instantánea.
  assert.ok(HTML.indexOf('data-buscar-grupo="mapa"') < HTML.indexOf('data-buscar-grupo="empresa"'));
  // Los dos títulos de grupo.
  assert.match(HTML, />En el mapa</);
  assert.match(HTML, />En toda la empresa</);
});

test('la caja de resultados va dentro de .searchbar, después del botón de buscar', () => {
  const barra = HTML.indexOf('<div class="searchbar"');
  const boton = HTML.indexOf('data-action="search"', barra);
  const caja = HTML.indexOf('data-buscar-resultados', barra);
  const fin = HTML.indexOf('</div>', barra);
  assert.ok(barra > -1 && boton > barra && caja > boton && caja < fin, 'la caja no va dentro de la barra');
});

test('el campo de búsqueda dice «Buscar en toda la empresa»', () => {
  assert.match(HTML, /for="node-search">Buscar en toda la empresa</);
  assert.match(HTML, /data-search-input type="search" placeholder="Buscar en toda la empresa"/);
});

test('el panel «Todo lo que hay» tiene su cabecera y su lista de grupos', () => {
  // El marcado es el que escribe la spec: `<section class="indice"
  // data-indice-panel="todo-lo-que-hay" aria-label="Todo lo que hay">`.
  // El par (data-indice-panel, todo-lo-que-hay) es el que la puerta de
  // cobertura (M2) busca en la guía.
  assert.match(HTML, /<section class="indice[^"]*" data-indice-panel="todo-lo-que-hay" aria-label="Todo lo que hay">/);
  assert.match(HTML, /<h2[^>]*>Todo lo que hay<\/h2>/);
  assert.match(HTML, /class="indice__cifra" data-indice-cifra>/);
  assert.match(HTML, /class="indice__nota" data-indice-nota>/);
  assert.match(HTML, /class="indice__grupos" data-indice-grupos>/);
  // Los números los rellena el código: en el HTML no hay ninguno escrito.
  assert.doesNotMatch(HTML, /data-indice-cifra[^>]*>\s*\d+/);
});

// ── Los estilos ──────────────────────────────────────────────────────────

test('el CSS nuevo no tiene colores literales', () => {
  const nuevo = CSS_SHELL.slice(CSS_SHELL.indexOf('.searchbar__resultados'));
  const colores = nuevo.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(colores, [], 'hay colores literales en el CSS de la caja de resultados');
  const panel = CSS_DATOS.slice(CSS_DATOS.indexOf('.indice {'));
  const coloresPanel = panel.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(coloresPanel, [], 'hay colores literales en el CSS del panel');
});

test('el estado sin procedencia tiene su token (el texto lo fija el dueño)', () => {
  assert.match(CSS_DATOS, /--atlas-estado-sin-documentar:/);
  // El texto del estado **no** está petrificado en el CSS.
  assert.doesNotMatch(CSS_DATOS, /content:\s*["'][^"']*Sin documentar/);
  assert.doesNotMatch(CSS_DATOS, /Sin documentar/);
});

test('la caja de resultados y el panel usan las tipografías de marca', () => {
  assert.match(CSS_SHELL, /\.searchbar__grupo-titulo \{[^}]*font-family: var\(--font-display\)/);
  assert.match(CSS_DATOS, /\.indice__entrada-titulo \{[^}]*font-family: var\(--font-titulo\)/);
  assert.match(CSS_DATOS, /\.indice__cifra \{[^}]*font-family: var\(--font-titulo\)/);
});

test('los botones de la caja miden 44 px (se tocan)', () => {
  assert.match(CSS_SHELL, /\.searchbar__titulo \{[^}]*min-height: 44px/);
});

// ── Los textos ───────────────────────────────────────────────────────────

test('los mensajes de la caja son los que dice la especificación', () => {
  assert.equal(MENSAJES.cargando.titulo, 'Buscando en toda la empresa…');
  assert.equal(MENSAJES.cargando.detalle, 'La primera vez tarda un poco. El mapa ya responde.');
  assert.equal(MENSAJES.tardando.titulo, 'Esto está tardando más de lo normal.');
  assert.equal(MENSAJES.tardando.detalle, 'Puedes esperar o volver a intentarlo.');
  assert.equal(MENSAJES.fallo.titulo, 'No se pudo cargar todo lo que hay de RR.');
  assert.equal(MENSAJES.fallo.detalle, 'Sin conexión. Ahora la búsqueda solo mira el mapa.');
  assert.equal(MENSAJES.sinCoincidencias.titulo, 'No hay nada con esa palabra.');
  assert.match(MENSAJES.sinCoincidencias.detalle, /Prueba con el nombre de un proceso, un cliente o un proyecto/);
  // Los 10 s del aviso de «está tardando» son un valor a calibrar.
  assert.equal(SEGUNDOS_DE_ESPERA, 10);
});

test('el mensaje de una fuente que falta es una plantilla', () => {
  const mensaje = mensajeDeFuentes([
    { clave: 'base', nombre: 'la base', estado: 'cargada' },
    { clave: 'catalogo', nombre: 'el catálogo de diagramas', estado: 'fallida' },
  ]);
  assert.equal(mensaje, 'Se cargó 1 de 2 fuentes del índice. Falta el catálogo de diagramas.');
  // Si no falta ninguna, no hay mensaje.
  assert.equal(mensajeDeFuentes([
    { clave: 'base', nombre: 'la base', estado: 'cargada' },
    { clave: 'catalogo', nombre: 'el catálogo de diagramas', estado: 'cargada' },
  ]), '');
});

test('la fuente de una ficha se escribe con su nombre humano', () => {
  assert.equal(
    textoDeFuente({ fuente: '20_Empresa/equipo.md' }),
    'Fuente: el manual de roles de RR',
  );
  // Sin fuente, el rótulo es el del dueño (respuesta 2A · D18).
  assert.equal(textoDeFuente({ fuente: '' }), 'Sin documentar');
});

test('el corte de una ficha se escribe como «Verificado hasta»', () => {
  assert.equal(textoDeCorte({ corte: '2026-09-26' }), 'Verificado hasta: 26/09/2026');
  assert.equal(textoDeCorte({ corte: '' }), 'Verificado hasta: —');
});

test('el enlace de una ficha dice qué se va a ver', () => {
  assert.equal(textoDeEnlace('nodo'), 'Ver el cuadro');
  assert.equal(textoDeEnlace('diagrama'), 'Ver el diagrama');
});
