import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const outDir = process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '..', 'b4-capturas');
const chromeBinary = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const flujoId = 'alianzas_como_nace_una_alianza';

async function startServer() {
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://local').pathname;
      const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1);
      const path = resolve(root, relative);
      if (!path.startsWith(`${root}/`)) {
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

async function capture(browser, server, { width, height, name }) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(`${origin}/#flujo/${encodeURIComponent(flujoId)}`, { waitUntil: 'networkidle0', timeout: 20000 });
  await page.waitForFunction(() => window.__rrBpmnEditor?.ready, { timeout: 15000 });
  await page.evaluate(async () => {
    await window.__rrBpmnEditor.setMode('edit');
    window.__rrBpmnEditor.addTask('Tarea capturada');
  });
  await new Promise((r) => setTimeout(r, 800));
  const file = resolve(outDir, name);
  await page.screenshot({ path: file, fullPage: false });
  await page.close();
  return file;
}

async function md5(file) {
  const { execFile } = await import('node:child_process');
  return new Promise((resolvePromise, reject) => {
    execFile('md5sum', [file], (error, stdout) => {
      if (error) return reject(error);
      resolvePromise(stdout.split(' ')[0]);
    });
  });
}

const server = await startServer();
const browser = await puppeteer.launch({
  executablePath: chromeBinary,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--disable-background-networking'],
});

try {
  await mkdir(outDir, { recursive: true });
  const mobile = await capture(browser, server, { width: 390, height: 844, name: 'b4-390.png' });
  const desktop = await capture(browser, server, { width: 1440, height: 900, name: 'b4-1440.png' });
  const mobileHash = await md5(mobile);
  const desktopHash = await md5(desktop);
  const md5Path = resolve(outDir, 'md5.txt');
  await (await import('node:fs/promises')).writeFile(md5Path, `${mobileHash}  b4-390.png\n${desktopHash}  b4-1440.png\n`, 'utf8');
  console.log(`Capturas guardadas en ${outDir}`);
  console.log(`${mobileHash}  b4-390.png`);
  console.log(`${desktopHash}  b4-1440.png`);
} finally {
  await browser.close();
  await new Promise((resolvePromise) => server.close(resolvePromise));
}
