import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { readFile, mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRRGraph } from '../data/rr-tree.mjs';
import { layoutRRGraph } from '../core/rr-tree.mjs';
import { pisoLecturaMapaVigente } from '../core/zoom.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const baseline = process.env.ATLAS_VIEW_BASE;
const evidence = process.env.ATLAS_VIEW_EVIDENCE;
const metrics = [];
let server, chrome, profile, origin;
let sequence = 0;
const pending = new Map();
const errors = new Map();
const frames = 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))';
const binary = [process.env.CHROME_BIN, 'google-chrome', 'chromium', 'chromium-browser']
  .filter(Boolean).find((name) => spawnSync(name, ['--version']).status === 0);

function send(method, params = {}, sessionId) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP: ${method} agotó el tiempo`)); }, 15_000);
    pending.set(id, { resolve, reject, timer });
    chrome.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
  });
}

before(async () => {
  assert.ok(binary, 'Las pruebas de vista requieren Chrome local (o CHROME_BIN), sin instalar dependencias');
  server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://local').pathname;
      const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1);
      const path = resolve(root, relative);
      if (!path.startsWith(`${resolve(root)}${sep}`) || !/^(index\.html|src\/.*\.(mjs|json|css|woff2|woff|png)|rr-logo-mark\.png)$/.test(relative)) {
        response.writeHead(404).end(); return;
      }
      const body = baseline && relative !== 'rr-logo-mark.png'
        ? execFileSync('git', ['show', `${baseline}:${relative}`], { cwd: root })
        : await readFile(path);
      const type = relative.endsWith('.mjs') ? 'text/javascript' : relative.endsWith('.json') ? 'application/json' : relative.endsWith('.css') ? 'text/css' : relative.endsWith('.png') ? 'image/png' : relative.endsWith('.woff2') ? 'font/woff2' : relative.endsWith('.woff') ? 'font/woff' : 'text/html';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  profile = await mkdtemp(join(process.env.TMPDIR || tmpdir(), 'atlas-view-'));
  chrome = spawn(binary, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-pipe'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let buffer = '';
  chrome.stdio[4].on('data', (chunk) => {
    buffer += chunk.toString();
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const waiting = pending.get(message.id);
      if (waiting) {
        clearTimeout(waiting.timer); pending.delete(message.id);
        if (message.error) waiting.reject(new Error(message.error.message)); else waiting.resolve(message.result);
      }
      if (message.method === 'Runtime.exceptionThrown') {
        const list = errors.get(message.sessionId) ?? [];
        list.push(message.params.exceptionDetails.text); errors.set(message.sessionId, list);
      }
    }
  });
  await send('Browser.getVersion');
  if (evidence) await mkdir(evidence, { recursive: true });
});

after(async () => {
  if (evidence) await writeFile(join(evidence, 'browser-metrics.json'), JSON.stringify(metrics, null, 2));
  if (chrome) {
    const closed = new Promise((resolve) => chrome.once('exit', resolve));
    await send('Browser.close').catch(() => {});
    chrome.kill(); await closed;
  }
  server?.closeAllConnections();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function openPage(width, seed = null, query = '', { guiaVista = true } = {}) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Runtime.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  await send('Network.enable', {}, sessionId);
  await send('Network.setBlockedURLs', { urls: ['*://fonts.googleapis.com/*', '*://fonts.gstatic.com/*'] }, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width, height: width < 761 ? 844 : 1000, deviceScaleFactor: 1, mobile: width < 761 }, sessionId);
  await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' }, sessionId);
  if (seed) await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('rr-atlas-arbol-v2', ${JSON.stringify(seed)})` }, sessionId);
  // La guía se abre **sola** la primera vez en móvil (fase 2 · ítem 72) y es
  // modal: con el diálogo abierto el resto de la app no se toca. Las
  // pruebas del mapa arrancan con «ya vi la guía» puesto, para poder medir
  // el lienzo. La guía tiene sus propias pruebas (abajo).
  if (guiaVista && width < 761) {
    // El JSON va **como texto**: `JSON.stringify` de un texto es el texto
    // entre comillas (si no, el script de la página guardaría un objeto).
    const preferencias = JSON.stringify({
      modoPaso: true, legibilidad: true, copiador: true, guiaVista: true, guiaPaso: 0, avisosVistos: [], version: 1,
    });
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('rr-atlas:prefs:v1', ${JSON.stringify(preferencias)})`,
    }, sessionId);
  }
  await send('Page.navigate', { url: `${origin}${query}` }, sessionId);
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate(`!!document.querySelector('.node-card')`)) break;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  await evaluate(frames);
  return {
    evaluate,
    click: async (selector) => { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); await evaluate(frames); },
    resize: async (width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 761 }, sessionId); await evaluate(frames); },
    key: async (key) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key }, sessionId); await evaluate(frames); },
    drag: async (x, startY, endY) => {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x, y: startY }, sessionId);
      for (let step = 1; step <= 5; step++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x, y: startY + (endY-startY)*step/5 }, sessionId);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x, y: endY }, sessionId);
      await evaluate(frames);
    },
    close: async () => { assert.deepEqual(errors.get(sessionId) ?? [], [], 'Sin excepciones de JavaScript'); await send('Target.closeTarget', { targetId }); },
    screenshot: async (name) => {
      if (!evidence || baseline) return;
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
      await writeFile(join(evidence, name), Buffer.from(data, 'base64'));
    },
  };
}

async function bounds(page) {
  return page.evaluate(`(() => {
    const wrap = document.querySelector('[data-canvas-wrap]').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.node-card')].map(node => node.getBoundingClientRect());
    const left = Math.min(...cards.map(r => r.left)), right = Math.max(...cards.map(r => r.right));
    const top = Math.min(...cards.map(r => r.top)), bottom = Math.max(...cards.map(r => r.bottom));
    return { count: cards.length, left: left-wrap.left, right: wrap.right-right, top: top-wrap.top, bottom: wrap.bottom-bottom,
      centerX: (left+right-wrap.left-wrap.right)/2, centerY: (top+bottom-wrap.top-wrap.bottom)/2,
      width: wrap.width, height: wrap.height, zoom: document.querySelector('[data-zoom]').textContent };
  })()`);
}

function assertFit(result) {
  assert.ok(result.count > 0);
  for (const edge of ['left', 'right', 'top', 'bottom']) assert.ok(result[edge] >= 23, `Todos los nodos dentro, margen ${edge}: ${JSON.stringify(result)}`);
  assert.ok(Math.abs(result.centerX) <= 1.5 && Math.abs(result.centerY) <= 1.5, `Grafo centrado: ${JSON.stringify(result)}`);
}

// Item 7 · en tablet y celular el mapa no se encoge hasta volverse ilegible:
// el zoom se queda en el piso de lectura que declara `src/core/zoom.mjs` y la
// raíz del Atlas queda a la vista para poder tocarla (antes el grafo completo
// quedaba en 9 % y los nodos medían 23×12 px: era imposible hacer clic).
// El piso **vigente** es el que el mapa vivo garantiza hoy: el piso móvil
// nuevo (0,70) lo adopta `src/app/rr-tree.mjs` en el bloque 1C (ítem 6 del
// diseño), así que aquí no se sube el listón por encima de lo que la app
// todavía garantiza, pero tampoco se baja.
function assertMovilUsable(result, raiz, width = 390) {
  const piso = pisoLecturaMapaVigente(width);
  assert.ok(parseInt(result.zoom, 10) / 100 >= piso, `Zoom móvil >= ${piso}: ${result.zoom}`);
  assert.ok(raiz && raiz.visible, `La raíz del Atlas queda a la vista: ${JSON.stringify(raiz)}`);
  assert.ok(raiz.ancho >= 90 && raiz.alto >= 44, `La raíz se puede tocar: ${JSON.stringify(raiz)}`);
}

async function raizVisible(page) {
  return page.evaluate(`(() => {
    const wrap = document.querySelector('[data-canvas-wrap]').getBoundingClientRect();
    const card = document.querySelector('[data-id="rr-labs"]');
    if (!card) return null;
    const r = card.getBoundingClientRect();
    return { visible: r.left >= wrap.left - 1 && r.right <= wrap.right + 1 && r.top >= wrap.top - 1 && r.bottom <= wrap.bottom + 1,
      ancho: Math.round(r.width), alto: Math.round(r.height) };
  })()`);
}

for (const width of [390, 1440]) {
  test(`P1 ${width}: carga sin selección ni editor, cierre persistente y Escape`, async () => {
    const page = await openPage(width);
    try {
      const initial = await page.evaluate(`({ selected: document.querySelectorAll('.node-card.is-selected').length, hidden: document.querySelector('[data-inspector]').hidden, display: getComputedStyle(document.querySelector('[data-inspector]')).display, rail: document.querySelector('[data-rail-panel]').open })`);
      metrics.push({ test: 'P1', width, initial });
      assert.equal(initial.selected, 0); assert.equal(initial.hidden, true); assert.equal(initial.display, 'none');
      assert.equal(initial.rail, width > 760);
      await page.screenshot(`${width}px-arbol-general.png`);
      await page.click('[data-id="rr-labs"]');
      assert.equal(await page.evaluate(`document.querySelector('[data-inspector]').hidden`), false);
      await page.key('Escape');
      assert.equal(await page.evaluate(`document.querySelector('[data-inspector]').hidden`), true, 'Escape cierra el editor');
      await page.click('[data-action="add-node"]');
      assert.equal(await page.evaluate(`document.querySelector('[data-inspector]').hidden`), false, 'Añadir abre su editor');
      await page.click('[data-action="close-inspector"]');
      await page.click('[data-action="undo"]'); await page.click('[data-action="redo"]');
      assert.equal(await page.evaluate(`document.querySelector('[data-inspector]').hidden`), true, 'Undo/redo no reabren el editor');
    } finally { await page.close(); }
  });

  test(`P1/P3 ${width}: recarga guardada sin selección, copia interna sin reescribir datos`, async () => {
    const graph = layoutRRGraph(createRRGraph());
    graph.nodes.find(node => node.id === 'rr-labs').desc = 'Mapa público de líneas, etapas, procesos, proyectos y bots responsables.';
    const seed = JSON.stringify({ schemaVersion: 1, ...graph });
    const page = await openPage(width, seed);
    try {
      assert.equal(await page.evaluate(`document.querySelectorAll('.node-card.is-selected').length`), 0);
      assert.equal(await page.evaluate(`document.querySelector('[data-inspector]').hidden`), true);
      await page.click('[data-id="rr-labs"]');
      assert.equal(await page.evaluate(`document.querySelector('.inspector-detail').textContent`), 'Mapa interno de líneas, etapas, procesos, proyectos y bots responsables.');
      assert.equal(await page.evaluate(`localStorage.getItem('rr-atlas-arbol-v2')`), seed);
    } finally { await page.close(); }
  });

  test(`P2 ${width}: fit inicial, resize, rail y grafo ancho con margen sin guardar geometría`, async () => {
    const page = await openPage(width);
    try {
      const initial = await bounds(page); metrics.push({ test: 'P2', width, initial });
      const piso = pisoLecturaMapaVigente(width);
      if (width < 761) {
        assert.ok(parseInt(initial.zoom, 10) / 100 >= piso, `Zoom inicial móvil >= ${piso}: ${initial.zoom}`);
        assertMovilUsable(initial, await raizVisible(page), width);
      } else {
        assertFit(initial);
      }
      await page.resize(width === 390 ? 430 : 1000, 900);
      const resized = await bounds(page);
      if (width < 761) { assert.ok(parseInt(resized.zoom, 10) / 100 >= piso, `Zoom resize móvil >= ${piso}: ${resized.zoom}`); assertMovilUsable(resized, await raizVisible(page), width); }
      else assertFit(resized);
      await page.click('[data-rail-panel] > summary');
      const toggled = await bounds(page);
      if (width < 761) { assert.ok(parseInt(toggled.zoom, 10) / 100 >= piso, `Zoom rail móvil >= ${piso}: ${toggled.zoom}`); assertMovilUsable(toggled, await raizVisible(page), width); }
      else assertFit(toggled);
      await page.evaluate(`(() => { const select=document.querySelector('[data-filter="type"]'); select.value='process'; select.dispatchEvent(new Event('change')); })()`);
      await page.click('[data-action="fit"]');
      const wide = await bounds(page); metrics.push({ test: 'P2-amplio', width, wide });
      if (width < 761) { assert.ok(parseInt(wide.zoom, 10) / 100 >= piso, `Zoom fit filtro móvil >= ${piso}: ${wide.zoom}`); assertMovilUsable(wide, await raizVisible(page), width); }
      else assertFit(wide);
      assert.equal(await page.evaluate(`localStorage.getItem('rr-atlas-arbol-v2')`), null, 'Encuadrar y filtrar no guardan geometría');
    } finally { await page.close(); }
  });

  test(`P3 ${width}: raíz exacta y todo el texto de la vista es interno`, async () => {
    const page = await openPage(width);
    try {
      await page.click('[data-id="rr-labs"]');
      assert.equal(await page.evaluate(`document.querySelector('.inspector-detail').textContent`), 'Mapa interno de líneas, etapas, procesos, proyectos y bots responsables.');
      assert.doesNotMatch(await page.evaluate(`document.body.textContent`), /\bp[uú]blic[oa]s?\b/i);
      await page.click('[data-action="add-node"]');
      assert.doesNotMatch(await page.evaluate(`document.querySelector('.inspector-detail').textContent`), /\bp[uú]blic[oa]s?\b/i);
    } finally { await page.close(); }
  });

  test(`P4 ${width}: minimapa cerrado, <=160 px, esquina interior y nunca visible en móvil`, async () => {
    const page = await openPage(width);
    try {
      assert.equal(await page.evaluate(`document.querySelector('[data-minimap]').hidden`), true);
      await page.click('.toolbar [data-action="toggle-minimap"]');
      const result = await page.evaluate(`(() => {
        const map=document.querySelector('[data-minimap]'), rect=map.getBoundingClientRect(), wrap=document.querySelector('[data-canvas-wrap]').getBoundingClientRect();
        return { display: getComputedStyle(map).display, width:rect.width, height:rect.height, right:wrap.right-rect.right, bottom:wrap.bottom-rect.bottom, pressed:document.querySelector('.toolbar [data-action="toggle-minimap"]').getAttribute('aria-pressed') };
      })()`);
      metrics.push({ test: 'P4', width, result });
      if (width < 761) assert.equal(result.display, 'none');
      else {
        assert.ok(result.width <= 160 && result.height <= 160);
        assert.ok(result.right >= 8 && result.right <= 20 && result.bottom >= 8 && result.bottom <= 20, JSON.stringify(result));
        assert.equal(result.pressed, 'true');
        await page.click('.minimap [data-action="toggle-minimap"]');
        assert.equal(await page.evaluate(`document.querySelector('[data-minimap]').hidden`), true);
      }
    } finally { await page.close(); }
  });

  test(`J1-J4 ${width}: barra, LOD dinámico, enlaces incidentes y panel de proceso visible`, async () => {
    const page = await openPage(width);
    try {
      assert.equal(await page.evaluate(`document.querySelectorAll('.node-line').length`), 7);
      assert.equal(await page.evaluate(`document.querySelectorAll('.node-stage').length`), 35);
      assert.equal(await page.evaluate(`document.querySelectorAll('.node-process').length`), 0);
      assert.equal(await page.evaluate(`document.querySelectorAll('.edge:not(.edge-hierarchy)').length`), 0);
      assert.equal(await page.evaluate(`!!document.querySelector('.canvas-hint')`), false);
      const toolbar = await page.evaluate(`(() => { const row=document.querySelector('.toolbar-actions').getBoundingClientRect(); return [...document.querySelectorAll('.toolbar-actions button')].filter(e=>e.getBoundingClientRect().width).map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,top:e.getBoundingClientRect().top,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,rowRight:row.right})); })()`);
      assert.ok(toolbar.every(r => r.width >= 44 && r.height >= 44 && Math.abs(r.top-toolbar[0].top)<1 && r.left>=0 && r.right<=width), JSON.stringify(toolbar));
      await page.evaluate(`(() => { for(let i=0;i<30;i++) document.querySelector('[data-action="zoom-out"]').click(); for(let i=0;i<7;i++) document.querySelector('[data-action="zoom-in"]').click(); })()`);
      const low = await page.evaluate(`(() => { const card=document.querySelector('.node-line'); return {title:parseFloat(getComputedStyle(card.querySelector('.node-title')).fontSize),status:getComputedStyle(card.querySelector('.node-status')).display}; })()`);
      assert.ok(low.title >= 26); assert.equal(low.status, 'none');
      for (let i=0; i<5; i++) await page.click('[data-action="zoom-in"]');
      assert.equal(await page.evaluate(`document.querySelector('.node-line').classList.contains('lod-high')`), true, 'LOD cambia al hacer zoom sin reconstruir');
      await page.evaluate(`(() => {const input=document.querySelector('[data-search-input]'); input.value='RO-1'; input.dispatchEvent(new Event('input'));})()`);
      await page.click('[data-action="search"]');
      assert.equal(await page.evaluate(`document.querySelector('.inspector-badge').textContent`), 'process');
      assert.equal(await page.evaluate(`document.querySelectorAll('.process-meta dt').length`), 3);
      const selected = await page.evaluate(`(() => {const node=document.querySelector('.node-card.is-selected').getBoundingClientRect(), wrap=document.querySelector('[data-canvas-wrap]').getBoundingClientRect(), editor=document.querySelector('[data-inspector]').getBoundingClientRect(); return {left:node.left-wrap.left,right:wrap.right-node.right,top:node.top-wrap.top,bottom:Math.min(wrap.bottom,innerWidth<=760?editor.top:wrap.bottom)-node.bottom,editorHeight:editor.height};})()`);
      metrics.push({ test: 'panel-proceso', width, selected });
      assert.ok(['left','right','top','bottom'].every(edge => selected[edge] >= 0), JSON.stringify(selected));
      if (width < 761) assert.ok(selected.editorHeight >= 410 && selected.editorHeight <= 430, 'Hoja inicial a 50dvh');
      await page.screenshot(`${width}px-panel-proceso.png`);
      if (width < 761) {
        await page.drag(180, 436, 100);
        const maximum = await page.evaluate(`document.querySelector('[data-inspector]').getBoundingClientRect().height`);
        assert.ok(Math.abs(maximum-844*.85)<1, `Arrastre hasta 85dvh: ${maximum}`);
        await page.drag(180, 140, 800);
        const minimum = await page.evaluate(`document.querySelector('[data-inspector]').getBoundingClientRect().height`);
        assert.ok(Math.abs(minimum-844*.35)<1, `Arrastre hasta 35dvh: ${minimum}`);
      }
      await page.evaluate(`(() => { const input=document.querySelector('[data-search-input]'); input.value=''; input.dispatchEvent(new Event('input')); })()`);
      await page.click('[data-id="line-ropa"] .node-collapse');
      await page.click('[data-id="line-ropa"] .node-collapse');
      await page.click('[data-id="stage-ropa-captacion"] .node-collapse');
      await page.click('[data-id="process-ro-1"]');
      assert.ok(await page.evaluate(`document.querySelectorAll('.edge-cross').length > 0`));
      assert.equal(await page.evaluate(`[...document.querySelectorAll('.edge-cross')].every(e => /Prospección/.test(e.getAttribute('aria-label')) && parseFloat(getComputedStyle(e).strokeWidth)<=1.2 && getComputedStyle(e).stroke==='rgb(151, 61, 143)')`), true);
    } finally { await page.close(); }
  });
}

test('J8: zoom inicial a 390 px no baja del piso de lectura y la raíz queda a la vista', async () => {
  const page = await openPage(390);
  try {
    const piso = pisoLecturaMapaVigente(390);
    const zoomText = await page.evaluate(`document.querySelector('[data-zoom]').textContent`);
    const zoom = parseInt(zoomText, 10) / 100;
    metrics.push({ test: 'J8-zoom-inicial-movil', width: 390, zoomText, zoom });
    assert.ok(zoom >= piso, `Zoom inicial a 390 px debe ser >= ${piso}, fue ${zoomText}`);
    assertMovilUsable(await bounds(page), await raizVisible(page), 390);
    await page.click('[data-action="fit"]');
    const fitZoomText = await page.evaluate(`document.querySelector('[data-zoom]').textContent`);
    const fitZoom = parseInt(fitZoomText, 10) / 100;
    metrics.push({ test: 'J8-zoom-fit-movil', width: 390, fitZoomText, fitZoom });
    assert.ok(fitZoom >= piso, `Zoom tras encuadrar a 390 px debe ser >= ${piso}, fue ${fitZoomText}`);
    assertMovilUsable(await bounds(page), await raizVisible(page), 390);
  } finally { await page.close(); }
});

// Bloque 3 · el interruptor visible y el apagado de emergencia (P1.11 ·
// ítems 67 y 68). Lo que se comprueba aquí es **de interfaz**: el diálogo
// «Ajustes» abre, sus cuatro interruptores son alcanzables (44 px) y se
// guardan; y el modo seguro por URL avisa, no escribe nada y deja el modo
// paso y el copiador apagados **sin tocar la legibilidad**.
test('Ajustes: el diálogo abre, los cuatro interruptores se tocan y se guardan', async () => {
  const page = await openPage(1280);
  try {
    assert.equal(await page.evaluate(`!!document.querySelector('[data-action="ajustes"]')`), true, 'El botón «Ajustes» está en la barra superior');
    await page.click('[data-action="ajustes"]');
    assert.equal(await page.evaluate(`document.querySelector('[data-ajustes]').open`), true, 'El diálogo se abre');
    const filas = await page.evaluate(`[...document.querySelectorAll('[data-pref]')].map(nodo => ({ pref: nodo.dataset.pref, rol: nodo.getAttribute('role'), estado: nodo.getAttribute('aria-checked'), alto: Math.round(nodo.getBoundingClientRect().height) }))`);
    assert.deepEqual(filas.map((fila) => fila.pref), ['modoPaso', 'legibilidad', 'copiador', 'guiaVista'], 'Los cuatro interruptores, en orden');
    assert.ok(filas.every((fila) => fila.rol === 'switch'), 'Los cuatro son role="switch"');
    assert.ok(filas.every((fila) => fila.alto >= 44), `Los interruptores miden 44 px: ${JSON.stringify(filas)}`);
    assert.equal(await page.evaluate(`document.querySelector('[data-ajustes-estado]').textContent`), 'Guardado en este navegador', 'El estado de guardado se ve');
    await page.click('[data-pref="modoPaso"]');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="modoPaso"]').getAttribute('aria-checked')`), 'false', 'El interruptor cambia de estado');
    assert.equal(await page.evaluate(`JSON.parse(localStorage.getItem('rr-atlas:prefs:v1')).modoPaso`), false, 'El cambio se guarda en el navegador');
    await page.click('[data-ajustes-listo]');
    assert.equal(await page.evaluate(`document.querySelector('[data-ajustes]').open`), false, '«Listo» cierra el diálogo');
    await page.click('[data-action="ajustes"]');
    await page.click('[data-ajustes-fabrica]');
    const restaurado = await page.evaluate(`localStorage.getItem('rr-atlas:prefs:v1')`);
    assert.ok(restaurado !== null, '«Volver a los valores de fábrica» reescribe la clave');
    assert.equal(JSON.parse(restaurado).modoPaso, true, 'Los interruptores vuelven al valor de fábrica');
    assert.equal(JSON.parse(restaurado).guiaVista, true, 'Restablecer no des-ve la guía (si la borrara, se reabriría sola)');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="modoPaso"]').getAttribute('aria-checked')`), 'true', 'Los interruptores vuelven al valor de fábrica');
  } finally { await page.close(); }
});

// Bloque 2 · la guía «Qué es esto» como manual (fase 2 · ítem 72). La guía
// es **modal** (`<dialog>` + `showModal()`) y se abre **sola** la primera
// vez en móvil; en escritorio **nunca**. Al cerrar, la app recuerda el paso
// (el campo `guiaPaso`) y el botón «Guía» lo dice.
const esperarGuia = async (page, abierto, intentos = 80) => {
  for (let intento = 0; intento < intentos; intento++) {
    const estado = await page.evaluate(`!!document.querySelector('[data-help-dialog]')?.open`);
    if (estado === abierto) return estado;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return page.evaluate(`!!document.querySelector('[data-help-dialog]')?.open`);
};

test('La guía se abre sola la primera vez en móvil y no en escritorio (ítem 72)', async () => {
  const movil = await openPage(390, null, '', { guiaVista: false });
  try {
    assert.equal(await esperarGuia(movil, true), true, 'En móvil la guía se abre sola');
    assert.equal(await movil.evaluate(`document.querySelectorAll('[data-guia-pasos] button').length`), 10, 'La guía tiene los diez pasos');
    assert.equal(await movil.evaluate(`document.querySelector('[data-guia-paso] .guia__titulo').textContent`), 'Qué es RR', 'Abre en el primer paso');
    assert.equal(await movil.evaluate(`document.querySelector('[data-guia-pestana="que-es-esto"]').getAttribute('aria-selected')`), 'true', 'Abre en la pestaña «Qué es esto»');
    // En 390 px los botones de la guía miden 44 px o más (ítem 72).
    const botones = await movil.evaluate(`[...document.querySelectorAll('[data-help-dialog] button')].filter(b => b.getBoundingClientRect().width > 0).map(b => ({ texto: (b.textContent || '').trim().slice(0, 16), ancho: Math.round(b.getBoundingClientRect().width), alto: Math.round(b.getBoundingClientRect().height) }))`);
    assert.ok(botones.length >= 13, `La guía tiene sus botones: ${JSON.stringify(botones)}`);
    assert.ok(botones.every((boton) => boton.alto >= 44), `Los botones miden 44 px o más: ${JSON.stringify(botones)}`);
    const caja = await movil.evaluate(`(() => { const r = document.querySelector('[data-help-dialog]').getBoundingClientRect(); return { w: Math.round(r.width), top: Math.round(r.top), left: Math.round(r.left) }; })()`);
    assert.ok(caja.w <= 390 - 20, `El diálogo cabe en 390 px: ${JSON.stringify(caja)}`);
    assert.ok(caja.left >= 0, 'El diálogo no se sale por la izquierda');
    // Avanza dos pasos y ciérrala: la app recuerda por dónde ibas.
    await movil.click('[data-guia-nav="siguiente"]');
    await movil.click('[data-guia-nav="siguiente"]');
    await movil.evaluate(`document.querySelector('[data-help-dialog]').close()`);
    assert.equal(await movil.evaluate(`document.querySelector('[data-action="help"]').textContent`), 'Continuar (paso 3 de 10)', 'El botón dice «Continuar (paso N de M)»');
    assert.equal(await movil.evaluate(`JSON.parse(localStorage.getItem('rr-atlas:prefs:v1')).guiaPaso`), 3, 'El paso se recuerda al cerrar');
    // Se vuelve a la guía: abre en el paso en el que se quedó.
    await movil.click('[data-action="help"]');
    assert.equal(await esperarGuia(movil, true), true, 'La guía se abre otra vez');
    assert.equal(await movil.evaluate(`document.querySelector('[data-guia-paso] .guia__titulo').textContent`), 'El mapa de la empresa: qué hace cada botón', 'La guía vuelve al paso en el que se quedó');
    // Al terminar los diez pasos no queda nada que continuar: el botón
    // vuelve a decir «Guía» y la guía se abre desde el principio.
    await movil.evaluate(`document.querySelectorAll('[data-guia-pasos] button')[9].click()`);
    await movil.evaluate(`document.querySelector('[data-help-dialog]').close()`);
    assert.equal(await movil.evaluate(`document.querySelector('[data-action="help"]').textContent`), 'Guía', 'Al terminar, el botón vuelve a decir «Guía»');
    await movil.click('[data-action="help"]');
    assert.equal(await esperarGuia(movil, true), true, 'La guía se abre otra vez');
    assert.equal(await movil.evaluate(`document.querySelector('[data-guia-paso] .guia__titulo').textContent`), 'Qué es RR', 'Al terminar, la guía se abre desde el principio');
  } finally { await movil.close(); }

  const escritorio = await openPage(1280, null, '', { guiaVista: false });
  try {
    assert.equal(await esperarGuia(escritorio, false), false, 'En escritorio la guía no se abre sola');
  } finally { await escritorio.close(); }
});

test('Modo seguro en móvil: la guía no se abre sola y no escribe nada (5B)', async () => {
  const movil = await openPage(390, null, '?atlas=seguro', { guiaVista: false });
  try {
    assert.equal(await esperarGuia(movil, false), false, 'En modo seguro la guía no se abre sola (ni en móvil)');
    assert.equal(await movil.evaluate(`localStorage.getItem('rr-atlas:prefs:v1')`), null, 'El modo seguro no escribe nada en el navegador');
    // Si la persona la abre a mano y la cierra, tampoco se escribe nada.
    await movil.click('[data-action="help"]');
    assert.equal(await esperarGuia(movil, true), true, 'La guía se puede abrir a mano');
    await movil.evaluate(`document.querySelector('[data-help-dialog]').close()`);
    assert.equal(await movil.evaluate(`localStorage.getItem('rr-atlas:prefs:v1')`), null, 'Abrir y cerrar la guía en modo seguro no guarda ni el paso ni que ya se vio');
  } finally { await movil.close(); }
});

test('Modo seguro: ?atlas=seguro avisa, no escribe nada y no toca la legibilidad', async () => {
  const page = await openPage(1280, null, '?atlas=seguro');
  try {
    assert.equal(await page.evaluate(`document.querySelector('[data-atlas-seguro]').hidden`), false, 'El aviso de modo seguro se ve');
    assert.match(await page.evaluate(`document.querySelector('[data-atlas-seguro]').textContent`), /Modo seguro/, 'El aviso dice «Modo seguro (solo este enlace)»');
    assert.equal(await page.evaluate(`localStorage.getItem('rr-atlas:prefs:v1')`), null, 'El modo seguro no escribe nada en el navegador');
    assert.equal(await page.evaluate(`document.querySelector('[data-help-dialog]').open`), false, 'La guía no se abre sola');
    await page.click('[data-action="ajustes"]');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="modoPaso"]').getAttribute('aria-checked')`), 'false', 'El modo paso aparece apagado');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="copiador"]').getAttribute('aria-checked')`), 'false', 'El copiador aparece apagado');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="guiaVista"]').getAttribute('aria-checked')`), 'true', 'La guía aparece como vista');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="legibilidad"]').getAttribute('aria-checked')`), 'true', 'La legibilidad no se toca');
    assert.equal(await page.evaluate(`document.querySelector('[data-pref="modoPaso"]').disabled`), true, 'En modo seguro los interruptores quedan bloqueados');
  } finally { await page.close(); }
});
