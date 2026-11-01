import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { DEFAULT_GRAPH } from './default-graph.mjs';
import { DIRECTUS_GRAPH } from './directus-graph.mjs';
import {
  DOCUMENTED_STATUS,
  FALLBACK_STATUS,
  applyLocalData,
  botDefinitions,
  createRRGraph,
  getInternalTreeCopy,
  processRows,
} from './rr-tree.mjs';

const graph = createRRGraph();
const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));

test('la vista corrige solo la copia heredada sin alterar textos personalizados ni snapshots', () => {
  assert.equal(getInternalTreeCopy('Mapa público de líneas, etapas, procesos, proyectos y bots responsables.'), nodeById.get('rr-labs').desc);
  assert.equal(getInternalTreeCopy('Nodo público'), 'Nodo interno');
  assert.equal(getInternalTreeCopy('Añade aquí el alcance público.'), 'Añade aquí el alcance interno.');
  assert.equal(getInternalTreeCopy('Proyecto del sector público'), 'Proyecto del sector público');
  assert.equal(getInternalTreeCopy(undefined), undefined);
});

test('la raíz y todos los textos de las fichas describen un mapa interno', () => {
  assert.equal(nodeById.get('rr-labs').desc, 'Mapa interno de líneas, etapas, procesos, proyectos y bots responsables.');
  for (const node of graph.nodes) {
    for (const field of ['title', 'desc', 'status', 'notes']) {
      assert.doesNotMatch(node[field] ?? '', /\bp[uú]blic[oa]s?\b/i, `${node.id}.${field}`);
    }
  }
});

const expectedBotTitles = [
  'Bot Pingui',
  'Bot secre',
  'Bot Fin',
  'Bot Atlas',
  'Botardo',
  'Bot Captación',
  'Bot Ropa SaaS',
  'Bot Resto SaaS',
  'Bot Creadores',
  'Bot Marca RR',
  'Bot Atención familiar',
  'Hermes Agent (WhatsApp y NEXORA)',
  'Bot Buen Puente',
  'Bot Media Manager',
  'Bot Gains',
  'Bot Becas y Exposición',
  'Bot Asesor',
  'Bot El Crítico',
];

test('crea nodos únicos, aristas válidas y etapas por línea', () => {
  assert.ok(graph.nodes.length > processRows.length);
  assert.equal(new Set(graph.nodes.map((node) => node.id)).size, graph.nodes.length);
  for (const edge of graph.edges) {
    assert.notEqual(edge.source, edge.target);
    assert.ok(nodeById.has(edge.source), `origen inexistente: ${edge.source}`);
    assert.ok(nodeById.has(edge.target), `destino inexistente: ${edge.target}`);
  }
  for (const row of processRows) {
    const processNode = nodeById.get(`process-${row[0].toLowerCase()}`);
    assert.ok(processNode, `falta el proceso ${row[0]}`);
    assert.equal(processNode.lineId, row[2]);
    assert.equal(processNode.stage, row[3]);
  }
  assert.ok(nodeById.has('stage-ropa-captacion'));
  assert.ok(nodeById.has('stage-restaurantes-captacion'));
  assert.notEqual(nodeById.get('stage-ropa-captacion').id, nodeById.get('stage-restaurantes-captacion').id);
});

test('incluye cada bot enumerado como nodo individual', () => {
  assert.equal(botDefinitions.length, expectedBotTitles.length);
  for (const title of expectedBotTitles) {
    const matches = graph.nodes.filter((node) => node.type === 'bot' && node.title === title);
    assert.equal(matches.length, 1, `bot duplicado o ausente: ${title}`);
  }
});

test('cada enlace cruzado tiene fuente y evidencia por arista', () => {
  const allowedSources = new Set([
    'atlas_mapa/inventario_v0.md',
    'atlas_mapa/insumos/bots_1209.md',
    'atlas_mapa/insumos/bots_1210.md',
  ]);
  const crossEdges = graph.edges.filter((edge) => edge.kind === 'cross');
  assert.ok(crossEdges.length >= 10);
  for (const edge of crossEdges) {
    assert.equal(nodeById.get(edge.source).type, 'bot');
    assert.equal(nodeById.get(edge.target).type, 'process');
    assert.ok(allowedSources.has(edge.evidence?.source));
    assert.match(edge.evidence?.detail ?? '', /.+/);
  }
});

test('los bots sin evidencia de proceso no inventan enlaces y declaran su fuente', () => {
  const crossSources = new Set(graph.edges.filter((edge) => edge.kind === 'cross').map((edge) => edge.source));
  for (const bot of graph.nodes.filter((node) => node.type === 'bot')) {
    assert.ok(bot.role && bot.role.length > 10, `el bot ${bot.id} no declara rol`);
    assert.ok(bot.source && bot.source.length > 10, `el bot ${bot.id} no declara fuente`);
    if (!crossSources.has(bot.id)) {
      assert.ok(
        [FALLBACK_STATUS, DOCUMENTED_STATUS].includes(bot.status),
        `estado inesperado en ${bot.id}: ${bot.status}`,
      );
      assert.equal(graph.edges.filter((edge) => edge.source === bot.id || edge.target === bot.id).length, 0, 'Un bot sin fuente de proceso no debe tener enlaces inventados');
    }
  }
  assert.equal(nodeById.get('bot-atencion-familiar').status, DOCUMENTED_STATUS);
  assert.equal(nodeById.get('bot-atencion-familiar').desc.includes('aislado'), true);
  assert.equal(nodeById.get('bot-el-critico').status, FALLBACK_STATUS);
  assert.equal(nodeById.get('bot-asesor').status, FALLBACK_STATUS);
  assert.equal(nodeById.get('bot-bot-creadores').status, DOCUMENTED_STATUS);
  assert.equal(nodeById.get('bot-media-manager').status, FALLBACK_STATUS);
  assert.equal(nodeById.get('bot-hermes-nexora').status, 'Responsable con fuente');
});

test('carga los clientes de la fuente local solo cuando existen y sin tocar el grafo público', () => {
  const withClients = createRRGraph({
    v3: { clientes: [{ id: 'cliente-ejemplo', nombre: 'Cliente de prueba local', area: 'clientes' }] },
  });
  const hub = withClients.nodes.find((node) => node.id === 'clients-rr');
  assert.ok(hub, 'falta el nodo de clientes locales');
  assert.equal(hub.status, '1 clientes');
  const client = withClients.nodes.find((node) => node.id === 'local-client-cliente-ejemplo');
  assert.equal(client.title, 'Cliente de prueba local');
  assert.equal(client.localOnly, true);
  assert.ok(withClients.edges.some((edge) => edge.source === 'clients-rr' && edge.target === client.id));
  assert.equal(graph.nodes.some((node) => node.type === 'client' && node.localOnly), false);
  assert.equal(createRRGraph({ v3: { clientes: [] } }).nodes.some((node) => node.id === 'clients-rr'), false);
});

test('mantiene clientes y proyectos genéricos en los datos públicos', () => {
  const publicEntities = graph.nodes.filter((node) => ['client', 'project'].includes(node.type));
  assert.ok(publicEntities.length >= 7);
  for (const node of publicEntities) {
    assert.match(node.title, /genéric/i);
    assert.doesNotMatch(node.desc, /nombre real|dato real/i);
  }

  for (const node of DIRECTUS_GRAPH.data) {
    assert.match(node.title, /genéric/i);
    assert.equal(node.owner, 'Rol genérico');
  }
  // El catálogo de main reemplazó el fixture de ejemplo: se conserva el contrato
  // de anonimato (sin personas reales, correos ni identificadores) sobre esos títulos.
  for (const node of DEFAULT_GRAPH.data) {
    assert.ok(node.title.trim().length > 2, node.title);
    assert.doesNotMatch(node.title, /@|\b(Sr|Sra|Dr|Dra)\.|\d{5,}/i, node.title);
    assert.doesNotMatch(node.desc, /nombre real|dato real/i, node.title);
  }
});

test('aplica datos locales de forma inmutable y solo a nodos existentes', () => {
  const before = structuredClone(graph);
  const target = graph.nodes.find((node) => node.id === 'client-ropa');
  const result = applyLocalData(graph, {
    nodes: {
      'client-ropa': {
        title: 'Cliente privado de ejemplo',
        desc: 'Descripción privada de ejemplo',
        owner: 'Rol privado de ejemplo',
        kpi: 'KPI privado de ejemplo',
        x: 9999,
        type: 'root',
        id: 'otro-id',
      },
      'unknown-node': { title: 'No debe aparecer' },
    },
  });

  assert.notStrictEqual(result, graph);
  assert.deepEqual(graph, before);
  assert.equal(result.nodes.length, graph.nodes.length);
  assert.equal(result.edges.length, graph.edges.length);
  const updated = result.nodes.find((node) => node.id === 'client-ropa');
  assert.equal(updated.title, 'Cliente privado de ejemplo');
  assert.equal(updated.desc, 'Descripción privada de ejemplo');
  assert.equal(updated.owner, 'Rol privado de ejemplo');
  assert.equal(updated.kpi, 'KPI privado de ejemplo');
  assert.equal(updated.x, target.x);
  assert.equal(updated.type, target.type);
  assert.equal(result.nodes.some((node) => node.id === 'unknown-node'), false);
  assert.notStrictEqual(result.nodes, graph.nodes);
  assert.notStrictEqual(result.edges, graph.edges);
});

test('la carga inicial integra el overlay local sin cambiar el grafo público', () => {
  const publicGraph = createRRGraph();
  const localGraph = createRRGraph({ nodes: { 'client-ropa': { title: 'Cliente local de ejemplo' } } });
  assert.equal(localGraph.nodes.find((node) => node.id === 'client-ropa').title, 'Cliente local de ejemplo');
  assert.match(publicGraph.nodes.find((node) => node.id === 'client-ropa').title, /genérico/);
  assert.deepEqual(localGraph.edges, publicGraph.edges);
});

test('el fixture documental público también usa etiquetas y rutas genéricas', async () => {
  const fixture = JSON.parse(await readFile(new URL('../../public/grafo/grafo.json', import.meta.url), 'utf8'));
  assert.ok(fixture.docs.length > 0);
  assert.ok(fixture.docs.every((doc) => /^Documento genérico \d+$/.test(doc.title)), 'El fixture público no debe contener títulos privados');
  assert.ok(fixture.docs.every((doc) => doc.owner === 'Rol genérico' && doc.obsidian === '' && doc.headings.length === 0));
  for (const [source, target] of fixture.edges) {
    assert.ok(source >= 0 && source < fixture.docs.length);
    assert.ok(target >= 0 && target < fixture.docs.length);
  }
});

test('acepta lista de sobreescrituras y no toca la geometría', () => {
  const target = graph.nodes.find((node) => node.id === 'process-ro-1');
  const result = applyLocalData(graph, {
    nodes: [{ id: target.id, status: 'Estado privado de ejemplo', y: -50 }],
  });
  assert.equal(result.nodes.find((node) => node.id === target.id).status, 'Estado privado de ejemplo');
  assert.equal(result.nodes.find((node) => node.id === target.id).y, target.y);
});
