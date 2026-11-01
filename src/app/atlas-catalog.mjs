import { ECOSYSTEM_ENTRIES } from '../data/ecosystem-catalog.mjs';
import { GENERIC_CATALOG } from '../data/catalog-generic.mjs';

/* Explorador con tarjetas con foto: recupera la experiencia de main
   (catálogo con portadas de Drive, detalle y MegaDashboard) sin tocar el
   árbol editable, que sigue siendo la vista principal. */

const DATOS_URL = '/legacy-atlas/datos.json';
const SECTIONS = [
  { id: 'areas', label: 'Áreas', hint: 'Cómo se reparte la casa' },
  { id: 'clientes', label: 'Clientes', hint: 'Quién confía en RR' },
  { id: 'desarrollos', label: 'Desarrollos', hint: 'Qué se construyó' },
  { id: 'procesos', label: 'Procesos', hint: 'Cómo se hace el trabajo' },
  { id: 'esquemas', label: 'Esquemas', hint: 'Diagramas y piezas' },
];

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
const normalize = (value) => String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const thumb = (id, width = 640) => `/media/drive/${encodeURIComponent(id)}/${width}`;
const driveUrl = (id) => `https://drive.google.com/open?id=${id}`;
const number = (value) => new Intl.NumberFormat('es-CO').format(Number(value || 0));
const shortDate = (value) => {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Sin fecha' : date.toLocaleDateString('es-CO', { year: 'numeric', month: 'short', day: '2-digit' });
};
const initials = (text) => normalize(text).split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || 'RR';

let datosPromise = null;
function loadDatos() {
  if (!datosPromise) {
    datosPromise = fetch(DATOS_URL, { cache: 'force-cache' })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);
  }
  return datosPromise;
}

const state = { view: 'arbol', section: 'areas', query: '', detailId: null, datos: null };

/* Índice de portadas: la carpeta manda; si no tiene portada declarada se usa
   la imagen más pesada y reciente de esa carpeta. */
let coverIndex = null;
function buildCoverIndex() {
  const index = { areas: new Map(), clientes: new Map() };
  const datos = state.datos;
  if (!datos) return index;
  const peso = (doc) => Number(doc.bytes || 0) + (doc.modificado ? new Date(doc.modificado).getTime() / 1e6 : 0);
  (datos.documentos || [])
    .filter((doc) => String(doc.mime || '').startsWith('image/') && !/\.svg$/i.test(doc.nombre || ''))
    .sort((a, b) => peso(b) - peso(a))
    .forEach((doc) => {
      if (doc.area && !index.areas.has(doc.area)) index.areas.set(doc.area, doc.id);
      const ruta = normalize(doc.ruta);
      (datos.clientes || []).forEach((cliente) => {
        if (!cliente.nombre || index.clientes.has(cliente.id)) return;
        if (normalize(cliente.ruta) && ruta.includes(normalize(cliente.ruta))) index.clientes.set(cliente.id, doc.id);
      });
    });
  (datos.clientes || []).forEach((cliente) => { if (cliente.portada) index.clientes.set(cliente.id, cliente.portada); });
  return index;
}

function areaCover(areaId) {
  const own = coverIndex?.areas.get(areaId);
  if (own) return own;
  const cliente = (state.datos?.clientes || []).find((item) => item.area === areaId && coverIndex?.clientes.get(item.id));
  return cliente ? coverIndex.clientes.get(cliente.id) : '';
}

function clientCover(cliente) {
  return coverIndex?.clientes.get(cliente.id) || cliente.portada || '';
}

function coverFor(item, section) {
  if (section === 'clientes') return clientCover(item);
  if (section === 'areas') return areaCover(item.id);
  if (section === 'desarrollos') {
    const match = (state.datos?.clientes || []).find((cliente) => cliente.nombre && normalize(item.client || item.name).includes(normalize(cliente.nombre)));
    return match ? clientCover(match) : '';
  }
  const flujoArea = item.area || item.area_nombre;
  return flujoArea ? areaCover(flujoArea) : '';
}

function cardMarkup(item, section) {
  const cover = coverFor(item, section);
  const title = item.name || item.nombre || item.titulo || 'Sin nombre';
  const meta = section === 'clientes'
    ? `${number(item.documentos)} documentos · ${number(item.carpetas)} carpetas`
    : section === 'areas'
      ? `${number(item.documentos)} documentos · ${number(item.carpetas)} carpetas`
      : section === 'desarrollos'
        ? `${item.client || 'RR Aliados'} · ${item.state || 'Sin estado'}`
        : section === 'procesos'
          ? `${item.nodos_total ?? item.nodos?.length ?? 0} pasos · ${item.area_nombre || item.area || 'RR'}`
          : `${item.vistas?.length ?? 0} vistas · ${item.area_nombre || item.area || 'RR'}`;
  const tag = section === 'clientes' ? (item.estado || 'cliente') : section === 'desarrollos' ? (item.kind === 'cliente' ? 'cliente' : 'interno') : section;
  const img = cover
    ? `<img class="catalog-cover__img" src="${esc(thumb(cover))}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`
    : '';
  return `
    <button class="catalog-card" type="button" data-catalog-card="${esc(item.id)}" aria-label="Ver ${esc(title)}">
      <span class="catalog-cover">
        <span class="catalog-cover__fallback" aria-hidden="true">${esc(initials(title))}</span>
        ${img}
        <span class="catalog-cover__tag">${esc(tag)}</span>
      </span>
      <span class="catalog-card__body">
        <strong>${esc(title)}</strong>
        <span class="catalog-card__meta">${esc(meta)}</span>
        <span class="catalog-card__desc">${esc((item.description || item.desc || item.produce || item.nombre || '').slice(0, 120))}</span>
      </span>
    </button>`;
}

function collection(section) {
  const datos = state.datos;
  // Con datos locales, los desarrollos salen del inventario real (58 fichas);
  // el catálogo versionado sólo aporta etiquetas genéricas al build público.
  if (section === 'desarrollos') return datos?.desarrollos?.length ? datos.desarrollos : ECOSYSTEM_ENTRIES;
  if (!datos) return GENERIC_CATALOG[section] || [];
  if (section === 'areas') return datos.areas || [];
  if (section === 'clientes') return datos.clientes || [];
  if (section === 'procesos') return datos.flujos || [];
  return datos.esquemas || [];
}

function filtered(section) {
  const query = normalize(state.query);
  return collection(section)
    .filter((item) => !query || normalize([item.name, item.nombre, item.titulo, item.client, item.estado, item.state, item.area_nombre, item.description, item.produce].filter(Boolean).join(' ')).includes(query))
    .sort((a, b) => Number(b.documentos || 0) - Number(a.documentos || 0));
}

function renderGrid() {
  const grid = $('[data-catalog-grid]');
  if (!grid) return;
  const section = state.section;
  let items = filtered(section);
  if (!items.length && state.autoQuery) {
    state.autoQuery = false;
    state.query = '';
    const search = $('[data-catalog-search]');
    if (search) search.value = '';
    items = filtered(section);
  }
  $('[data-catalog-count]').textContent = `${items.length} ${items.length === 1 ? 'tarjeta' : 'tarjetas'}`;
  grid.innerHTML = items.length
    ? items.map((item) => cardMarkup(item, section)).join('')
    : `<p class="catalog-empty">${state.datos ? 'Nada coincide con la búsqueda.' : 'Cargando el catálogo real…'}</p>`;
  $$('[data-catalog-card]', grid).forEach((card) => card.addEventListener('click', () => openDetail(card.dataset.catalogCard)));
}

function toast(message) {
  const node = $('[data-toast]');
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { node.hidden = true; }, 2600);
}

function detailHtml(item, section) {
  if (!item) return '<p class="catalog-empty">Esa tarjeta ya no está en el catálogo.</p>';
  const title = item.name || item.nombre || item.titulo || 'Sin nombre';
  if (section === 'desarrollos') {
    const link = item.url ? `<a class="button button-primary" href="${esc(item.url)}" target="_blank" rel="noopener">Abrir ↗</a>` : '';
    return `
      <span class="eyebrow">${esc(item.kind === 'cliente' ? 'Desarrollo de cliente' : 'Desarrollo interno')}</span>
      <h2>${esc(title)}</h2>
      <p>${esc(item.description || '')}</p>
      <dl class="catalog-facts">
        <div><dt>Cliente</dt><dd>${esc(item.client || 'RR Aliados')}</dd></div>
        <div><dt>Estado</dt><dd>${esc(item.state || 'Sin estado')}</dd></div>
        <div><dt>Fuente</dt><dd>${esc(item.source || '—')}</dd></div>
        <div><dt>Corte</dt><dd>${esc(item.cut || '—')}</dd></div>
      </dl>
      ${item.note ? `<p class="catalog-note">${esc(item.note)}</p>` : ''}
      <div class="catalog-actions">${link}</div>`;
  }
  const facts = section === 'clientes'
    ? [['Estado', item.estado || '—'], ['Área', item.area || '—'], ['Documentos', number(item.documentos)], ['Carpetas', number(item.carpetas)], ['Última actividad', shortDate(item.ultima)]]
    : section === 'areas'
      ? [['Grupo', item.grupo || '—'], ['Documentos', number(item.documentos)], ['Carpetas', number(item.carpetas)], ['Última actividad', shortDate(item.ultima)]]
      : section === 'procesos'
        ? [['Área', item.area_nombre || item.area || '—'], ['Pasos', item.nodos_total ?? item.nodos?.length ?? 0], ['Conexiones', item.conexiones_total ?? item.conexiones?.length ?? 0]]
        : [['Área', item.area_nombre || item.area || '—'], ['Vistas', item.vistas?.length ?? 0], ['Variantes', item.variantes?.length ?? 0]];
  const recientes = (item.recientes || []).slice(0, 4)
    .map((doc) => `<li><a href="${esc(driveUrl(doc.id))}" target="_blank" rel="noopener">${esc(doc.nombre)}</a></li>`).join('');
  const subcarpetas = (item.subcarpetas || []).slice(0, 6)
    .map((carpeta) => `<li><span>${esc(carpeta.nombre)}</span><em>${number(carpeta.documentos)}</em></li>`).join('');
  const enlace = item.drive_id
    ? `<a class="button button-primary" href="${esc(driveUrl(item.drive_id))}" target="_blank" rel="noopener">Abrir en Drive ↗</a>`
    : '';
  return `
    <span class="eyebrow">${esc(section === 'procesos' ? 'Proceso' : section === 'esquemas' ? 'Esquema' : section === 'areas' ? 'Área' : 'Cliente')}</span>
    <h2>${esc(title)}</h2>
    ${item.produce ? `<p class="catalog-detail-lead">${esc(item.produce)}</p>` : ''}
    <dl class="catalog-facts">${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    ${subcarpetas ? `<h3>Carpetas</h3><ul class="catalog-list">${subcarpetas}</ul>` : ''}
    ${recientes ? `<h3>Últimos documentos</h3><ul class="catalog-list catalog-list--links">${recientes}</ul>` : ''}
    <div class="catalog-actions">${enlace}</div>`;
}

function openDetail(id) {
  state.detailId = id;
  const item = collection(state.section).find((entry) => String(entry.id) === String(id));
  $('[data-catalog-detail-body]').innerHTML = detailHtml(item, state.section);
  $('[data-catalog-detail]').classList.add('is-open');
  $('[data-catalog-detail]').setAttribute('aria-hidden', 'false');
}

function closeDetail() {
  state.detailId = null;
  $('[data-catalog-detail]').classList.remove('is-open');
  $('[data-catalog-detail]').setAttribute('aria-hidden', 'true');
}

function renderChips() {
  const chips = $('[data-catalog-sections]');
  if (!chips) return;
  chips.innerHTML = SECTIONS.map((section) => `<button type="button" class="catalog-chip" data-catalog-section="${section.id}" aria-pressed="${section.id === state.section}">${section.label}</button>`).join('');
  $$('[data-catalog-section]', chips).forEach((chip) => chip.addEventListener('click', () => {
    state.section = chip.dataset.catalogSection;
    renderChips();
    renderGrid();
  }));
}

function renderMega() {
  const kpis = state.datos?.kpis;
  const strip = $('[data-mega-kpis]');
  if (strip) {
    const items = kpis
      ? [['Documentos', number(kpis.documentos)], ['Carpetas', number(kpis.carpetas)], ['Áreas', number(kpis.areas)], ['Clientes', number(kpis.clientes)], ['Procesos', number(kpis.flujos)], ['Esquemas', number(kpis.esquemas)]]
      : [['Documentos', '…'], ['Carpetas', '…'], ['Áreas', '…'], ['Clientes', '…'], ['Procesos', '…'], ['Esquemas', '…']];
    strip.innerHTML = items.map(([label, value]) => `<div class="mega-kpi"><strong>${value}</strong><span>${label}</span></div>`).join('');
  }
  const ops = $('[data-mega-ops]');
  if (!ops) return;
  ops.innerHTML = ECOSYSTEM_ENTRIES.map((entry) => `
    <article class="mega-op">
      <span class="mega-op__tag">${esc(entry.kind === 'cliente' ? 'Cliente' : 'Interno')}</span>
      <strong>${esc(entry.name)}</strong>
      <p>${esc(entry.description)}</p>
      <footer>
        <span>${esc(entry.state || 'Sin estado')}</span>
        ${entry.url ? `<a href="${esc(entry.url)}" target="_blank" rel="noopener">Abrir ↗</a>` : '<em>Sin URL</em>'}
      </footer>
    </article>`).join('');
}

function setView(view) {
  state.view = view;
  const app = $('.shell');
  $$('[data-view-target]').forEach((button) => {
    const active = button.dataset.viewTarget === view;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('is-active', active);
  });
  if (app) app.hidden = view !== 'arbol';
  const surfaces = $$('[data-atlas-surface]');
  surfaces.forEach((surface) => { surface.hidden = surface.dataset.atlasSurface !== view; });
  document.body.dataset.atlasView = view;
  // El árbol vuelve a medir su lienzo al regresar de Explorar/Mega.
  if (view === 'arbol') window.dispatchEvent(new Event('resize'));
  if (view === 'explorar') renderGrid();
  if (view === 'mega') renderMega();
  if (view !== 'arbol') window.scrollTo({ top: 0 });
}

async function ensureData() {
  if (state.datos) return;
  state.datos = await loadDatos();
  coverIndex = buildCoverIndex();
  renderGrid();
  renderMega();
}

export function openCatalog(options = {}) {
  const { section, query } = options;
  if (section && SECTIONS.some((item) => item.id === section)) state.section = section;
  if (typeof query === 'string') { state.query = query; state.autoQuery = Boolean(query); }
  const search = $('[data-catalog-search]');
  if (search) search.value = state.query;
  renderChips();
  setView('explorar');
  ensureData();
}

function bind() {
  const nav = $('[data-atlas-views]');
  if (!nav) return;
  // Las dos navs (escritorio y tabbar móvil) comparten el mismo controlador.
  $$('[data-atlas-views] [data-view-target], [data-view-target]').forEach((button) => button.addEventListener('click', () => {
    // Cualquier vista del shell cierra el visor BPMN antes de cambiar.
    if (document.body.dataset.flujo === 'on') window.location.hash = '#top';
    setView(button.dataset.viewTarget);
    if (button.dataset.viewTarget !== 'arbol') ensureData();
  }));
  $('[data-catalog-search]')?.addEventListener('input', (event) => {
    state.query = event.target.value;
    renderGrid();
  });
  $('[data-action="close-catalog-detail"]')?.addEventListener('click', closeDetail);
  $('[data-catalog-backdrop]')?.addEventListener('click', closeDetail);
  renderChips();
  window.__atlasOpenCatalog = openCatalog;
  window.__atlasCatalogSectionFor = (type) => ({
    area: 'areas', client: 'clientes', project: 'desarrollos', process: 'procesos', bot: 'procesos', line: 'areas', stage: 'procesos', root: 'areas', note: 'procesos',
  }[type] || 'areas');
}

bind();
setView(state.view);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.detailId) closeDetail();
});
