// Visor/editor BPMN real integrado en atlas-arbol-pro.
// Los flujos v3 locales se convierten a BPMN 2.0 y bpmn-js se carga desde
// assets vendorizados por scripts/build.mjs (sin CDN).

import { createNewProcessXml, flowToBpmnXml } from '../core/process-model.mjs';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

let cache = null;
let activeEditor = null;

export async function loadFlujos() {
  if (cache) return cache;
  try {
    const res = await fetch('/src/data/flujos-v3.local.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    cache = data?.flujos ?? [];
  } catch {
    cache = [];
  }
  return cache;
}

export function clearFlujoCache() {
  cache = null;
}

async function fetchBpmnReal(id) {
  try {
    const res = await fetch(`/src/bpmn/${encodeURIComponent(id)}.bpmn`, { cache: 'no-cache' });
    if (!res.ok) return null;
    const xml = await res.text();
    return xml.includes('<bpmn:definitions') ? xml : null;
  } catch {
    return null;
  }
}

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function storageFor(key) {
  try {
    const storage = window.localStorage;
    storage.getItem('__rr_bpmn_probe__');
    return storage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => { throw new Error('El navegador no permite guardar en localStorage.'); },
    };
  }
}

function storageKey(id) {
  return `rr-bpmn-${id}`;
}

function emptyFlow(id) {
  return {
    id,
    titulo: id || 'Nuevo flujo',
    area_nombre: 'Local',
    produce: 'BPMN vacío para edición local',
    lanes: [],
    nodos: [],
    conexiones: [],
    anotaciones: [],
  };
}

function emptyXml(title) {
  return createNewProcessXml({ name: title || 'Nuevo flujo' });
}

export function renderFlujoPage(flujo, { stored = false, crumbs = null } = {}) {
  const current = flujo || emptyFlow('flujo');
  const anotaciones = (current.anotaciones || []).map((a) => `<li>${esc(a.texto)}</li>`).join('') || '<li>Sin anotaciones.</li>';
  const laneCount = current.lanes?.length || 0;
  const nodeCount = current.nodos?.length || 0;
  const lineName = crumbs?.line || current.area_nombre || current.area || 'Línea por confirmar';
  const processName = crumbs?.process || current.titulo || current.id;
  return `<div class="flujo-page" data-flujo-page data-flujo-id="${esc(current.id)}">
    <nav class="flujo-nav" aria-label="Navegación del flujo">
      <a class="button button-outline flujo-back" href="#top">← Volver al árbol</a>
      <nav class="breadcrumbs flujo-crumbs" aria-label="Migas de pan">
        <a href="#top">RR Labs</a><span aria-hidden="true">/</span><span>${esc(lineName)}</span><span aria-hidden="true">/</span><span>${esc(processName)}</span><span aria-hidden="true">/</span><strong>flujo</strong>
      </nav>
      <span class="flujo-meta">${nodeCount} nodos · ${laneCount} carriles</span>
    </nav>
    <header class="flujo-header">
      <span class="eyebrow">Editor BPMN real · ${stored ? 'copia local' : 'fuente v3'}</span>
      <h1>${esc(current.titulo || current.id)}</h1>
      <p>${esc(current.produce || '')}</p>
    </header>
    <div class="flujo-toolbar" data-flujo-toolbar role="toolbar" aria-label="Herramientas del editor BPMN">
      <div class="flujo-toolbar-group flujo-mode-group" role="group" aria-label="Modo">
        <button class="button button-small is-active" data-flujo-mode="view" type="button" aria-pressed="true">Vista</button>
        <button class="button button-small" data-flujo-mode="edit" type="button" aria-pressed="false">Edición</button>
      </div>
      <div class="flujo-toolbar-group" role="group" aria-label="Historial y zoom">
        <button class="button button-small" data-flujo-action="undo" type="button" disabled>↶ Deshacer</button>
        <button class="button button-small" data-flujo-action="redo" type="button" disabled>↷ Rehacer</button>
        <button class="button button-small" data-flujo-action="zoom-out" type="button" aria-label="Alejar">−</button>
        <button class="button button-small" data-flujo-action="zoom-in" type="button" aria-label="Acercar">＋</button>
        <button class="button button-small" data-flujo-action="fit" type="button">⌗ Ajustar</button>
      </div>
      <div class="flujo-toolbar-group" role="group" aria-label="Archivo">
        <button class="button button-small" data-flujo-action="export" type="button">↓ Exportar XML</button>
        <button class="button button-small" data-flujo-action="import" type="button">↑ Importar XML</button>
        <button class="button button-small button-primary" data-flujo-action="save" type="button">▣ Guardar local</button>
        <input data-flujo-import-input type="file" accept="application/xml,.xml,.bpmn,text/xml" hidden>
      </div>
      <span class="flujo-status" data-flujo-status role="status" aria-live="polite">Cargando BPMN…</span>
      <button class="button button-small button-outline" data-flujo-action="close" type="button">× Cerrar</button>
    </div>
    <div class="flujo-diagram-wrap" data-flujo-diagram-wrap>
      <div class="flujo-diagram" data-flujo-diagram tabindex="0" aria-label="Lienzo BPMN"></div>
      <div class="flujo-empty" data-flujo-message hidden></div>
    </div>
    <section class="flujo-lanes-list">
      <h2>Carriles</h2>
      <ul>${(current.lanes || []).map((lane) => `<li>${esc(lane)}</li>`).join('') || '<li>El BPMN define los carriles editables.</li>'}</ul>
    </section>
    <section class="flujo-notes">
      <h2>Anotaciones de la fuente</h2>
      <ul>${anotaciones}</ul>
    </section>
  </div>`;
}

function ensureStyles() {
  if ($('#flujo-viewer-styles')) return;
  const style = document.createElement('style');
  style.id = 'flujo-viewer-styles';
  style.textContent = `
    /* Vista BPMN dentro del shell RR: crema, marca y migas compartidas. */
    .flujo-view { grid-column: 1 / -1; min-width: 0; min-height: 0; overflow: auto; color: var(--ink, #070001); background: radial-gradient(circle at 12% 8%, var(--mostaza-15, rgba(222,209,22,.16)), transparent 30%), var(--paper, #fffdf5); }
    .shell.is-flujo > .rail, .shell.is-flujo > .workspace, .shell.is-flujo > .inspector { display: none; }
    .flujo-view .flujo-page { width: min(1600px, 100%); min-height: 100%; margin: 0 auto; padding: 22px clamp(14px, 3vw, 40px) 44px; }
    .flujo-nav { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--line, rgba(7,0,1,.13)); }
    .flujo-back { flex: 0 0 auto; }
    .flujo-crumbs { flex: 1 1 260px; min-width: 0; }
    .flujo-meta { color: var(--ink-60, rgba(7,0,1,.6)); font: 600 11px/1.3 var(--font-texto, system-ui); letter-spacing: .04em; text-transform: uppercase; }
    .flujo-header { margin-bottom: 16px; }
    .flujo-header .eyebrow { color: var(--fuchsia, #be076d); }
    .flujo-header h1 { max-width: 1000px; margin: 7px 0 8px; color: var(--ink, #070001); font-family: var(--font-titulo, 'Inter Tight', system-ui); font-size: clamp(28px, 5vw, 56px); line-height: .94; letter-spacing: -.04em; text-transform: uppercase; }
    .flujo-header p { max-width: 960px; margin: 0; color: var(--ink-70, rgba(7,0,1,.7)); }
    .flujo-toolbar { position: relative; z-index: 4; display: flex; align-items: center; gap: 8px; min-height: 58px; margin-bottom: 14px; padding: 8px; overflow-x: auto; border: 2px solid var(--rr-fucsia, #be076d); background: var(--paper, #fffdf5); box-shadow: 4px 4px 0 var(--rr-mostaza, #ded116); scrollbar-width: thin; }
    .flujo-toolbar-group { display: flex; flex: 0 0 auto; align-items: center; gap: 5px; }
    .flujo-toolbar .button-small { min-height: 38px; padding-inline: 10px; border-color: var(--ink-25, rgba(7,0,1,.25)); color: var(--ink, #070001); background: transparent; box-shadow: none; white-space: nowrap; }
    .flujo-toolbar .button-small:hover, .flujo-toolbar .button-small:focus-visible { border-color: var(--rr-fucsia, #be076d); color: var(--rr-fucsia, #be076d); }
    .flujo-toolbar .button-small.is-active, .flujo-toolbar .button-small[aria-pressed="true"] { color: var(--ink, #070001); background: var(--rr-mostaza, #ded116); border-color: var(--ink, #070001); }
    .flujo-toolbar .button-primary { color: var(--rr-crema, #fffff3); background: var(--rr-fucsia, #be076d); border-color: var(--rr-fucsia, #be076d); }
    .flujo-toolbar .button:disabled { cursor: not-allowed; opacity: .42; transform: none; }
    .flujo-status { flex: 1 1 150px; min-width: 150px; color: var(--ink-60, rgba(7,0,1,.6)); font: 600 11px/1.2 var(--font-texto, system-ui); text-align: right; white-space: nowrap; }
    .flujo-status.is-dirty { color: var(--rr-fucsia, #be076d); }
    .flujo-status.is-error { color: #a3003f; }
    .flujo-diagram-wrap { position: relative; min-height: 440px; height: min(68dvh, 760px); overflow: hidden; border: 3px solid var(--rr-fucsia, #be076d); background: #070001; box-shadow: 8px 8px 0 var(--rr-orquidea, #973d8f); }
    .flujo-diagram { width: 100%; height: 100%; min-height: 440px; outline: none; background-color: #070001; background-image: radial-gradient(var(--rr-orquidea-25, rgba(151,61,143,.25)) 1px, transparent 1px); background-size: 24px 24px; }
    .flujo-diagram .djs-container { background: transparent !important; }
    .flujo-diagram .djs-container svg { background: transparent !important; }
    .flujo-diagram .djs-shape .djs-visual > :first-child { fill: #160913 !important; stroke: var(--rr-fucsia, #be076d) !important; stroke-width: 2px !important; }
    .flujo-diagram .djs-shape[data-element-id*="Lane"] .djs-visual > :first-child { fill: rgba(151,61,143,.09) !important; stroke: var(--rr-mostaza, #ded116) !important; stroke-width: 1.5px !important; }
    .flujo-diagram .djs-connection .djs-visual > :first-child { stroke: var(--rr-mostaza, #ded116) !important; stroke-width: 2px !important; }
    .flujo-diagram .djs-label, .flujo-diagram .djs-label tspan { fill: var(--rr-crema, #fffff3) !important; color: var(--rr-crema, #fffff3) !important; font-family: var(--font-texto, system-ui) !important; }
    .flujo-diagram .djs-outline { stroke: var(--rr-mostaza, #ded116) !important; }
    .flujo-diagram .djs-palette { border: 2px solid var(--rr-fucsia, #be076d); background: #160913; box-shadow: 4px 4px 0 var(--rr-mostaza, #ded116); }
    .flujo-diagram .djs-palette .entry { color: var(--rr-crema, #fffff3); }
    .flujo-diagram .djs-palette .entry:hover { color: var(--rr-mostaza, #ded116); background: rgba(190,7,109,.22); }
    .flujo-diagram .djs-context-pad .entry { background: #160913; border-color: var(--rr-fucsia, #be076d); }
    .flujo-diagram .djs-context-pad .entry:hover { background: var(--rr-fucsia, #be076d); }
    .flujo-lanes-list, .flujo-notes { max-width: 960px; margin-top: 24px; color: var(--ink, #070001); }
    .flujo-lanes-list h2, .flujo-notes h2 { color: var(--rr-fucsia, #be076d); font-family: var(--font-titulo, 'Inter Tight', system-ui); font-size: 17px; text-transform: uppercase; letter-spacing: .02em; }
    .flujo-lanes-list ul, .flujo-notes ul { padding-left: 20px; color: var(--ink-70, rgba(7,0,1,.7)); }
    .flujo-lanes-list li, .flujo-notes li { margin-bottom: 6px; }
    .flujo-empty { padding: 40px; color: var(--ink-70, rgba(7,0,1,.7)); text-align: center; }
    .flujo-empty h1 { color: var(--ink, #070001); font-family: var(--font-titulo, 'Inter Tight', system-ui); }
    @media (max-width: 760px) {
      .flujo-view .flujo-page { padding: 14px 12px 28px; }
      .flujo-nav { gap: 10px; }
      .flujo-crumbs { font-size: 10px; }
      .flujo-meta { flex-basis: 100%; }
      .flujo-header h1 { font-size: clamp(26px, 10vw, 42px); }
      .flujo-toolbar { align-items: stretch; flex-wrap: nowrap; min-height: 52px; margin-inline: -2px; }
      .flujo-toolbar-group { align-items: stretch; }
      .flujo-toolbar .button-small { min-height: 42px; }
      .flujo-status { align-self: center; min-width: 130px; text-align: left; }
      .flujo-diagram-wrap, .flujo-diagram { min-height: 360px; height: calc(100dvh - 300px); }
    }
    @media (max-width: 390px) {
      .flujo-view .flujo-page { padding-inline: 8px; }
      .flujo-nav { gap: 8px; }
      .flujo-meta { flex-basis: 100%; }
      .flujo-toolbar { box-shadow: 3px 3px 0 var(--rr-mostaza, #ded116); }
      .flujo-toolbar .button-small { padding-inline: 8px; font-size: 10px; }
      .flujo-diagram-wrap, .flujo-diagram { height: calc(100dvh - 300px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .flujo-view *, .flujo-view *::before, .flujo-view *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
    }
  `;
  document.head.appendChild(style);
}

function activeCanvas(editor) {
  return editor?.active?.get?.('canvas');
}

function setStatus(editor, message, kind = '') {
  const status = $('[data-flujo-status]', editor.page);
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-dirty', kind === 'dirty');
  status.classList.toggle('is-error', kind === 'error');
}

function updateHistoryButtons(editor) {
  const undo = $('[data-flujo-action="undo"]', editor.page);
  const redo = $('[data-flujo-action="redo"]', editor.page);
  const commandStack = editor.mode === 'edit' ? editor.modeler?.get?.('commandStack') : null;
  if (undo) undo.disabled = !commandStack?.canUndo?.();
  if (redo) redo.disabled = !commandStack?.canRedo?.();
}

function updateModeButtons(editor) {
  $$('[data-flujo-mode]', editor.page).forEach((button) => {
    const selected = button.dataset.flujoMode === editor.mode;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  updateHistoryButtons(editor);
}

function updateDirtyStatus(editor) {
  const label = editor.dirty ? 'Sin guardar · pulsa Guardar local' : 'Guardado local';
  setStatus(editor, label, editor.dirty ? 'dirty' : '');
  updateHistoryButtons(editor);
}

async function saveXml(editor) {
  if (!editor.active?.saveXML) return editor.xml;
  const result = await editor.active.saveXML({ format: true });
  editor.xml = result.xml;
  return result.xml;
}

function fitDiagram(editor) {
  activeCanvas(editor)?.zoom('fit-viewport');
}

function zoomDiagram(editor, delta) {
  const canvas = activeCanvas(editor);
  if (!canvas) return;
  const current = Number(canvas.zoom()) || 1;
  canvas.zoom(Math.max(.2, Math.min(4, current + delta)));
}

function markDirty(editor) {
  editor.dirty = true;
  updateDirtyStatus(editor);
}

function bindModelerEvents(editor) {
  const eventBus = editor.modeler.get('eventBus');
  eventBus.on('commandStack.changed', () => {
    markDirty(editor);
    updateHistoryButtons(editor);
  });
}

async function destroyDiagram(editor) {
  if (editor.active?.destroy) editor.active.destroy();
  editor.active = null;
  editor.modeler = null;
  editor.viewer = null;
}

async function importInto(editor, xml, { dirty = true } = {}) {
  const source = String(xml || '').trim();
  if (!source) throw new Error('El archivo BPMN está vacío.');
  await editor.active.importXML(source);
  editor.xml = source;
  editor.dirty = dirty;
  fitDiagram(editor);
  updateModeButtons(editor);
  updateDirtyStatus(editor);
}

async function createDiagram(editor, mode, xml) {
  const diagram = editor.diagram;
  const Modeler = window.BpmnJS;
  const NavigatedViewer = window.BpmnNavigatedViewer;
  if (mode === 'edit' && typeof Modeler !== 'function') throw new Error('No se cargó bpmn-js Modeler local.');
  if (mode === 'view' && typeof NavigatedViewer !== 'function') throw new Error('No se cargó bpmn-js NavigatedViewer local.');
  const options = { container: diagram };
  const instance = mode === 'edit' ? new Modeler(options) : new NavigatedViewer(options);
  editor.active = instance;
  if (mode === 'edit') editor.modeler = instance;
  else editor.viewer = instance;
  await importInto(editor, xml, { dirty: false });
  if (mode === 'edit') bindModelerEvents(editor);
}

async function setMode(editor, mode) {
  const nextMode = mode === 'edit' ? 'edit' : 'view';
  if (editor.mode === nextMode && editor.active) return editor.mode;
  const currentXml = editor.active ? await saveXml(editor) : editor.xml;
  await destroyDiagram(editor);
  editor.mode = nextMode;
  await createDiagram(editor, nextMode, currentXml);
  editor.dirty = false;
  updateModeButtons(editor);
  updateDirtyStatus(editor);
  return editor.mode;
}

function downloadXml(editor, xml) {
  const blob = new Blob([xml], { type: 'application/bpmn20-xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${editor.id}.bpmn`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

async function exportXml(editor) {
  const xml = await saveXml(editor);
  downloadXml(editor, xml);
  setStatus(editor, editor.dirty ? 'Sin guardar · XML exportado' : 'XML exportado · guardado local', editor.dirty ? 'dirty' : '');
  return xml;
}

async function saveLocal(editor) {
  const xml = await saveXml(editor);
  editor.storage.setItem(storageKey(editor.id), xml);
  editor.dirty = false;
  editor.hasStored = true;
  updateDirtyStatus(editor);
  return xml;
}

async function importXml(editor, xml) {
  await setMode(editor, 'edit');
  await importInto(editor, xml, { dirty: true });
  setStatus(editor, 'Sin guardar · importa una copia o guarda local', 'dirty');
  return editor.xml;
}

function addTask(editor, name = 'Nueva tarea') {
  if (editor.mode !== 'edit' || !editor.modeler) throw new Error('Cambia a Edición para agregar una tarea.');
  const elementFactory = editor.modeler.get('elementFactory');
  const modeling = editor.modeler.get('modeling');
  const elementRegistry = editor.modeler.get('elementRegistry');
  const canvas = editor.modeler.get('canvas');
  const currentRoot = canvas.getRootElement();
  // Si el BPMN trae collaboration/pool, el root activo puede ser el collaboration o un participant;
  // necesitamos el participant shape y su proceso para que bpmn-js pueda crear la forma.
  let root = currentRoot;
  const rootType = currentRoot.businessObject?.$type;
  if (rootType === 'bpmn:Participant') {
    // root ya es participant, se usa directamente
  } else if (rootType === 'bpmn:Collaboration') {
    const participantShape = elementRegistry.find((element) => element.type === 'bpmn:Participant');
    if (participantShape) root = participantShape;
  }
  const taskShapes = elementRegistry.filter((element) => element.type === 'bpmn:Task');
  const x = Math.max(300, ...taskShapes.map((element) => element.x + element.width + 80));
  const y = 220 + (taskShapes.length % 3) * 100;
  const shape = elementFactory.createShape({ type: 'bpmn:Task' });
  modeling.createShape(shape, { x, y }, root);
  modeling.updateProperties(shape, { name: String(name || 'Nueva tarea') });
  fitDiagram(editor);
  return shape.id;
}

function closeFlujo() {
  window.location.hash = '#top';
}

function exposeEditor(editor) {
  const api = {
    setMode: (mode) => setMode(editor, mode),
    addTask: (name) => addTask(editor, name),
    exportXML: () => exportXml(editor),
    importXML: (xml) => importXml(editor, xml),
    saveLocal: () => saveLocal(editor),
    getXML: () => saveXml(editor),
  };
  Object.defineProperty(api, 'ready', { enumerable: true, get: () => editor.ready });
  Object.defineProperty(api, 'mode', { enumerable: true, get: () => editor.mode });
  editor.api = api;
  window.__rrBpmnEditor = api;
}

function bindEditorActions(editor) {
  $$('[data-flujo-mode]', editor.page).forEach((button) => button.addEventListener('click', async () => {
    try { await setMode(editor, button.dataset.flujoMode); } catch (error) { setStatus(editor, error.message, 'error'); }
  }));
  $('[data-flujo-action="undo"]', editor.page)?.addEventListener('click', () => {
    const commandStack = editor.modeler?.get?.('commandStack');
    if (commandStack?.canUndo()) commandStack.undo();
    updateHistoryButtons(editor);
  });
  $('[data-flujo-action="redo"]', editor.page)?.addEventListener('click', () => {
    const commandStack = editor.modeler?.get?.('commandStack');
    if (commandStack?.canRedo()) commandStack.redo();
    updateHistoryButtons(editor);
  });
  $('[data-flujo-action="zoom-in"]', editor.page)?.addEventListener('click', () => zoomDiagram(editor, .2));
  $('[data-flujo-action="zoom-out"]', editor.page)?.addEventListener('click', () => zoomDiagram(editor, -.2));
  $('[data-flujo-action="fit"]', editor.page)?.addEventListener('click', () => fitDiagram(editor));
  $('[data-flujo-action="export"]', editor.page)?.addEventListener('click', () => exportXml(editor).catch((error) => setStatus(editor, error.message, 'error')));
  $('[data-flujo-action="save"]', editor.page)?.addEventListener('click', () => saveLocal(editor).catch((error) => setStatus(editor, error.message, 'error')));
  $('[data-flujo-action="import"]', editor.page)?.addEventListener('click', () => $('[data-flujo-import-input]', editor.page)?.click());
  $('[data-flujo-import-input]', editor.page)?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      await importXml(editor, await file.text());
    } catch (error) {
      setStatus(editor, `XML inválido: ${error.message}`, 'error');
    }
  });
  $('[data-flujo-action="close"]', editor.page)?.addEventListener('click', closeFlujo);
}

function enablePinchZoom(editor) {
  const wrap = $('[data-flujo-diagram-wrap]', editor.page);
  if (!wrap) return;
  let pinch = null;
  wrap.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 2) { pinch = null; return; }
    event.preventDefault();
    const [a, b] = event.touches;
    pinch = {
      startDist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      startZoom: Number(activeCanvas(editor)?.zoom() || 1),
      center: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
    };
  }, { passive: false });
  wrap.addEventListener('touchmove', (event) => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = event.touches;
    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const ratio = dist / Math.max(1, pinch.startDist);
    const canvas = activeCanvas(editor);
    if (!canvas) return;
    const nextZoom = Math.max(0.2, Math.min(4, pinch.startZoom * ratio));
    canvas.zoom(nextZoom, pinch.center);
  }, { passive: false });
  wrap.addEventListener('touchend', () => { pinch = null; });
  wrap.addEventListener('touchcancel', () => { pinch = null; });
}

async function disposeEditor(editor) {
  if (!editor) return;
  await destroyDiagram(editor);
  if (window.__rrBpmnEditor === editor.api) delete window.__rrBpmnEditor;
}

export async function mountFlujo(id, container, options = {}) {
  if (activeEditor) await disposeEditor(activeEditor);
  await loadFlujos();
  const flujo = cache.find((item) => item.id === id) || emptyFlow(id);
  const storage = storageFor(storageKey(id));
  const storedXml = storage.getItem(storageKey(id));
  const realXml = !storedXml ? await fetchBpmnReal(id) : null;
  const xml = storedXml || realXml || (cache.some((item) => item.id === id) ? flowToBpmnXml(flujo) : emptyXml(flujo.titulo));
  const page = document.createElement('div');
  page.innerHTML = renderFlujoPage(flujo, { stored: Boolean(storedXml), crumbs: options.crumbs || null });
  container.replaceChildren(...page.childNodes);
  const root = $('[data-flujo-page]', container);
  const editor = {
    id,
    flow: flujo,
    page: root,
    diagram: $('[data-flujo-diagram]', root),
    storage,
    xml,
    mode: 'view',
    active: null,
    modeler: null,
    viewer: null,
    dirty: false,
    hasStored: Boolean(storedXml),
    ready: false,
    api: null,
  };
  activeEditor = editor;
  bindEditorActions(editor);
  exposeEditor(editor);
  try {
    await createDiagram(editor, 'view', xml);
    enablePinchZoom(editor);
    editor.ready = true;
    fitDiagram(editor);
    updateModeButtons(editor);
    updateDirtyStatus(editor);
  } catch (error) {
    setStatus(editor, error.message, 'error');
    const message = $('[data-flujo-message]', root);
    if (message) {
      message.hidden = false;
      message.innerHTML = `<h1>No se pudo abrir el BPMN</h1><p>${esc(error.message)}</p>`;
    }
  }
  return editor;
}

export function createFlujoContainer() {
  ensureStyles();
  let el = $('#flujo-view');
  if (!el) {
    el = document.createElement('section');
    el.id = 'flujo-view';
    el.className = 'flujo-view';
    el.setAttribute('aria-label', 'Flujo BPMN');
    el.hidden = true;
    const shell = document.querySelector('.shell');
    (shell || document.body).appendChild(el);
  }
  return el;
}

export function showFlujoView(show) {
  const view = createFlujoContainer();
  const shell = document.querySelector('.shell');
  view.hidden = !show;
  shell?.classList.toggle('is-flujo', show);
  document.body.dataset.flujo = show ? 'on' : 'off';
  if (show) {
    // La vista BPMN vive dentro del shell RR: cabecera, migas y pie siguen visibles.
    if (shell) shell.hidden = false;
    document.querySelectorAll('[data-atlas-surface]').forEach((surface) => { surface.hidden = true; });
  }
  if (!show) {
    void disposeEditor(activeEditor);
    activeEditor = null;
    view.innerHTML = '';
  }
}

export async function navigateToFlujo(id, options = {}) {
  const view = createFlujoContainer();
  showFlujoView(true);
  await mountFlujo(id, view, options);
}
