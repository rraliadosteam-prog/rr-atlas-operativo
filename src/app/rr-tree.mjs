import { HUB_LABEL, hubUrlFrom } from '../data/hub-link.mjs';
import { createRRGraph, getInternalTreeCopy, processRows, statusLabels } from '../data/rr-tree.mjs';
import { navigateToFlujo, showFlujoView } from './flujo-viewer.mjs';
import { createBpmnView } from './bpmn-view.mjs';
import { createDatosView } from './datos-view.mjs';
import { confirmar } from './confirmar.mjs';
import {
  BANDERAS_PREFS,
  PREFERENCIAS_POR_DEFECTO,
  escribirPreferencias,
  fijarOverrideSesion,
  marcarGuiaVista,
  obtenerPreferenciasVigentes,
  overrideDesdeQuery,
  puedeAbrirGuiaAuto,
  restablecerPreferencias,
} from '../core/prefs.mjs';
import {
  CARD_SIZES,
  RUTAS_SOPORTADAS,
  RR_TREE_STORAGE_KEY,
  createRRTreeStore,
  findRRNode,
  getCardSize,
  getDefaultCollapsedIds,
  getGraphBounds,
  getHierarchyDescendants,
  getHierarchyPath,
  layoutRRGraph,
  projectRRGraph,
  searchRRNodes,
} from '../core/rr-tree.mjs';
import {
  PISO_LECTURA_MAPA_FONDO,
  PISO_LECTURA_MOVIL,
  pisoLecturaMapaVigente,
} from '../core/zoom.mjs';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const confirmation = (value) => {
  const text = String(value ?? '').trim();
  return !text || /^por confirmar(?: con rosas)?$/i.test(text) ? 'Por confirmar con Rosas' : text;
};
const COLORS = { fuchsia: '#be076d', mustard: '#ded116', orchid: '#973d8f', ink: '#070001', ok: '#4f9d64', warn: '#ded116', off: '#be076d' };
const displayCopy = (text) => getInternalTreeCopy(text);
const CANVAS_MINIMUM = { width: 2_400, height: 1_800 };

// Mapeo de nodos de proceso del árbol a flujos v3 por id de ruta.
const PROCESS_TO_FLUJO = {
  'AL-1': 'alianzas_como_nace_una_alianza',
  'IN-1': 'finanzas_como_entra_un_peso_a_la_cuenta',
  'IN-2': 'finanzas_como_se_le_paga_a_alguien',
  'IN-3': 'finanzas_la_quincena',
  'IN-4': 'legal_como_se_firma_un_contrato',
  'IN-6': 'soporte_como_se_resuelve_un_problema_de_un_cliente',
  'IN-10': 'ia_como_se_convierte_un_trabajo_repetitivo_en_un_agente',
  'IN-11': 'ia_como_se_usa_la_ia_en_rr_aliados',
  'IN-12': 'gobierno_como_se_gobierna_la_documentacion',
  'IN-13': 'informacion_de_donde_sale_la_respuesta',
  'IN-16': 'finanzas_como_entra_y_se_sale_la_plata',
  'DM-3': 'desarrollo_como_llega_un_producto_de_software_a_produccion',
  'CP-2': 'produccion_como_se_hace_una_pieza',
  'RE-3': 'clientes_que_pasa_despues_de_que_firman',
  'RO-3': 'clientes_que_pasa_despues_de_que_firman',
};
// Item 7 · por debajo de este zoom el nodo deja de poder leerse y de poder
// tocarse: el mapa no debe encogerse más (en tablet el árbol completo
// quedaba en 9 % y los nodos medían 23×12 px).
// Los tres números del zoom **viven en `src/core/zoom.mjs`** (fase 2 · ítem
// 29): aquí ya no hay constantes duplicadas. El **piso del mapa vivo** (0,70
// en móvil) es el ítem 6 del bloque 1C y **esta fase lo difiere**: el mapa
// sigue con el piso de 0,45 (`pisoLecturaMapaVigente`).
const isMobileViewport = () => window.innerWidth <= 760;

const app = $('#rr-app');
const canvas = $('[data-canvas]');
const canvasWrap = $('[data-canvas-wrap]');
const nodesLayer = $('[data-nodes]');
const edgeLayer = $('[data-edge-layer]');
const edgesSvg = $('[data-edges]');
const inspector = $('[data-inspector]');
const inspectorBody = $('[data-inspector-body]');
const inspectorTitle = $('[data-inspector-title]');
const searchInput = $('[data-search-input]');
const minimap = $('[data-minimap]');
const minimapBody = $('[data-minimap-body]');
const toastElement = $('[data-toast]');
const zoomOutput = $('[data-zoom]');
const saveStatus = $('[data-save-status]');
const breadcrumbs = $('[data-breadcrumbs]');
const avisoSeguro = $('[data-atlas-seguro]');

// ─────────────────────────────────────────────────────────────────────────
// Bloque 3 · el apagado de emergencia por URL (P1.11 · ítem 67)
// ─────────────────────────────────────────────────────────────────────────
//
// `?atlas=seguro` es la **válvula de escape**: apaga el modo paso (y con él
// la banda de lectura), el copiador y la guía automática **en memoria**, sin
// escribir nada en `localStorage` y **sin tocar `legibilidad`**: el piso de
// 1,15 que el dueño aprobó queda siempre activo, también en modo seguro.
//
// Dura lo que dura la sesión y solo afecta a quien abre ese enlace, en ese
// navegador: no hay apagado general sin redesplegar.
const overrideSeguro = overrideDesdeQuery(location.search);
if (overrideSeguro) {
  fijarOverrideSesion(overrideSeguro);
  document.body.classList.add('is-modo-seguro');
  if (avisoSeguro) avisoSeguro.hidden = false;
}

const notify = (message) => {
  toastElement.textContent = message;
  toastElement.hidden = false;
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => { toastElement.hidden = true; }, 3_200);
};

/**
 * Los marcadores neutralizados en los diagramas abiertos **en esta
 * sesión** (fase 2 · ítem 28). **No** suman a los 21 «sin confirmar»: se
 * cuentan aparte, en una línea, y el total de puntos por confirmar sigue
 * siendo 21.
 */
const marcadoresSesion = new Map();

const bpmnView = createBpmnView({
  root: $('[data-bpmn-view]'),
  shell: $('.shell'),
  notify,
  // Bloque 3 · el diálogo «Ajustes» también se abre desde la cabecera del
  // diagrama (en pantalla completa la vista tapa la barra superior).
  onAjustes: () => abrirAjustes(),
  alContarMarcadores: (id, total) => {
    if (!id || !Number.isFinite(total)) return;
    marcadoresSesion.set(id, total);
  },
});

// Item 8 · la vista Datos conecta el store v5 con la app: exportar, importar
// con confirmación, restaurar base, validador e historial.
//
// El módulo de superficie del índice (fase 2 · ítems 29 y 75) se carga con
// `await import()`: **ningún módulo nuevo en el camino de la primera
// pintura** (§4.2). La búsqueda del mapa **sigue siendo local e
// instantánea**; la búsqueda global va detrás y avisa mientras carga.
let indiceSuperficie = null;
/** El token de la búsqueda global en curso (para cancelarla). */
let tokenBusquedaGlobal = 0;

const datosView = createDatosView({
  root: $('[data-datos-view]'),
  shell: $('.shell'),
  notify,
  // El panel «Todo lo que hay» (fase 2 · ítem 75) lo pinta el módulo de
  // superficie: la vista Datos **no** importa el índice (ninguna vista
  // importa a otra vista).
  pedirIndice: () => asegurarIndice(),
  // Los marcadores neutralizados en los diagramas de esta sesión (para la
  // línea aparte de «Lo que falta confirmar»).
  marcadoresNeutralizados: () => [...marcadoresSesion.values()].reduce((suma, total) => suma + total, 0),
});

// ─────────────────────────────────────────────────────────────────────────
// El índice y la búsqueda global (fase 2 · ítems 29 y 75)
// ─────────────────────────────────────────────────────────────────────────

/**
 * El módulo de superficie del índice, cargado la primera vez que se usa.
 *
 * @returns {Promise<object>}
 */
async function asegurarIndice() {
  if (indiceSuperficie) return indiceSuperficie;
  const { createIndice } = await import('./indice.mjs');
  indiceSuperficie = createIndice({
    panel: $('[data-indice-panel]'),
    resultados: $('[data-buscar-resultados]'),
    // La búsqueda **local** del mapa: instantánea, sin red.
    buscarEnMapa: (consulta) => searchRRNodes(state.graph, consulta),
    alElegir: (entrada) => navegarAEntrada(entrada),
    avisar: notify,
  });
  return indiceSuperficie;
}

/** Limpia el filtro de texto y los filtros del rail. */
function limpiarFiltros() {
  state.query = '';
  state.filters = { line: 'all', stage: 'all', bpmn: 'all', type: 'all' };
  if (searchInput) searchInput.value = '';
  for (const select of $$('[data-filter]')) select.value = 'all';
}

/**
 * Navegar a un resultado del buscador (fase 2 · ítem 75).
 *
 * · Con ruta: `location.hash = ruta` (el mapa ya tiene su enrutador por
 *   hash) y, si es un cuadro del mapa, **se lo selecciona, se lo centra y
 *   se avisa** — igual que el buscador de hoy, en `search()`.
 * · **Antes de navegar a un resultado externo al mapa se limpian
 *   `state.query` y los filtros** (§4.2, punto 8): si no, el nodo al que se
 *   llega quedaría filtrado y la persona aterrizaría en algo que no ve.
 */
function navegarAEntrada(entrada) {
  if (!entrada?.ruta) return;
  const esCuadro = entrada.tipo === 'nodo';
  const id = esCuadro
    ? decodeURIComponent(String(entrada.ruta).replace(/^#proceso\//, ''))
    : '';
  const visible = esCuadro ? nodeById(id, state.visibleGraph) : null;
  if (!visible) limpiarFiltros();
  if (esCuadro) {
    render();
    // La ruta se pone **igual** (el mapa tiene su enrutador por hash) y el
    // cuadro se selecciona, se centra y se avisa **en el mismo sitio que
    // hoy** (`search()`), no en el enrutador.
    location.hash = entrada.ruta;
    seleccionarYCentrar(id);
    return;
  }
  location.hash = entrada.ruta;
}

/**
 * Selecciona un cuadro del mapa, lo **centra** y **avisa**.
 *
 * Es el mismo comportamiento que el buscador de hoy (`search()`): sin esto,
 * la persona aterrizaría en un nodo que no ve.
 *
 * @param {string} id
 * @returns {boolean} si el cuadro existe
 */
function seleccionarYCentrar(id) {
  const nodo = nodeById(id);
  if (!nodo) return false;
  selectNode(id);
  centerOn(nodeById(id, state.visibleGraph) ?? nodo);
  notify(`Nodo encontrado: ${nodo.title}`);
  return true;
}

const safeStorage = (() => {
  try {
    const storage = window.localStorage;
    const probe = '__rr_atlas_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
})();

const initialGraph = layoutRRGraph(createRRGraph());
const store = createRRTreeStore({
  initialGraph,
  storage: safeStorage,
  storageKey: RR_TREE_STORAGE_KEY,
  onStorageError: (error) => notify(error?.message || 'No se pudo guardar; exporta una copia JSON.'),
});

const state = {
  graph: store.getGraph(),
  visibleGraph: store.getGraph(),
  selectedId: null,
  selectedIds: new Set(),
  query: '',
  filters: { line: 'all', stage: 'all', bpmn: 'all', type: 'all' },
  collapsed: new Set(getDefaultCollapsedIds(store.getGraph())),
  hiddenCounts: {},
  expandedIds: new Set(),
  zoom: isMobileViewport() ? PISO_LECTURA_MOVIL : 0.52,
  panX: 0,
  panY: 32,
  wiresVisible: true,
  crossVisible: false,
  linkMode: false,
  linkSource: null,
  dragging: null,
  connecting: null,
  panning: null,
  ignoreClick: false,
  skipNextClick: null,
  editing: null,
  viewPositions: new Map(),
  formDirty: false,
};

function nodeById(id, graph = state.graph) {
  return graph.nodes.find((node) => node.id === id) ?? null;
}

function positionOf(node) {
  if (state.dragging?.id === node.id) return state.dragging.preview;
  return state.viewPositions.get(node.id) ?? node;
}

function visibleState() {
  const projection = projectRRGraph(state.graph, {
    collapsedIds: [...state.collapsed],
    filters: state.filters,
    query: state.query,
  });
  const hasActiveProjection = Boolean(state.query.trim())
    || Object.values(state.filters).some((value) => value && value !== 'all')
    || state.collapsed.size > 0;
  const projected = hasActiveProjection ? layoutRRGraph(projection.graph) : projection.graph;
  const nodes = projected.nodes.map((node) => {
    const override = state.viewPositions.get(node.id);
    return override ? { ...node, ...override } : node;
  });
  state.hiddenCounts = projection.hiddenCounts;
  state.expandedIds = new Set(projection.expandedIds ?? []);
  state.visibleGraph = { ...projected, nodes };
  return state.visibleGraph;
}

function setTransform() {
  canvas.style.transform = `translate(${Math.round(state.panX)}px, ${Math.round(state.panY)}px) scale(${state.zoom})`;
  // Item A · los controles del nodo se compensan con el zoom del tablero: en
  // pantalla miden 44 px aunque el mapa esté encuadrado al 45 %.
  canvas.style.setProperty('--zoom-inv', String(Number((1 / state.zoom).toFixed(3))));
  zoomOutput.textContent = `${Math.round(state.zoom * 100)}%`;
  const lod = state.zoom < 0.65 ? 'low' : state.zoom < 0.9 ? 'mid' : 'high';
  if (canvas.dataset.lod !== lod) {
    canvas.dataset.lod = lod;
    $$('.node-card', nodesLayer).forEach((card) => {
      ['low', 'mid', 'high'].forEach((level) => card.classList.toggle(`lod-${level}`, level === lod));
    });
  }
}

function updateSaveStatus() {
  const status = store.getStatus();
  const dirty = status.dirty || state.formDirty;
  saveStatus.textContent = state.formDirty
    ? 'Cambios sin guardar · pulsa Guardar cambios'
    : dirty
      ? 'Cambios sin guardar · exporta una copia'
      : 'Cambios guardados localmente';
  saveStatus.classList.toggle('is-dirty', dirty);
}

function selectNode(id, { additive = false } = {}) {
  if (!nodeById(id)) return;
  const preserveForm = state.formDirty && state.selectedId === id;
  if (state.selectedId !== id) state.formDirty = false;
  if (additive) {
    if (state.selectedIds.has(id)) state.selectedIds.delete(id);
    else state.selectedIds.add(id);
    state.selectedId = id;
  } else {
    state.selectedIds = new Set([id]);
    state.selectedId = id;
  }
  inspector.hidden = false;
  inspector.classList.add('is-open');
  applySelectionClasses();
  if (!preserveForm) renderInspector();
  renderEdges();
  renderBreadcrumbs();
  window.requestAnimationFrame(() => {
    if (!state.dragging?.moved) centerOn(nodeById(id, state.visibleGraph));
  });
}

function closeInspector() {
  inspector.classList.remove('is-open');
  inspector.hidden = true;
  inspector.style.removeProperty('--inspector-height');
  scheduleFit();
}

function applySelectionClasses() {
  $$('.node-card', nodesLayer).forEach((card) => card.classList.toggle('is-selected', state.selectedIds.has(card.dataset.id)));
}

function edgeExists(source, target) {
  return state.graph.edges.some((edge) => edge.source === source && edge.target === target);
}

function connectNodes(source, target) {
  if (!source || !target || source === target) {
    notify('El enlace necesita dos nodos distintos.');
    return false;
  }
  if (edgeExists(source, target)) {
    notify('Ese enlace ya existe.');
    return false;
  }
  try {
    return store.commit((graph) => graph.edges.push({ source, target, kind: 'cross' }), 'connect');
  } catch (error) {
    notify(error.message);
    return false;
  }
}

function finishConnection(event) {
  if (!state.connecting) return;
  const connection = state.connecting;
  state.connecting = null;
  const targetCard = document.elementFromPoint(event.clientX, event.clientY)?.closest?.('.node-card');
  const target = targetCard?.dataset.id;
  if (target) connectNodes(connection.source, target);
  else notify('Suelta sobre otro nodo para crear el enlace.');
  renderInspector();
}

function startConnection(event, node) {
  event.preventDefault();
  event.stopPropagation();
  state.connecting = { source: node.id, pointerId: event.pointerId };
  event.currentTarget.setPointerCapture?.(event.pointerId);
  notify('Arrastra hasta otro nodo y suelta para conectar.');
}

function startInlineEdit(node, card) {
  if (state.editing) return;
  const title = $('.node-title', card);
  if (!title) return;
  const input = document.createElement('input');
  input.className = 'inline-title-input';
  input.type = 'text';
  input.value = node.title;
  input.setAttribute('aria-label', `Editar título de ${node.title}`);
  title.replaceWith(input);
  input.focus();
  input.select();
  state.editing = { nodeId: node.id, input, title };
  let finished = false;
  const finish = (saveChanges) => {
    if (finished) return;
    finished = true;
    const value = input.value.trim();
    input.replaceWith(title);
    state.editing = null;
    if (saveChanges && value && value !== node.title) {
      try { store.commit((graph) => { const current = nodeById(node.id, graph); if (current) current.title = value; }, 'inline-edit'); } catch (error) { notify(error.message); }
    } else {
      title.textContent = node.title;
    }
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); finish(true); }
    if (event.key === 'Escape') { event.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true), { once: true });
}

function moveSelection(direction) {
  const current = nodeById(state.selectedId);
  const nodes = state.visibleGraph.nodes;
  if (!current || !nodes.length) return;
  const origin = positionOf(current);
  const candidates = nodes.filter((node) => node.id !== current.id);
  const scored = candidates.map((node) => {
    const point = positionOf(node);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const forward = direction === 'right' ? dx > 0 : direction === 'left' ? dx < 0 : direction === 'down' ? dy > 0 : dy < 0;
    return { node, forward, distance: Math.hypot(dx, dy), axis: direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx) };
  }).filter((item) => item.forward).sort((left, right) => (left.axis - right.axis) || (left.distance - right.distance));
  const next = scored[0]?.node;
  if (next) {
    selectNode(next.id);
    const visibleNext = nodeById(next.id, state.visibleGraph) ?? next;
    centerOn(visibleNext);
    window.requestAnimationFrame?.(() => {
      $$('.node-card', nodesLayer).find((card) => card.dataset.id === next.id)?.focus({ preventScroll: true });
    });
  }
}

function finishDrag(node, card) {
  const drag = state.dragging;
  if (!drag || drag.id !== node.id) return;
  state.dragging = null;
  if (drag.moved) {
    state.viewPositions.set(node.id, { x: drag.preview.x, y: drag.preview.y });
    try {
      store.commit((graph) => {
        const current = nodeById(node.id, graph);
        if (current) { current.x = drag.preview.x; current.y = drag.preview.y; }
      }, 'move-node', { before: drag.before });
    } catch (error) { notify(error.message); }
    state.ignoreClick = true;
  } else {
    const origin = positionOf(node);
    card.style.left = `${origin.x}px`;
    card.style.top = `${origin.y}px`;
  }
  renderEdges();
}

function createCard(node) {
  const card = document.createElement('article');
  const size = getCardSize(node);
  const lod = state.zoom < 0.65 ? 'lod-low' : state.zoom < 0.9 ? 'lod-mid' : 'lod-high';
  card.className = `node-card node-${node.type} tone-${node.color ?? 'fuchsia'} ${lod}${state.selectedIds.has(node.id) ? ' is-selected' : ''}`;
  card.dataset.id = node.id;
  card.style.left = `${node.x}px`;
  card.style.top = `${node.y}px`;
  card.style.width = `${size.width}px`;
  card.style.height = `${size.height}px`;
  card.style.setProperty('--tone', COLORS[node.color] ?? COLORS.fuchsia);
  const statusTone = node.statusKey === 'valido' ? 'ok'
    : ['borrador', 'deuda', 'pausa'].includes(node.statusKey) ? 'warn'
      : node.statusKey ? 'off' : node.color;
  card.style.setProperty('--status-tone', COLORS[statusTone] ?? COLORS.fuchsia);
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `${displayCopy(node.title)}, ${node.type}, ${displayCopy(node.status || 'Por confirmar')}`);

  const meta = document.createElement('span');
  meta.className = 'node-meta';
  meta.textContent = node.type === 'process' ? displayCopy(node.shortTitle ?? 'Proceso') : node.type === 'stage' ? 'ETAPA' : node.type.toUpperCase();
  const title = document.createElement('strong');
  title.className = 'node-title';
  title.textContent = displayCopy(node.title);
  const status = document.createElement('span');
  status.className = 'node-status';
  status.textContent = displayCopy(node.status || 'Por confirmar con Rosas');
  const desc = document.createElement('span');
  desc.className = 'node-desc';
  desc.textContent = displayCopy(node.desc ?? '');
  card.append(meta, title, status, desc);

  const controls = document.createElement('span');
  controls.className = 'node-controls';
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'node-control node-handle';
  handle.textContent = '◇';
  handle.title = 'Arrastrar para conectar';
  handle.setAttribute('aria-label', `Conectar desde ${displayCopy(node.title)}`);
  handle.addEventListener('pointerdown', (event) => startConnection(event, node));
  handle.addEventListener('pointerup', finishConnection);
  controls.appendChild(handle);
  const flujoId = node.type === 'process' ? PROCESS_TO_FLUJO[node.id] : null;
  if (flujoId) {
    const flujoLink = document.createElement('a');
    flujoLink.className = 'node-control node-flujo-link';
    flujoLink.href = `#flujo/${encodeURIComponent(flujoId)}`;
    flujoLink.textContent = '⇢';
    flujoLink.title = 'Ver flujo BPMN';
    flujoLink.setAttribute('aria-label', `Ver flujo ${flujoId}`);
    flujoLink.addEventListener('pointerdown', (event) => event.stopPropagation());
    controls.appendChild(flujoLink);
  }
  const hiddenCount = state.hiddenCounts[node.id] ?? 0;
  if (hiddenCount || getHierarchyDescendants(state.graph, node.id).length) {
    const collapse = document.createElement('button');
    collapse.type = 'button';
    collapse.className = 'node-control node-collapse';
    const isCollapsed = state.collapsed.has(node.id) && !state.expandedIds.has(node.id);
    collapse.textContent = isCollapsed ? `+${hiddenCount}` : '−';
    collapse.title = isCollapsed ? 'Expandir rama' : 'Colapsar rama';
    collapse.setAttribute('aria-label', `${isCollapsed ? 'Expandir' : 'Colapsar'} ${displayCopy(node.title)}${hiddenCount ? `, ${hiddenCount} hijos ocultos` : ''}`);
    collapse.addEventListener('click', (event) => {
      event.stopPropagation();
      if (state.collapsed.has(node.id)) state.collapsed.delete(node.id); else state.collapsed.add(node.id);
      render();
      fit();
      notify(isCollapsed ? 'Rama expandida.' : `Rama colapsada: ${hiddenCount || getHierarchyDescendants(state.graph, node.id).length} nodos ocultos.`);
    });
    controls.appendChild(collapse);
  }
  card.appendChild(controls);

  card.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('.node-control, .inline-title-input')) return;
    // Item 7 · en pantalla táctil el nodo no se arrastra: el dedo mueve o
    // pellizca el tablero. Con ratón el arrastre sigue igual.
    const tactil = event.pointerType === 'touch';
    if (!tactil) event.stopPropagation();
    if (state.linkMode) {
      if (state.linkSource && state.linkSource !== node.id) connectNodes(state.linkSource, node.id);
      state.linkMode = false;
      state.linkSource = null;
      renderInspector();
      return;
    }
    selectNode(node.id, { additive: event.shiftKey });
    state.skipNextClick = { id: node.id, pointerId: event.pointerId };
    if (event.shiftKey) return;
    if (tactil) return;
    const origin = positionOf(node);
    state.dragging = {
      id: node.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: { x: origin.x, y: origin.y },
      preview: { x: origin.x, y: origin.y },
      before: store.getGraph(),
      moved: false,
    };
    card.setPointerCapture?.(event.pointerId);
  });
  card.addEventListener('pointermove', (event) => {
    const drag = state.dragging;
    if (!drag || drag.id !== node.id) return;
    const nextX = Math.round(drag.origin.x + (event.clientX - drag.startX) / state.zoom);
    const nextY = Math.round(drag.origin.y + (event.clientY - drag.startY) / state.zoom);
    drag.preview = { x: nextX, y: nextY };
    if (Math.abs(nextX - drag.origin.x) + Math.abs(nextY - drag.origin.y) > 3) drag.moved = true;
    card.style.left = `${nextX}px`;
    card.style.top = `${nextY}px`;
    renderEdges();
  });
  card.addEventListener('pointerup', () => finishDrag(node, card));
  card.addEventListener('pointercancel', () => { state.dragging = null; state.skipNextClick = null; render(); });
  card.addEventListener('click', (event) => {
    if (state.ignoreClick) { state.ignoreClick = false; state.skipNextClick = null; event.preventDefault(); return; }
    if (state.skipNextClick?.id === node.id) {
      state.skipNextClick = null;
      event.preventDefault();
      return;
    }
    selectNode(node.id, { additive: event.shiftKey });
  });
  card.addEventListener('dblclick', (event) => {
    event.preventDefault();
    startInlineEdit(node, card);
  });
  card.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectNode(node.id, { additive: event.shiftKey }); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault(); moveSelection(event.key.slice(5).toLowerCase());
    }
  });
  return card;
}

function renderEdges() {
  const graph = state.visibleGraph;
  const bounds = getGraphBounds(state.visibleGraph);
  edgeLayer.replaceChildren();
  edgesSvg.setAttribute('viewBox', `0 0 ${Math.max(CANVAS_MINIMUM.width, bounds.right + 160)} ${Math.max(CANVAS_MINIMUM.height, bounds.bottom + 160)}`);
  edgesSvg.setAttribute('width', String(Math.max(CANVAS_MINIMUM.width, bounds.right + 160)));
  edgesSvg.setAttribute('height', String(Math.max(CANVAS_MINIMUM.height, bounds.bottom + 160)));
  if (!state.wiresVisible) return;
  const visible = new Set(graph.nodes.map((node) => node.id));
  graph.edges.forEach((edge) => {
    if (edge.kind !== 'hierarchy' && !state.crossVisible && !state.selectedIds.has(edge.source) && !state.selectedIds.has(edge.target)) return;
    if (!visible.has(edge.source) || !visible.has(edge.target)) return;
    const source = nodeById(edge.source, graph);
    const target = nodeById(edge.target, graph);
    if (!source || !target) return;
    const sourcePoint = positionOf(source);
    const targetPoint = positionOf(target);
    const sourceSize = getCardSize(source);
    const targetSize = getCardSize(target);
    const x1 = sourcePoint.x + sourceSize.width / 2;
    const y1 = sourcePoint.y + sourceSize.height;
    const x2 = targetPoint.x + targetSize.width / 2;
    const y2 = targetPoint.y;
    const curve = Math.max(42, Math.abs(y2 - y1) * 0.38);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${x1} ${y1 + curve}, ${x2} ${y2 - curve}, ${x2} ${y2}`);
    path.setAttribute('class', `edge edge-${edge.kind ?? 'hierarchy'}${source.id === state.selectedId || target.id === state.selectedId ? ' edge-active' : ''}`);
    path.setAttribute('aria-label', `Enlace de ${displayCopy(source.title)} a ${displayCopy(target.title)}`);
    edgeLayer.appendChild(path);
  });
}

function renderMinimap() {
  minimapBody.replaceChildren();
  const bounds = getGraphBounds(state.visibleGraph);
  state.visibleGraph.nodes.forEach((node) => {
    const marker = document.createElement('span');
    marker.className = `mini-node${node.id === state.selectedId ? ' is-selected' : ''}`;
    marker.setAttribute('aria-hidden', 'true');
    marker.style.left = `${((node.x - bounds.left) / bounds.width) * 100}%`;
    marker.style.top = `${((node.y - bounds.top) / bounds.height) * 100}%`;
    marker.style.background = COLORS[node.color] ?? COLORS.fuchsia;
    marker.title = displayCopy(node.title);
    minimapBody.appendChild(marker);
  });
}

function renderBreadcrumbs() {
  breadcrumbs.replaceChildren();
  const path = getHierarchyPath(state.graph, state.selectedId);
  path.forEach((node, index) => {
    if (index) {
      const separator = document.createElement('span');
      separator.textContent = ' / ';
      breadcrumbs.appendChild(separator);
    }
    const item = document.createElement('button');
    item.type = 'button';
    item.textContent = displayCopy(node.shortTitle ?? node.title);
    item.setAttribute('aria-label', `Seleccionar ${displayCopy(node.title)}`);
    item.addEventListener('click', () => { selectNode(node.id); centerOn(node); });
    breadcrumbs.appendChild(item);
  });
}

function addField(labelText, value, type = 'input') {
  const label = document.createElement('label');
  label.className = 'field';
  const caption = document.createElement('span');
  caption.textContent = labelText;
  const control = document.createElement(type === 'textarea' ? 'textarea' : 'input');
  control.value = value ?? '';
  if (type !== 'textarea') control.type = 'text';
  label.append(caption, control);
  return { label, control };
}

function renderInspector() {
  const node = nodeById(state.selectedId);
  inspectorTitle.textContent = displayCopy(node?.title ?? 'Selecciona un nodo');
  inspectorBody.replaceChildren();
  if (!node) {
    inspectorBody.appendChild(Object.assign(document.createElement('p'), { className: 'empty', textContent: 'Selecciona un cuadro del mapa para ver sus detalles.' }));
    return;
  }
  const badge = document.createElement('span');
  badge.className = `inspector-badge tone-${node.color ?? 'fuchsia'}`;
  badge.textContent = node.type;
  const detail = document.createElement('p');
  detail.className = 'inspector-detail';
  detail.textContent = displayCopy(node.desc ?? 'Sin descripción interna.');
  inspectorBody.append(badge, detail);

  const fields = {
    title: addField('Título', displayCopy(node.title)),
    owner: addField('Responsable / bot', displayCopy(confirmation(node.owner || node.bot))),
    status: addField('Estado', displayCopy(confirmation(node.status))),
    kpi: addField('KPI', displayCopy(confirmation(node.kpi))),
    notes: addField('Notas', displayCopy(node.notes || ''), 'textarea'),
  };
  Object.values(fields).forEach(({ label, control }) => {
    inspectorBody.appendChild(label);
    control.addEventListener('input', () => {
      state.formDirty = true;
      updateSaveStatus();
    });
  });
  const saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'button button-primary inspector-save';
  saveButton.textContent = 'Guardar cambios';
  saveButton.addEventListener('click', () => {
    try {
      store.commit((graph) => {
        const current = nodeById(node.id, graph);
        if (!current) return;
        current.title = fields.title.control.value.trim() || current.title;
        current.owner = confirmation(fields.owner.control.value);
        current.status = confirmation(fields.status.control.value);
        current.kpi = confirmation(fields.kpi.control.value);
        current.notes = fields.notes.control.value;
      }, 'update-node');
      state.formDirty = false;
      renderInspector();
      notify(store.getStatus().dirty ? 'Cambios conservados, pero aún no están guardados localmente.' : 'Cambios guardados.');
    } catch (error) { notify(error.message); }
  });
  inspectorBody.appendChild(saveButton);

  if (node.type === 'process') {
    const processMeta = document.createElement('dl');
    processMeta.className = 'process-meta';
    [['Dueño', displayCopy(confirmation(node.owner))], ['KPI', displayCopy(confirmation(node.kpi))], ['Estado BPMN', displayCopy(confirmation(node.status || statusLabels[node.statusKey]))]].forEach(([label, value]) => {
      const term = document.createElement('dt'); term.textContent = label;
      const description = document.createElement('dd'); description.textContent = value;
      processMeta.append(term, description);
    });
    inspectorBody.appendChild(processMeta);
    const pending = document.createElement('p');
    pending.className = 'pending-note';
    pending.textContent = node.bpmnPath
      ? `Visor bpmn-js pendiente: el archivo ${node.bpmnPath} está documentado, pero todavía no se abre desde el editor.`
      : 'Visor bpmn-js pendiente: no hay archivo .bpmn asociado.';
    inspectorBody.appendChild(pending);
  }

  const links = document.createElement('section'); links.className = 'inspector-links';
  const linkHeading = document.createElement('div'); linkHeading.className = 'section-line';
  const linkTitle = document.createElement('strong'); linkTitle.textContent = 'Enlaces';
  const linkButton = document.createElement('button'); linkButton.type = 'button'; linkButton.className = 'button button-small button-outline'; linkButton.textContent = state.linkMode ? 'Selecciona destino' : 'Enlazar';
  linkButton.addEventListener('click', () => {
    state.linkMode = !state.linkMode;
    state.linkSource = state.linkMode ? node.id : null;
    notify(state.linkMode ? 'Selecciona el nodo de destino.' : 'Modo enlace cancelado.');
    renderInspector();
  });
  linkHeading.append(linkTitle, linkButton); links.appendChild(linkHeading);
  const related = state.graph.edges.filter((edge) => edge.source === node.id || edge.target === node.id);
  if (!related.length) {
    const empty = document.createElement('p'); empty.className = 'empty small'; empty.textContent = 'Sin enlaces directos todavía.'; links.appendChild(empty);
  }
  related.forEach((edge) => {
    const other = nodeById(edge.source === node.id ? edge.target : edge.source);
    if (!other) return;
    const row = document.createElement('div'); row.className = 'link-row';
    const text = document.createElement('span'); text.textContent = `${edge.source === node.id ? '→' : '←'} ${displayCopy(other.title)} · ${edge.kind}`;
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'icon-button danger'; remove.textContent = '×'; remove.setAttribute('aria-label', `Eliminar enlace con ${displayCopy(other.title)}`);
    remove.addEventListener('click', () => store.commit((graph) => {
      graph.edges = graph.edges.filter((item) => !(item.source === edge.source && item.target === edge.target && item.kind === edge.kind));
    }, 'remove-edge'));
    row.append(text, remove); links.appendChild(row);
  });
  inspectorBody.appendChild(links);

  const actions = document.createElement('div'); actions.className = 'inspector-actions';
  const collapseButton = document.createElement('button'); collapseButton.type = 'button'; collapseButton.className = 'button button-outline';
  collapseButton.textContent = state.collapsed.has(node.id) ? 'Expandir rama' : 'Colapsar rama';
  collapseButton.addEventListener('click', () => { if (state.collapsed.has(node.id)) state.collapsed.delete(node.id); else state.collapsed.add(node.id); render(); fit(); });
  actions.appendChild(collapseButton);
  const deleteButton = document.createElement('button'); deleteButton.type = 'button'; deleteButton.className = 'button button-danger'; deleteButton.textContent = `Eliminar seleccionado${state.selectedIds.size > 1 ? ` (${state.selectedIds.size})` : ''}`;
  deleteButton.addEventListener('click', async () => {
    const ids = new Set(state.selectedIds.size ? state.selectedIds : [node.id]);
    if (ids.has('rr-labs')) { notify('La raíz del mapa no se puede eliminar.'); return; }
    // P1.6 · un solo <dialog> de confirmación en toda la app (ítem 8a).
    const eliminado = await confirmar({
      titulo: 'Eliminar el nodo',
      cuerpo: '¿Eliminar el nodo seleccionado y sus enlaces?',
      aceptar: 'Eliminar',
      cancelar: 'Cancelar',
    });
    if (!eliminado) return;
    store.commit((graph) => {
      graph.nodes = graph.nodes.filter((item) => !ids.has(item.id));
      graph.edges = graph.edges.filter((edge) => !ids.has(edge.source) && !ids.has(edge.target));
    }, 'delete-node');
    state.selectedIds.clear(); state.selectedId = null;
  });
  actions.appendChild(deleteButton); inspectorBody.appendChild(actions);
}

function updateCanvasSize() {
  const bounds = getGraphBounds(state.visibleGraph);
  const width = Math.max(CANVAS_MINIMUM.width, bounds.right + 180);
  const height = Math.max(CANVAS_MINIMUM.height, bounds.bottom + 180);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

function render() {
  const visible = visibleState();
  updateCanvasSize();
  nodesLayer.replaceChildren(...visible.nodes.map(createCard));
  renderEdges();
  renderMinimap();
  renderBreadcrumbs();
  setTransform();
  applySelectionClasses();
  $('[data-node-count]').textContent = String(visible.nodes.length);
  $('[data-process-count]').textContent = String(processRows.length);
  canvas.classList.toggle('linking', state.linkMode);
  updateSaveStatus();
}

function viewportSize() {
  const rect = canvasWrap.getBoundingClientRect();
  const bottom = window.innerWidth <= 760 && !inspector.hidden
    ? Math.min(rect.bottom, inspector.getBoundingClientRect().top) : rect.bottom;
  return { width: canvasWrap.clientWidth || 900, height: Math.max(1, bottom - rect.top) };
}

function centerOn(node) {
  if (!node) return;
  const visualNode = nodeById(node.id, state.visibleGraph) ?? node;
  const size = getCardSize(visualNode);
  const { width, height } = viewportSize();
  const zoomMin = isMobileViewport() ? PISO_LECTURA_MOVIL : PISO_LECTURA_MAPA_FONDO;
  state.zoom = Math.max(zoomMin, Math.min(state.zoom, Math.max(0.001, (width - 32) / size.width), Math.max(0.001, (height - 32) / size.height)));
  const point = positionOf(visualNode);
  state.panX = Math.round(width / 2 - (point.x + size.width / 2) * state.zoom);
  state.panY = Math.round(height / 2 - (point.y + size.height / 2) * state.zoom);
  setTransform();
}

function fitBounds(bounds = getGraphBounds(state.visibleGraph), ancla = null) {
  const { width, height } = viewportSize();
  const padding = Math.min(44, width / 4, height / 4);
  const escala = Math.min(
    (width - padding * 2) / Math.max(bounds.width, 1),
    (height - padding * 2) / Math.max(bounds.height, 1),
    1.25,
  );
  // En pantallas anchas se conserva el encuadre completo (es la vista que
  // conoce Rosas). En tablet y celular el mapa se deja legible: nunca por
  // debajo del zoom de lectura y anclado en la raíz del Atlas.
  // El piso vive en `src/core/zoom.mjs` (fase 2 · ítem 29): 0,45 hasta 900 px
  // y 0,001 en escritorio. **Los mismos números de antes.**
  const zoomMin = pisoLecturaMapaVigente(window.innerWidth);
  state.zoom = clamp(Number(escala.toFixed(3)), zoomMin, 1.25);
  const anchoLogico = width / state.zoom;
  const altoLogico = height / state.zoom;
  const referencia = ancla ?? nodoAncla();
  if (referencia && (bounds.width > anchoLogico || bounds.height > altoLogico)) {    // El árbol no cabe en la pantalla: se ancla en el nodo de referencia
    // (raíz del Atlas o el nodo seleccionado) para que quede a la vista.
    const punto = positionOf(referencia);
    const tamano = getCardSize(referencia);
    state.panX = Math.round(width / 2 - (punto.x + tamano.width / 2) * state.zoom);
    state.panY = Math.round(height / 2 - (punto.y + tamano.height / 2) * state.zoom);
  } else {
    state.panX = Math.round((width - bounds.width * state.zoom) / 2 - bounds.left * state.zoom);
    state.panY = Math.round((height - bounds.height * state.zoom) / 2 - bounds.top * state.zoom);
  }
  setTransform();
}

// Nodo de referencia del encuadre: la selección actual o la raíz del Atlas.
function nodoAncla() {
  const seleccion = state.selectedId ? nodeById(state.selectedId, state.visibleGraph) : null;
  if (seleccion) return seleccion;
  const raiz = state.visibleGraph.nodes.find((node) => node.type === 'root');
  return raiz ?? state.visibleGraph.nodes[0] ?? null;
}

function fit() { fitBounds(getGraphBounds(state.visibleGraph)); }

let fitFrame;
function scheduleFit() {
  window.cancelAnimationFrame(fitFrame);
  fitFrame = window.requestAnimationFrame(fit);
}

function focusBranch() {
  const selected = nodeById(state.selectedId);
  if (!selected) return notify('Selecciona un nodo para enfocar su rama.');
  const ids = [selected.id, ...getHierarchyDescendants(state.graph, selected.id)];
  const visibleIds = ids.filter((id) => nodeById(id, state.visibleGraph));
  fitBounds(getGraphBounds(state.visibleGraph, visibleIds.length ? visibleIds : [selected.id]));
  notify(`Rama enfocada: ${selected.title}`);
}

function search() {
  const query = searchInput.value;
  state.query = query;
  if (!query.trim()) {
    render();
    tokenBusquedaGlobal += 1;
    indiceSuperficie?.cerrar();
    return;
  }
  const found = findRRNode(state.graph, query);
  render();
  if (found) {
    seleccionarYCentrar(found.id);
    // El mapa ya está en el nodo: la caja de la búsqueda global se cierra y
    // la búsqueda global en curso se cancela. El mensaje «No encontramos
    // ese nodo» **se elimina** (§11): afirma, sin razón, que el dato no
    // existe. El que dice que no hay nada es el de la caja global («No hay
    // nada con esa palabra»), y solo aparece si **tampoco** hay nada.
    tokenBusquedaGlobal += 1;
    indiceSuperficie?.cerrar();
  }
}

function mutateZoom(delta) {
  const { width, height } = viewportSize();
  const previous = state.zoom;
  state.zoom = clamp(Number((state.zoom + delta).toFixed(2)), 0.01, 1.25);
  state.panX = width / 2 - (width / 2 - state.panX) * state.zoom / previous;
  state.panY = height / 2 - (height / 2 - state.panY) * state.zoom / previous;
  setTransform();
}

// Item 7 · gestos táctiles del tablero: pan con un dedo y pellizco con dos.
const punteros = new Map();
let pellizco = null;

function iniciarPellizco() {
  const lista = [...punteros.values()];
  if (lista.length < 2) return;
  const [a, b] = lista;
  pellizco = {
    distancia: Math.hypot(a.x - b.x, a.y - b.y),
    zoom: state.zoom,
    panX: state.panX,
    panY: state.panY,
    centroX: (a.x + b.x) / 2,
    centroY: (a.y + b.y) / 2,
  };
  state.panning = null;
}

function actualizarPellizco() {
  if (!pellizco) return;
  const lista = [...punteros.values()];
  if (lista.length < 2) return;
  const [a, b] = lista;
  const distancia = Math.hypot(a.x - b.x, a.y - b.y);
  if (!distancia || !pellizco.distancia) return;
  const factor = distancia / pellizco.distancia;
  const zoomNuevo = clamp(Number((pellizco.zoom * factor).toFixed(3)), 0.05, 2);
  const escala = zoomNuevo / pellizco.zoom;
  state.zoom = zoomNuevo;
  state.panX = pellizco.centroX - (pellizco.centroX - pellizco.panX) * escala;
  state.panY = pellizco.centroY - (pellizco.centroY - pellizco.panY) * escala;
  state.ignoreClick = true;
  setTransform();
}

function addNode() {
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const bounds = getGraphBounds(state.graph);
  const node = { id, title: 'Nuevo nodo', type: 'note', x: Math.round(bounds.left + 60), y: Math.round(bounds.bottom + 150), color: 'fuchsia', status: confirmation(''), desc: 'Añade aquí el alcance interno.', owner: confirmation(''), notes: '', lineId: 'custom', stage: '' };
  store.commit((graph) => graph.nodes.push(node), 'add-node');
  selectNode(id);
  centerOn(node);
}

function orderTree() {
  try {
    const ordered = layoutRRGraph(state.graph);
    state.viewPositions.clear();
    store.commit((graph) => {
      const positions = new Map(ordered.nodes.map((node) => [node.id, node]));
      graph.nodes.forEach((node) => { const position = positions.get(node.id); if (position) { node.x = position.x; node.y = position.y; } });
    }, 'order-tree');
    fit();
    notify('Árbol ordenado de arriba hacia abajo.');
  } catch (error) { notify(error.message); }
}

function exportGraph() {
  const payload = store.exportPayload();
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'rr-atlas-arbol.json'; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  notify('JSON versionado exportado.');
}

async function importGraph(file) {
  try {
    await store.importJSON(await file.text());
    state.viewPositions.clear();
    state.formDirty = false;
    state.collapsed = new Set(getDefaultCollapsedIds(store.getGraph()));
    state.selectedId = null;
    state.selectedIds.clear();
    closeInspector();
    render();
    renderInspector();
    fit();
    notify('Mapa importado y validado.');
  } catch (error) {
    notify(error.message || 'JSON inválido: no se modificó el mapa.');
  }
}

async function restoreOriginal() {
  // P1.6 · un solo <dialog> de confirmación en toda la app (ítem 8a).
  const restaurado = await confirmar({
    titulo: 'Restaurar el mapa original',
    cuerpo: '¿Restaurar el mapa original y descartar cambios locales?',
    aceptar: 'Restaurar',
    cancelar: 'Cancelar',
  });
  if (!restaurado) return;
  store.reset();
  state.viewPositions.clear();
  state.formDirty = false;
  state.collapsed = new Set(getDefaultCollapsedIds(store.getGraph()));
  state.selectedId = null; state.selectedIds.clear();
  closeInspector();
  render();
  renderInspector();
  fit();
  notify('Mapa original restaurado.');
}

// ─────────────────────────────────────────────────────────────────────────
// Bloque 3 · el diálogo «Ajustes» (P1.11 · ítem 68)
// ─────────────────────────────────────────────────────────────────────────
//
// El interruptor visible: un interruptor por bandera booleana (`modoPaso`,
// `legibilidad`, `copiador`, `guiaVista`; `avisosVistos` es una lista y no
// lleva interruptor). Apaga en **este navegador**, no en el de los demás:
// no hay backend y no se puede forzar un apagado general sin redesplegar.
//
// El interruptor **no** apaga el piso de legibilidad: ese lo aprobó el
// dueño y la válvula no puede devolverle el bug. Por eso el diálogo lo dice
// con todas las letras.

const dialogoAjustes = $('[data-ajustes]');

/** El estado que muestran los interruptores: lo vigente (lo guardado con el override encima). */
function preferenciasVigentes() {
  try {
    return obtenerPreferenciasVigentes();
  } catch {
    return { ...PREFERENCIAS_POR_DEFECTO, avisosVistos: [] };
  }
}

/** Avisa a la app de que cambiaron las preferencias (la vista BPMN lo escucha). */
function avisarPreferencias(detalle = {}) {
  window.dispatchEvent(new CustomEvent('rr-atlas:prefs', { detail: detalle }));
}

/** Pinta los cuatro interruptores con el estado vigente. */
function pintarAjustes() {
  if (!dialogoAjustes) return;
  const vigentes = preferenciasVigentes();
  for (const bandera of BANDERAS_PREFS) {
    const boton = dialogoAjustes.querySelector(`[data-pref="${bandera}"]`);
    if (!boton) continue;
    boton.setAttribute('aria-checked', String(vigentes[bandera] === true));
    // En modo seguro manda el enlace: los interruptores no se tocan.
    boton.disabled = Boolean(overrideSeguro);
  }
  const seguro = $('[data-ajustes-seguro]', dialogoAjustes);
  if (seguro) seguro.hidden = !overrideSeguro;
}

/** El estado de guardado del diálogo. */
function estadoAjustes(texto = 'Guardado en este navegador') {
  const destino = $('[data-ajustes-estado]', dialogoAjustes);
  if (destino) destino.textContent = texto;
}

/** Abre el diálogo «Ajustes». */
function abrirAjustes() {
  if (!dialogoAjustes) return;
  pintarAjustes();
  estadoAjustes();
  dialogoAjustes.showModal();
}

/**
 * Abre la guía del mapa.
 *
 * `automatica` distingue la apertura **a mano** (el botón «Guía», que
 * siempre abre) de la **automática** (la que se abriría sola la primera
 * vez): la automática respeta la preferencia `guiaVista`. En modo seguro el
 * override la deja en `true`, así que la guía automática **no** se abre.
 */
function abrirGuia(automatica = false) {
  if (automatica && !puedeAbrirGuiaAuto()) return false;
  const dialogo = $('[data-help-dialog]');
  if (!dialogo) return false;
  dialogo.showModal();
  return true;
}

function bindAjustes() {
  if (!dialogoAjustes) return;
  $('[data-action="ajustes"]')?.addEventListener('click', abrirAjustes);
  $('[data-ajustes-cerrar]', dialogoAjustes)?.addEventListener('click', () => dialogoAjustes.close());
  $('[data-ajustes-listo]', dialogoAjustes)?.addEventListener('click', () => dialogoAjustes.close());
  $('[data-ajustes-fabrica]', dialogoAjustes)?.addEventListener('click', () => {
    const ok = restablecerPreferencias();
    pintarAjustes();
    estadoAjustes(ok ? 'Volver a los valores de fábrica' : 'No se pudo guardar en este navegador');
    avisarPreferencias({ ...preferenciasVigentes(), motivo: 'fabrica' });
  });
  dialogoAjustes.addEventListener('click', (event) => {
    const boton = event.target.closest('[data-pref]');
    if (!boton || boton.disabled) return;
    const bandera = boton.dataset.pref;
    if (!BANDERAS_PREFS.includes(bandera)) return;
    const siguiente = !(preferenciasVigentes()[bandera] === true);
    boton.setAttribute('aria-checked', String(siguiente));
    const guardado = escribirPreferencias({ [bandera]: siguiente });
    if (!guardado) {
      // El navegador no dejó guardar: el interruptor vuelve a su estado real
      // (no se inventa un cambio que no está guardado).
      boton.setAttribute('aria-checked', String(preferenciasVigentes()[bandera] === true));
    }
    estadoAjustes(guardado ? 'Guardado en este navegador' : 'Este navegador no dejó guardar el cambio');
    avisarPreferencias({ ...preferenciasVigentes(), [bandera]: siguiente, motivo: 'interruptor' });
  });
  // Al cerrar la guía queda marcada como vista: la guía automática no vuelve
  // a abrirse sola (P1.11). En modo seguro no se escribe nada.
  $('[data-help-dialog]')?.addEventListener('close', () => {
    if (overrideSeguro) return;
    if (marcarGuiaVista()) avisarPreferencias({ ...preferenciasVigentes(), guiaVista: true });
  });
}

function bindActions() {
  const hubLink = $('[data-hub-link]');
  if (hubLink) {
    const target = hubUrlFrom({ hubUrl: document.documentElement.dataset.hubUrl });
    hubLink.href = target;
    hubLink.title = `${HUB_LABEL} · ${target}`;
  }
  const railPanel = $('[data-rail-panel]');
  if (railPanel && window.innerWidth > 760) railPanel.open = true;
  railPanel?.addEventListener('toggle', scheduleFit);
  $('[data-action="search"]').addEventListener('click', search);
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') search();
    // Escape cierra la caja de resultados (pero **no** vacía la búsqueda).
    if (event.key === 'Escape') indiceSuperficie?.cerrar();
  });
  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    render();
    const consulta = searchInput.value;
    if (!consulta.trim()) {
      tokenBusquedaGlobal += 1;
      indiceSuperficie?.cerrar();
      return;
    }
    // La búsqueda **global** va detrás de la del mapa: el mapa filtra al
    // instante (local) y la carga global se pide por red. El token cancela
    // la búsqueda en curso cuando llega otra más nueva (o cuando la persona
    // ya fue al mapa con Enter).
    const token = ++tokenBusquedaGlobal;
    asegurarIndice()
      .then((superficie) => {
        if (token !== tokenBusquedaGlobal) return undefined;
        return superficie.buscar(consulta);
      })
      .catch(() => { /* el aviso lo pone el propio módulo */ });
  });
  // La caja se cierra al perder el foco **fuera** de la barra.
  $('.searchbar')?.addEventListener('focusout', (event) => {
    const barra = $('.searchbar');
    if (barra?.contains(event.relatedTarget)) return;
    indiceSuperficie?.cerrar();
  });
  $('[data-action="add-node"]').addEventListener('click', addNode);
  $('[data-action="zoom-in"]').addEventListener('click', () => mutateZoom(0.08));
  $('[data-action="zoom-out"]').addEventListener('click', () => mutateZoom(-0.08));
  $('[data-action="fit"]').addEventListener('click', fit);
  $('[data-action="focus-branch"]').addEventListener('click', focusBranch);
  $('[data-action="order"]').addEventListener('click', orderTree);
  $('[data-action="restore"]').addEventListener('click', restoreOriginal);
  $('[data-action="undo"]').addEventListener('click', () => store.undo());
  $('[data-action="redo"]').addEventListener('click', () => store.redo());
  $('[data-action="export"]').addEventListener('click', exportGraph);
  $('[data-action="import"]').addEventListener('click', () => $('[data-import-input]').click());
  $('[data-import-input]').addEventListener('change', (event) => { const file = event.target.files?.[0]; if (file) importGraph(file); event.target.value = ''; });
  $('[data-action="toggle-cross"]').addEventListener('click', (event) => {
    state.crossVisible = !state.crossVisible;
    event.currentTarget.textContent = state.crossVisible ? '◇ Ocultar enlaces cruzados' : '◇ Mostrar enlaces cruzados';
    event.currentTarget.setAttribute('aria-pressed', String(state.crossVisible));
    renderEdges();
  });
  $$('[data-action="toggle-minimap"]').forEach((button) => button.addEventListener('click', () => {
    minimap.hidden = !minimap.hidden;
    $('.toolbar [data-action="toggle-minimap"]').setAttribute('aria-pressed', String(!minimap.hidden));
  }));
  $('[data-action="close-inspector"]').addEventListener('click', closeInspector);
  let inspectorDrag = null;
  inspector.querySelector('.inspector-head').addEventListener('pointerdown', (event) => {
    if (window.innerWidth > 760 || event.button !== 0 || event.target.closest('button')) return;
    event.preventDefault();
    inspectorDrag = { startY: event.clientY, startHeight: inspector.getBoundingClientRect().height };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  });
  inspector.querySelector('.inspector-head').addEventListener('pointermove', (event) => {
    if (!inspectorDrag) return;
    const height = clamp(inspectorDrag.startHeight - (event.clientY - inspectorDrag.startY), window.innerHeight * .35, window.innerHeight * .85);
    inspector.style.setProperty('--inspector-height', `${height}px`);
    centerOn(nodeById(state.selectedId, state.visibleGraph));
  });
  inspector.querySelector('.inspector-head').addEventListener('pointerup', () => { inspectorDrag = null; });
  inspector.querySelector('.inspector-head').addEventListener('pointercancel', () => { inspectorDrag = null; });
  inspector.querySelector('.inspector-head').addEventListener('lostpointercapture', () => { inspectorDrag = null; });
  $('[data-action="help"]').addEventListener('click', () => abrirGuia(false));
  bindAjustes();
  $$('[data-filter]').forEach((select) => select.addEventListener('change', () => { state.filters[select.dataset.filter] = select.value; render(); }));
  const lineSelect = $('[data-filter="line"]');
  state.graph.nodes.filter((node) => node.type === 'line').forEach((node) => {
    const option = document.createElement('option'); option.value = node.lineId ?? node.id; option.textContent = node.title; lineSelect.appendChild(option);
  });
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;
    const target = event.target;
    const inInput = target.matches?.('input, textarea, select, [contenteditable="true"]');
    const modifier = event.metaKey || event.ctrlKey;
    if (event.key === 'Escape') {
      state.linkMode = false; state.linkSource = null;
      if (inInput) target.blur();
      closeInspector();
      return;
    }
    if (inInput) {
      return;
    }
    // En la vista BPMN los atajos son del diagrama (P, F, Esc, Ctrl/Cmd+Z):
    // los del mapa no se ejecutan para no mover el lienzo equivocado.
    if (bpmnView.visible) {
      return;
    }
    // En la vista Datos los atajos del mapa tampoco aplican.
    if (datosView.visible) {
      return;
    }
    if (modifier && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? store.redo() : store.undo(); return; }
    if (modifier && event.key.toLowerCase() === 'y') { event.preventDefault(); store.redo(); return; }
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); $('.button-danger', inspector)?.click(); return; }
    if (event.key === '/') { event.preventDefault(); searchInput.focus(); searchInput.select(); return; }
    if (event.key.toLowerCase() === 'f') { event.preventDefault(); fit(); return; }
  });
  document.addEventListener('pointerup', finishConnection);
}

canvasWrap.addEventListener('pointerdown', (event) => {
  const sobreNodo = event.target.closest('.node-card');
  // Con el dedo sí se puede paneo y pellizco aunque el dedo arranque sobre un
  // nodo; con ratón el nodo manda y el arrastre se queda en la tarjeta.
  if (sobreNodo && event.pointerType !== 'touch') return;
  if (event.target.closest('.minimap, button, input, a')) return;
  punteros.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (punteros.size >= 2) { iniciarPellizco(); return; }
  state.panning = { startX: event.clientX, startY: event.clientY, originX: state.panX, originY: state.panY, pointerId: event.pointerId };
  try { canvasWrap.setPointerCapture?.(event.pointerId); } catch { /* el puntero ya no está activo */ }
});
canvasWrap.addEventListener('pointermove', (event) => {
  if (punteros.has(event.pointerId)) punteros.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pellizco) { actualizarPellizco(); return; }
  if (!state.panning) return;
  state.panX = state.panning.originX + event.clientX - state.panning.startX;
  state.panY = state.panning.originY + event.clientY - state.panning.startY;
  setTransform();
});
canvasWrap.addEventListener('pointerup', (event) => {
  punteros.delete(event.pointerId);
  if (punteros.size < 2) pellizco = null;
  if (!punteros.size) state.panning = null;
});
canvasWrap.addEventListener('pointercancel', (event) => {
  punteros.delete(event.pointerId);
  if (punteros.size < 2) pellizco = null;
  state.panning = null;
});
canvasWrap.addEventListener('wheel', (event) => { event.preventDefault(); mutateZoom(event.deltaY > 0 ? -0.04 : 0.04); }, { passive: false });

store.subscribe((snapshot) => {
  state.graph = snapshot.graph;
  if (state.selectedId && !nodeById(state.selectedId)) {
    state.selectedId = null;
    state.selectedIds = new Set();
    closeInspector();
  }
  render();
  if (!state.formDirty) renderInspector();
});

window.addEventListener('beforeunload', (event) => {
  if (!store.getStatus().dirty && !state.formDirty) return;
  event.preventDefault();
  event.returnValue = '';
});

state.selectedIds = new Set();
bindActions();
render();
renderInspector();
scheduleFit();
window.addEventListener('resize', scheduleFit);

function applyHashRoute() {
  const hash = String(location.hash || '');
  // Las cuatro rutas que el enrutador entiende **viven en la tabla del
  // núcleo puro** (`src/core/rr-tree.mjs`): aquí ya no hay regex escritas a
  // mano (fase 2 · ítem 74).
  const emparejada = RUTAS_SOPORTADAS
    .map((ruta) => ({ ruta, coincidencia: ruta.patron.exec(hash) }))
    .find((item) => item.coincidencia);
  if (!emparejada) {
    bpmnView.ocultar();
    datosView.ocultar();
    showFlujoView(false);
    return;
  }
  const id = emparejada.coincidencia[1] ? decodeURIComponent(emparejada.coincidencia[1]) : '';
  if (emparejada.ruta.nombre === 'datos') {
    showFlujoView(false);
    bpmnView.ocultar();
    datosView.mostrar();
    return;
  }
  if (emparejada.ruta.nombre === 'bpmn') {
    showFlujoView(false);
    bpmnView.mostrar(id);
    return;
  }
  if (emparejada.ruta.nombre === 'flujo') {
    navigateToFlujo(id);
    return;
  }
  if (emparejada.ruta.nombre === 'proceso') {
    showFlujoView(false);
    if (nodeById(id)) {
      selectNode(id);
    }
  }
}
window.addEventListener('hashchange', applyHashRoute);
applyHashRoute();
