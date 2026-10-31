/**
 * Dominio de procesos BPMN. No importa bpmn-js: el XML se trata como texto
 * y la persistencia usa una clave distinta a la del mapa.
 */
export const PROCESS_STORAGE_KEY = 'rr-atlas-processes-v1';
export const UNKNOWN = 'DESCONOCIDO';
export const PROCESS_STATES = Object.freeze(['borrador', 'por_validar', 'validado', 'obsoleto']);
export const RR_SYMBOLS = Object.freeze(['sobre', 'reloj', 'rayo', 'lista', 'candado']);

const AREAS = Object.freeze({
  ventas: 'Ventas',
  alianzas: 'Alianzas',
  clientes: 'Clientes',
  finanzas: 'Finanzas',
  ia: 'IA',
  produccion: 'Producción',
  legal: 'Legal',
  desarrollo: 'Desarrollo',
  soporte: 'Soporte',
  gobierno: 'Gobierno',
  informacion: 'Información',
});

const SENSITIVE = Object.freeze([
  { re: /\$\s*\d/, kind: 'monto' },
  { re: /\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b/, kind: 'monto' },
  { re: /\b\d+\s*(?:cop|usd|pesos)\b/i, kind: 'monto' },
  { re: /\b(?:c[eé]dula|nit|cuenta(?:\s+bancaria)?)\b[^.\n]{0,24}\d{5,}/i, kind: 'documento o cuenta' },
  { re: /\b(?:sk-|sk_live|ghp_|xox[baprs]-|AKIA)[A-Za-z0-9]/, kind: 'token' },
]);

export function decodeXml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const FLOW_NODE_TYPES = Object.freeze(new Set([
  'startEvent',
  'endEvent',
  'task',
  'exclusiveGateway',
  'intermediateCatchEvent',
  'intermediateThrowEvent',
]));

const V3_NODE_TYPES = Object.freeze({
  evento_inicio: 'startEvent',
  evento_fin: 'endEvent',
  tarea: 'task',
  compuerta: 'exclusiveGateway',
  evento_intermedio: 'intermediateCatchEvent',
  evento_intermedio_lanza: 'intermediateThrowEvent',
  dato: 'dataObjectReference',
});

const xmlId = (value, fallback = 'item') => {
  const normalized = String(value ?? fallback)
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '_');
  const clean = normalized.replace(/^[-.]+/, '') || fallback;
  return /^[A-Za-z_]/.test(clean) ? clean : `id_${clean}`;
};

const finiteNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : null;

const nodeTypeFromV3 = (node) => V3_NODE_TYPES[node?.tipo] || 'task';

const isFlowNode = (node) => FLOW_NODE_TYPES.has(node?.bpmnType);

/**
 * Convierte la estructura privada de flujos-v3 a un documento BPMN 2.0 que
 * bpmn-js puede importar y volver a exportar. Las conexiones entre elementos
 * de flujo son sequenceFlow; las conexiones de datos se conservan como
 * association para no crear un sequenceFlow inválido desde un data object.
 */
export function flowToBpmnXml(flujo = {}) {
  const source = flujo && typeof flujo === 'object' ? flujo : {};
  const rawNodes = Array.isArray(source.nodos) ? source.nodos : [];
  const rawConnections = Array.isArray(source.conexiones) ? source.conexiones : [];
  const processId = `Process_${xmlId(source.id || source.titulo || 'flujo')}`;
  const title = String(source.titulo || source.id || 'Nuevo flujo').trim() || 'Nuevo flujo';
  const laneNames = [];
  const addLaneName = (value) => {
    const name = String(value ?? '').trim() || 'General';
    if (!laneNames.includes(name)) laneNames.push(name);
    return name;
  };
  (Array.isArray(source.lanes) ? source.lanes : []).forEach(addLaneName);
  rawNodes.forEach((node) => addLaneName(node?.carril));
  if (!laneNames.length) laneNames.push('General');

  const usedIds = new Set();
  const nodeRecords = rawNodes.map((node, index) => {
    const base = `FlowNode_${xmlId(node?.id || `nodo_${index + 1}`)}`;
    let id = base;
    let suffix = 2;
    while (usedIds.has(id)) id = `${base}_${suffix++}`;
    usedIds.add(id);
    const bpmnType = nodeTypeFromV3(node);
    const lane = addLaneName(node?.carril);
    return {
      raw: node,
      rawId: String(node?.id ?? `nodo_${index + 1}`),
      id,
      bpmnType,
      name: String(node?.nombre ?? node?.id ?? `Nodo ${index + 1}`),
      lane,
      x: finiteNumber(node?.x),
      y: finiteNumber(node?.y),
    };
  });
  const nodesByRawId = new Map(nodeRecords.map((record) => [record.rawId, record]));
  const laneIndex = new Map(laneNames.map((name, index) => [name, index]));
  const nodePositions = new Map();
  const laneRecords = laneNames.map((name, index) => ({
    name,
    id: `Lane_${xmlId(name)}_${index + 1}`,
    y: 80 + index * 180,
  }));
  for (const lane of laneRecords) {
    const inLane = nodeRecords.filter((record) => record.lane === lane.name);
    inLane.forEach((record, index) => {
      const width = record.bpmnType === 'task' ? 120 : record.bpmnType === 'exclusiveGateway' ? 50 : 36;
      const height = record.bpmnType === 'task' ? 80 : record.bpmnType === 'dataObjectReference' ? 50 : 36;
      const x = record.x ?? 180 + index * 190;
      const y = record.y ?? lane.y + Math.max(20, (180 - height) / 2);
      nodePositions.set(record.id, { x, y, width, height });
    });
  }

  const flowConnections = [];
  const incoming = new Map(nodeRecords.map((record) => [record.id, []]));
  const outgoing = new Map(nodeRecords.map((record) => [record.id, []]));
  rawConnections.forEach((connection, index) => {
    const sourceNode = nodesByRawId.get(String(connection?.a ?? ''));
    const targetNode = nodesByRawId.get(String(connection?.b ?? ''));
    if (!sourceNode || !targetNode || sourceNode.id === targetNode.id) return;
    const sourceIsFlowNode = isFlowNode(sourceNode);
    const targetIsFlowNode = isFlowNode(targetNode);
    const kind = connection?.tipo === 'mensaje' || !sourceIsFlowNode || !targetIsFlowNode ? 'association' : 'sequenceFlow';
    const id = `${kind === 'sequenceFlow' ? 'Flow' : 'Association'}_${xmlId(sourceNode.rawId)}_${xmlId(targetNode.rawId)}_${index + 1}`;
    const record = {
      id,
      kind,
      source: sourceNode,
      target: targetNode,
      name: String(connection?.etiqueta ?? ''),
    };
    flowConnections.push(record);
    if (kind === 'sequenceFlow') {
      outgoing.get(sourceNode.id).push(record.id);
      incoming.get(targetNode.id).push(record.id);
    }
  });

  const bounds = new Map([...nodePositions].map(([id, position]) => [id, position]));
  const maxRight = Math.max(1200, ...[...bounds.values()].map((position) => position.x + position.width + 180));
  const processHeight = 80 + laneRecords.length * 180;
  const laneXml = laneRecords.map((lane) => {
    const refs = nodeRecords.filter((record) => record.lane === lane.name && isFlowNode(record)).map((record) => `        <bpmn:flowNodeRef>${record.id}</bpmn:flowNodeRef>`).join('\n');
    return `      <bpmn:lane id="${lane.id}" name="${escapeXml(lane.name)}">${refs ? `\n${refs}\n` : ''}      </bpmn:lane>`;
  }).join('\n');

  const nodeXml = nodeRecords.map((record) => {
    const attrs = `id="${record.id}" name="${escapeXml(record.name)}"`;
    const refs = isFlowNode(record)
      ? [
          ...incoming.get(record.id).map((id) => `      <bpmn:incoming>${id}</bpmn:incoming>`),
          ...outgoing.get(record.id).map((id) => `      <bpmn:outgoing>${id}</bpmn:outgoing>`),
        ].join('\n')
      : '';
    if (record.bpmnType === 'dataObjectReference') {
      const dataId = `${record.id}_data`;
      return `    <bpmn:dataObject id="${dataId}" name="${escapeXml(record.name)}"/>\n    <bpmn:dataObjectReference ${attrs} dataObjectRef="${dataId}"/>`;
    }
    return refs ? `    <bpmn:${record.bpmnType} ${attrs}>\n${refs}\n    </bpmn:${record.bpmnType}>` : `    <bpmn:${record.bpmnType} ${attrs}/>`;
  }).join('\n');

  const connectionXml = flowConnections.map((connection) => {
    const attrs = `id="${connection.id}" sourceRef="${connection.source.id}" targetRef="${connection.target.id}"${connection.name ? ` name="${escapeXml(connection.name)}"` : ''}`;
    return `    <bpmn:${connection.kind} ${attrs}/>`;
  }).join('\n');

  const diLaneXml = laneRecords.map((lane) => `      <bpmndi:BPMNShape id="${lane.id}_di" bpmnElement="${lane.id}" isHorizontal="true">\n        <dc:Bounds x="40" y="${lane.y}" width="${maxRight}" height="180"/>\n      </bpmndi:BPMNShape>`).join('\n');
  const diNodeXml = nodeRecords.map((record) => {
    const position = bounds.get(record.id);
    const label = record.name ? `\n        <bpmndi:BPMNLabel><dc:Bounds x="${position.x}" y="${position.y + position.height + 4}" width="${Math.max(60, position.width)}" height="28"/></bpmndi:BPMNLabel>` : '';
    return `      <bpmndi:BPMNShape id="${record.id}_di" bpmnElement="${record.id}">\n        <dc:Bounds x="${position.x}" y="${position.y}" width="${position.width}" height="${position.height}"/>${label}\n      </bpmndi:BPMNShape>`;
  }).join('\n');
  const diConnectionXml = flowConnections.map((connection) => {
    const source = bounds.get(connection.source.id);
    const target = bounds.get(connection.target.id);
    const sourceX = target.x >= source.x ? source.x + source.width : source.x;
    const targetX = target.x >= source.x ? target.x : target.x + target.width;
    const sourceY = source.y + source.height / 2;
    const targetY = target.y + target.height / 2;
    const middleX = Math.round((sourceX + targetX) / 2);
    const points = Math.abs(sourceY - targetY) < 2
      ? [[sourceX, sourceY], [targetX, targetY]]
      : [[sourceX, sourceY], [middleX, sourceY], [middleX, targetY], [targetX, targetY]];
    return `      <bpmndi:BPMNEdge id="${connection.id}_di" bpmnElement="${connection.id}">\n${points.map(([x, y]) => `        <di:waypoint x="${x}" y="${y}"/>`).join('\n')}\n      </bpmndi:BPMNEdge>`;
  }).join('\n');

  const documentation = `${title}\nÁrea: ${String(source.area_nombre || source.area || 'DESCONOCIDO')}\nResultado: ${String(source.produce || 'DESCONOCIDO')}\nFuente: flujos-v3.local.json`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:rr="http://rraliados.com/schema/bpmn/rr" id="Definitions_${xmlId(source.id || 'flujo')}" targetNamespace="https://rraliados.co/bpmn" exporter="RR Aliados · Atlas operativo" exporterVersion="4.2">
  <bpmn:process id="${processId}" name="${escapeXml(title)}" isExecutable="false">
    <bpmn:extensionElements><rr:meta area="${escapeXml(source.area_nombre || source.area || 'DESCONOCIDO')}"/></bpmn:extensionElements>
    <bpmn:documentation>${escapeXml(documentation)}</bpmn:documentation>
    <bpmn:laneSet id="LaneSet_${processId}">
${laneXml}
    </bpmn:laneSet>
${nodeXml}
${connectionXml}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_${processId}">
    <bpmndi:BPMNPlane id="BPMNPlane_${processId}" bpmnElement="${processId}">
${diLaneXml}
${diNodeXml}
${diConnectionXml}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

export function presentSource(value) {
  const clean = presentValue(value);
  if (clean === UNKNOWN || /[\\/]|\.(json|bpmn|md)\b/i.test(clean)) return 'Ejemplo anonimizado';
  return clean;
}

export function purposeFromDocumentation(text) {
  const lines = String(text || '').split(/\n/).map((line) => line.trim()).filter(Boolean);
  const purpose = lines.find((line, index) => index > 0 && !/^(dueño|dueno|owner|kpi|fuente|línea base|linea base)\b/i.test(line));
  return (purpose || '').replace(/\s*·\s*corte\s+\d{4}-\d{2}-\d{2}.*/i, '').trim();
}

export function listLanes(xml) {
  const lanes = [];
  for (const match of String(xml || '').matchAll(/<bpmn:lane\b([^>]*)>/g)) {
    const name = attr(match[1], 'name');
    if (name) lanes.push(name);
  }
  return lanes;
}

export function presentValue(value) {
  const clean = String(value ?? '').trim();
  if (!clean || /^desconocido\b/i.test(clean)) return UNKNOWN;
  return clean;
}

export function areaFromFile(file) {
  const key = String(file).split('_')[0].replace(/\.bpmn$/, '');
  return { key, label: AREAS[key] || key };
}

function field(text, labels) {
  for (const label of labels) {
    const match = text.match(new RegExp(`(?:^|\\n)\\s*${label}\\s*:\\s*([^\\n]+)`, 'i'));
    if (match) return decodeXml(match[1].trim());
  }
  return '';
}

function attr(source, name) {
  if (!source) return '';
  const match = source.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? decodeXml(match[1]) : '';
}

export function parseProcessMeta(xml) {
  const source = String(xml ?? '');
  const open = source.match(/<bpmn:process\b([^>]*)>/);
  const block = source.match(/<bpmn:process\b[^>]*>([\s\S]*?)<\/bpmn:process>/);
  const body = block?.[1] ?? '';
  const documentation = decodeXml((body.match(/<bpmn:documentation>([\s\S]*?)<\/bpmn:documentation>/) ?? [])[1] ?? '').trim();
  const metaTag = (body.match(/<rr:meta\b([^>]*)\/?>/) ?? [])[1] ?? '';
  const corte = (documentation.match(/corte\s+(\d{4}-\d{2}-\d{2})/i) ?? [])[1] ?? '';
  const owner = attr(metaTag, 'owner') || field(documentation, ['Dueño del proceso', 'Dueno del proceso', 'Owner']);
  const kpi = attr(metaTag, 'kpi') || field(documentation, ['KPI']);
  const estado = attr(metaTag, 'estado');
  return {
    title: attr(open?.[1], 'name') || '',
    documentation,
    owner: presentValue(owner),
    ownerDetail: owner.trim(),
    kpi: presentValue(kpi),
    kpiDetail: kpi.trim(),
    lineaBase: presentValue(attr(metaTag, 'lineaBase') || field(documentation, ['Linea base', 'Línea base'])),
    estado: PROCESS_STATES.includes(estado) ? estado : '',
    revisadoPor: presentValue(attr(metaTag, 'revisadoPor')),
    fechaCorte: presentValue(attr(metaTag, 'fechaCorte') || corte),
    fuente: presentValue(field(documentation, ['Fuente'])),
  };
}

export function describeSeed(file, xml) {
  const meta = parseProcessMeta(xml);
  const area = areaFromFile(file);
  return {
    id: file.replace(/\.bpmn$/, ''),
    file,
    title: meta.title || file,
    area: area.label,
    areaKey: area.key,
    estado: meta.estado || 'por_validar',
    meta,
    source: 'semilla',
    revision: 1,
  };
}

export function listSteps(xml) {
  const steps = [];
  const re = /<bpmn:(startEvent|endEvent|task|userTask|serviceTask|manualTask|scriptTask|businessRuleTask|sendTask|receiveTask|exclusiveGateway|parallelGateway|inclusiveGateway|intermediateCatchEvent|intermediateThrowEvent)\b([^>]*?)(?:\/>|>)/g;
  for (const match of String(xml ?? '').matchAll(re)) {
    const name = attr(match[2], 'name');
    if (name) steps.push({ type: match[1], name });
  }
  return steps;
}

export function findSensitive(text) {
  const hits = [];
  const source = String(text ?? '');
  for (const pattern of SENSITIVE) {
    if (pattern.re.test(source)) hits.push(pattern.kind);
  }
  return hits;
}

export function createNewProcessXml({ name = 'Nuevo proceso', owner = UNKNOWN, kpi = UNKNOWN } = {}) {
  const title = escapeXml((name || 'Nuevo proceso').trim() || 'Nuevo proceso');
  const ownerValue = escapeXml(presentValue(owner));
  const kpiValue = escapeXml(presentValue(kpi));
  const id = `proc_${Date.now().toString(36)}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:rr="http://rraliados.com/schema/bpmn/rr" id="def_${id}" targetNamespace="https://rraliados.co/bpmn" exporter="RR Aliados · Atlas operativo" exporterVersion="4.1">
  <bpmn:collaboration id="collab_${id}">
    <bpmn:participant id="part_${id}" name="${title}" processRef="${id}"/>
  </bpmn:collaboration>
  <bpmn:process id="${id}" name="${title}" isExecutable="false">
    <bpmn:extensionElements>
      <rr:meta owner="${ownerValue}" kpi="${kpiValue}" lineaBase="DESCONOCIDO" estado="borrador" revisadoPor="DESCONOCIDO" fechaCorte="DESCONOCIDO"/>
    </bpmn:extensionElements>
    <bpmn:documentation>${title}
Dueno del proceso: ${ownerValue}
KPI: ${kpiValue}
Fuente: plantilla Nuevo proceso</bpmn:documentation>
    <bpmn:laneSet id="lanes_${id}">
      <bpmn:lane id="lane_a_${id}" name="Comercial">
        <bpmn:flowNodeRef>start_${id}</bpmn:flowNodeRef>
      </bpmn:lane>
      <bpmn:lane id="lane_b_${id}" name="Dirección">
        <bpmn:flowNodeRef>end_${id}</bpmn:flowNodeRef>
      </bpmn:lane>
    </bpmn:laneSet>
    <bpmn:startEvent id="start_${id}" name="entra">
      <bpmn:outgoing>flow_${id}</bpmn:outgoing>
    </bpmn:startEvent>
    <bpmn:sequenceFlow id="flow_${id}" sourceRef="start_${id}" targetRef="end_${id}"/>
    <bpmn:endEvent id="end_${id}" name="cierra">
      <bpmn:incoming>flow_${id}</bpmn:incoming>
    </bpmn:endEvent>
  </bpmn:process>
  <bpmndi:BPMNDiagram id="diag_${id}">
    <bpmndi:BPMNPlane id="plane_${id}" bpmnElement="collab_${id}">
      <bpmndi:BPMNShape id="part_${id}_di" bpmnElement="part_${id}" isHorizontal="true">
        <dc:Bounds x="120" y="80" width="640" height="320"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="lane_a_${id}_di" bpmnElement="lane_a_${id}" isHorizontal="true">
        <dc:Bounds x="150" y="80" width="610" height="160"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="lane_b_${id}_di" bpmnElement="lane_b_${id}" isHorizontal="true">
        <dc:Bounds x="150" y="240" width="610" height="160"/>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="start_${id}_di" bpmnElement="start_${id}">
        <dc:Bounds x="232" y="142" width="36" height="36"/>
        <bpmndi:BPMNLabel><dc:Bounds x="230" y="185" width="40" height="14"/></bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="end_${id}_di" bpmnElement="end_${id}">
        <dc:Bounds x="612" y="302" width="36" height="36"/>
        <bpmndi:BPMNLabel><dc:Bounds x="608" y="345" width="44" height="14"/></bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="flow_${id}_di" bpmnElement="flow_${id}">
        <di:waypoint x="268" y="160"/>
        <di:waypoint x="430" y="160"/>
        <di:waypoint x="430" y="320"/>
        <di:waypoint x="612" y="320"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

export function normalizeStoredProcess(input) {
  const source = input && typeof input === 'object' ? input : {};
  const estado = PROCESS_STATES.includes(source.estado) ? source.estado : 'borrador';
  const meta = source.meta && typeof source.meta === 'object' ? source.meta : {};
  return {
    id: String(source.id || `local_${Date.now().toString(36)}`),
    title: String(source.title || 'Nuevo proceso'),
    area: String(source.area || 'Local'),
    areaKey: String(source.areaKey || 'local'),
    xml: String(source.xml || ''),
    estado,
    source: source.source === 'semilla' ? 'semilla' : 'local',
    revision: Number.isFinite(source.revision) ? source.revision : 1,
    file: source.file ? String(source.file) : '',
    meta: {
      title: String(meta.title || source.title || ''),
      documentation: String(meta.documentation || ''),
      owner: presentValue(meta.owner),
      ownerDetail: String(meta.ownerDetail || ''),
      kpi: presentValue(meta.kpi),
      kpiDetail: String(meta.kpiDetail || ''),
      lineaBase: presentValue(meta.lineaBase),
      estado,
      revisadoPor: presentValue(meta.revisadoPor),
      fechaCorte: presentValue(meta.fechaCorte),
      fuente: presentValue(meta.fuente),
    },
  };
}

export function createLocalProcessRepository(storage, key = PROCESS_STORAGE_KEY) {
  return {
    load() {
      try {
        const raw = storage.getItem(key);
        if (!raw) return { schemaVersion: 1, processes: [] };
        const parsed = JSON.parse(raw);
        const processes = Array.isArray(parsed?.processes) ? parsed.processes.map(normalizeStoredProcess) : [];
        return { schemaVersion: 1, processes };
      } catch {
        return { schemaVersion: 1, processes: [] };
      }
    },
    save(document) {
      const processes = Array.isArray(document?.processes) ? document.processes.map(normalizeStoredProcess) : [];
      storage.setItem(key, JSON.stringify({ schemaVersion: 1, processes }));
    },
  };
}
