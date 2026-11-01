import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { flowToBpmnXml } from '../core/process-model.mjs';
import { build } from '../../scripts/build.mjs';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const chromeBinary = [process.env.CHROME_BIN, 'google-chrome', 'chromium', 'chromium-browser']
  .filter(Boolean)
  .find((name) => spawnSync(name, ['--version']).status === 0);

const sampleFlow = {
  id: 'flujo-prueba',
  titulo: 'Flujo & prueba',
  area_nombre: 'Operaciones',
  produce: 'Resultado de prueba',
  lanes: ['Comercial', 'Operación'],
  nodos: [
    { id: 'start', tipo: 'evento_inicio', nombre: 'Entra <lead>', carril: 'Comercial' },
    { id: 'task', tipo: 'tarea', nombre: 'Revisa oportunidad', carril: 'Comercial' },
    { id: 'gateway', tipo: 'compuerta', nombre: '¿Pasa?', carril: 'Operación' },
    { id: 'end', tipo: 'evento_fin', nombre: 'Termina', carril: 'Operación' },
    { id: 'data', tipo: 'dato', nombre: 'Ficha', carril: 'Operación' },
  ],
  conexiones: [
    { a: 'start', b: 'task' },
    { a: 'task', b: 'gateway', etiqueta: 'sí' },
    { a: 'gateway', b: 'end' },
    { a: 'data', b: 'gateway', tipo: 'mensaje' },
  ],
};

function startCdp(browser) {
  let sequence = 0;
  const pending = new Map();
  let buffer = '';
  browser.stdio[4].on('data', (chunk) => {
    buffer += chunk.toString();
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const waiting = pending.get(message.id);
      if (!waiting) continue;
      clearTimeout(waiting.timer);
      pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message));
      else waiting.resolve(message.result);
    }
  });

  const send = (method, params = {}, sessionId) => {
    const id = ++sequence;
    return new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP: ${method} agotó el tiempo`));
      }, 20_000);
      pending.set(id, { resolve: resolvePromise, reject, timer });
      browser.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
    });
  };

  const evaluate = async (expression, sessionId) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (result?.result?.subtype === 'error') throw new Error(result.result.description);
    return result?.result?.value;
  };

  return { send, evaluate };
}

async function createStaticServer(directory) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://local').pathname;
      const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1);
      const path = resolve(directory, relative);
      if (!path.startsWith(`${directory}${sep}`)) {
        response.writeHead(404).end();
        return;
      }
      const body = await readFile(path);
      const type = relative.endsWith('.css') ? 'text/css'
        : relative.endsWith('.js') || relative.endsWith('.mjs') ? 'text/javascript'
          : relative.endsWith('.html') ? 'text/html'
            : 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
  return server;
}

test('convierte flujos v3 a BPMN 2.0 con carriles, nodos, conexiones y escapes', async () => {
  const xml = flowToBpmnXml(sampleFlow);
  assert.match(xml, /<bpmn:definitions\b/);
  assert.match(xml, /<bpmn:lane\b[^>]*name="Comercial"/);
  assert.match(xml, /<bpmn:lane\b[^>]*name="Operación"/);
  assert.match(xml, /<bpmn:startEvent\b/);
  assert.match(xml, /<bpmn:task\b/);
  assert.match(xml, /<bpmn:exclusiveGateway\b/);
  assert.match(xml, /<bpmn:endEvent\b/);
  assert.match(xml, /<bpmn:sequenceFlow\b[^>]*name="sí"/);
  assert.match(xml, /<bpmn:association\b/);
  assert.match(xml, /Entra &lt;lead&gt;/);

  const { BpmnModdle } = await import('bpmn-moddle');
  const moddle = new BpmnModdle();
  const parsed = await moddle.fromXML(xml);
  const process = parsed.rootElement.rootElements.find((element) => element.$type === 'bpmn:Process');
  assert.ok(process, 'El XML debe contener un proceso BPMN importable');
  assert.equal(process.laneSets[0].lanes.length, 2);
  assert.equal(process.flowElements.filter((element) => element.$type === 'bpmn:Task').length, 1);
});

test('abre BPMN real, agrega una tarea, exporta XML y lo vuelve a importar', { skip: !chromeBinary }, async () => {
  const dist = await mkdtemp(join(tmpdir(), 'rr-atlas-bpmn-dist-'));
  const profile = await mkdtemp(join(tmpdir(), 'rr-atlas-bpmn-profile-'));
  const server = await createStaticServer(dist);
  const browser = spawn(chromeBinary, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--remote-debugging-pipe',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const cdp = startCdp(browser);

  try {
    await build({ root, local: true, dist });
    await cdp.send('Browser.getVersion');
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    const origin = `http://127.0.0.1:${server.address().port}`;
    await cdp.send('Page.navigate', { url: `${origin}/#flujo/${encodeURIComponent('alianzas_como_nace_una_alianza')}` }, sessionId);
    await cdp.evaluate(`new Promise((resolve, reject) => {
      const start = Date.now();
      const check = () => {
        if (window.__rrBpmnEditor?.ready) resolve(true);
        else if (Date.now() - start > 15000) reject(new Error('El editor BPMN no estuvo listo'));
        else setTimeout(check, 50);
      };
      check();
    })`, sessionId);

    const result = await cdp.evaluate(`(async () => {
      try {
        await window.__rrBpmnEditor.setMode('edit');
        window.__rrBpmnEditor.addTask('Tarea automatizada');
        const exported = await window.__rrBpmnEditor.exportXML();
        await window.__rrBpmnEditor.importXML(exported);
        const imported = await window.__rrBpmnEditor.exportXML();
        return {
          ok: true,
          exportedHasTask: exported.includes('Tarea automatizada'),
          importedHasTask: imported.includes('Tarea automatizada'),
          hasToolbar: Boolean(document.querySelector('[data-flujo-toolbar]')),
        };
      } catch (err) {
        return { ok: false, error: err?.message || String(err), stack: err?.stack || '' };
      }
    })()`, sessionId);
    assert.ok(result?.ok, `El editor BPMN falló: ${result?.error || JSON.stringify(result)}\n${result?.stack || ''}`);
    assert.deepEqual(result, { ok: true, exportedHasTask: true, importedHasTask: true, hasToolbar: true });
    await cdp.send('Target.closeTarget', { targetId });
  } finally {
    await cdp.send('Browser.close').catch(() => {});
    await new Promise((resolvePromise) => browser.once('exit', resolvePromise));
    await new Promise((resolvePromise) => server.close(resolvePromise));
    await rm(profile, { recursive: true, force: true });
    await rm(dist, { recursive: true, force: true });
  }
});

test('abre 3 procesos distintos y cada SVG tiene más de 5 nodos', { skip: !chromeBinary }, async () => {
  const dist = await mkdtemp(join(tmpdir(), 'rr-atlas-bpmn-dist-'));
  const profile = await mkdtemp(join(tmpdir(), 'rr-atlas-bpmn-profile-'));
  const server = await createStaticServer(dist);
  const browser = spawn(chromeBinary, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--remote-debugging-pipe',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const cdp = startCdp(browser);

  try {
    await build({ root, local: true, dist });
    await cdp.send('Browser.getVersion');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const processes = [
      'alianzas_como_nace_una_alianza',
      'finanzas_como_entra_un_peso_a_la_cuenta',
      'ventas_como_una_oportunidad_se_convierte_en_cliente',
    ];
    for (const id of processes) {
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      await cdp.send('Page.enable', {}, sessionId);
      await cdp.send('Runtime.enable', {}, sessionId);
      await cdp.send('Page.navigate', { url: `${origin}/#flujo/${encodeURIComponent(id)}` }, sessionId);
      await cdp.evaluate(`new Promise((resolve, reject) => {
        const start = Date.now();
        const check = () => {
          if (window.__rrBpmnEditor?.ready) resolve(true);
          else if (Date.now() - start > 15000) reject(new Error('El editor BPMN no estuvo listo para ' + ${JSON.stringify(id)}));
          else setTimeout(check, 50);
        };
        check();
      })`, sessionId);
      const nodeCount = await cdp.evaluate(`document.querySelectorAll('.djs-shape').length`, sessionId);
      assert.ok(nodeCount > 5, `${id} debe mostrar más de 5 nodos, tiene ${nodeCount}`);
      await cdp.send('Target.closeTarget', { targetId });
    }
  } finally {
    await cdp.send('Browser.close').catch(() => {});
    await new Promise((resolvePromise) => browser.once('exit', resolvePromise));
    await new Promise((resolvePromise) => server.close(resolvePromise));
    await rm(profile, { recursive: true, force: true });
    await rm(dist, { recursive: true, force: true });
  }
});
