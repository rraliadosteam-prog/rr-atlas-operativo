#!/usr/bin/env node
// Capturas del visor BPMN en 390 y 1440 para la entrega.
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { build } from './build.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = resolve('/home/deadkiss/rr-encargos/2026-10-31_atlas-v4/c');
const chromeBinary = process.env.CHROME_BIN || '/usr/bin/google-chrome';

async function createStaticServer(directory) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://local').pathname;
      const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1);
      const path = resolve(directory, relative);
      if (!path.startsWith(`${directory}${sep}`)) { response.writeHead(404).end(); return; }
      const body = await (await import('node:fs/promises')).readFile(path);
      const type = relative.endsWith('.css') ? 'text/css'
        : relative.endsWith('.js') || relative.endsWith('.mjs') ? 'text/javascript'
          : relative.endsWith('.html') ? 'text/html' : 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
  return server;
}

const dist = await mkdtemp(join(tmpdir(), 'rr-atlas-capture-'));
const server = await createStaticServer(dist);
let browser;
try {
  await build({ root, local: true, dist });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await puppeteer.launch({ executablePath: chromeBinary, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  for (const [width, height, suffix] of [[390, 844, '390'], [1440, 900, '1440']]) {
    await page.setViewport({ width, height });
    await page.goto(`${origin}/#flujo/${encodeURIComponent('alianzas_como_nace_una_alianza')}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => window.__rrBpmnEditor?.ready, { timeout: 15000 });
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    await page.screenshot({ path: join(outputDir, `bpmn-alianzas-${suffix}.png`), fullPage: false });
  }
  console.log(`Capturas guardadas en ${outputDir}`);
} finally {
  if (browser) await browser.close();
  server?.closeAllConnections();
  if (server) await new Promise((resolvePromise) => server.close(resolvePromise));
  await rm(dist, { recursive: true, force: true });
}
