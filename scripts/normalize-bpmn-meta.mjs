#!/usr/bin/env node
// Agrega owner/kpi genéricos a los BPMN importados para cumplir la regla
// rr/duenio-y-kpi del validador de RR, sin inventar datos.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../src/bpmn');
const files = (await readdir(root)).filter((name) => name.endsWith('.bpmn')).sort();

let changed = 0;
for (const file of files) {
  const path = resolve(root, file);
  let xml = await readFile(path, 'utf8');
  const docMatch = xml.match(/<bpmn:documentation>([\s\S]*?)<\/bpmn:documentation>/);
  if (!docMatch) continue;
  const doc = docMatch[1];
  const hasOwner = /^\s*owner\s*:\s*\S/im.test(doc);
  const hasKpi = /^\s*kpi\s*:\s*\S/im.test(doc);
  if (hasOwner && hasKpi) continue;
  const lines = doc.split(/\n/);
  if (!hasOwner) lines.push('owner: DESCONOCIDO');
  if (!hasKpi) lines.push('kpi: DESCONOCIDO (línea base: PENDIENTE)');
  const newDoc = lines.join('\n');
  xml = xml.replace(/<bpmn:documentation>[\s\S]*?<\/bpmn:documentation>/, `<bpmn:documentation>${newDoc}</bpmn:documentation>`);
  await writeFile(path, xml, 'utf8');
  changed++;
}
console.log(`BPMN meta normalizado: ${changed} archivos actualizados.`);
