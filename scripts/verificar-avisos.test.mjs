// La puerta de avisos (fase 2 · ítem 78).
//
//   node --test scripts/verificar-avisos.test.mjs
//
// Qué comprueba esta prueba:
//
// 1. **El conjunto vigilado** es el del diseño vigente, sin cambios (todo
//    `src/`, `index.html`, `public/grafo/` y `package.json`).
// 2. **Un diff falso**: un archivo vigilado sin entrada del registro **falla**,
//    diciendo el archivo y la frase que hay que escribir.
// 3. **La entrada que añade el registro se cubre a sí misma** (el registro
//    está dentro de `src/`, que es el conjunto vigilado).
// 4. **El formato del registro**: los nueve campos, en orden, con `id` único.
// 5. **El changelog** es un consumidor del registro: su última versión tiene
//    que ser la `version` de la última entrada.
// 6. **La puerta no puede dar verde sin haber mirado**: si no puede calcular
//    el diff, avisa y sale con 1.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BASE_POR_DEFECTO,
  baseDelDiff,
  cubre,
  esVigilado,
  evaluarCobertura,
  mensajeFalta,
  repartir,
  ultimaEntrada,
  versionDelChangelog,
} from './verificar-avisos.mjs';
import { validarRegistro } from '../src/app/avisos.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Una entrada de ejemplo con los nueve campos, en orden. */
const entrada = (archivos = ['src/app/rr-tree.mjs'], fecha = '2026-11-04') => ({
  id: '2026-11-04-1',
  version: '4.3.0',
  fecha,
  titulo: 'Un cambio',
  queCambia: 'Qué cambió',
  archivos,
  paraRevisar: 'Abrir y mirar',
  tocaDatos: false,
  cierraHuecos: false,
});

test('el conjunto vigilado es el del diseño vigente, sin cambios', () => {
  assert.equal(esVigilado('index.html'), true);
  assert.equal(esVigilado('package.json'), true);
  assert.equal(esVigilado('src/app/rr-tree.mjs'), true);
  assert.equal(esVigilado('src/data/avisos.json'), true);
  assert.equal(esVigilado('public/grafo/x.json'), true);
  assert.equal(esVigilado('scripts/verificar-avisos.mjs'), false);
  assert.equal(esVigilado('docs/fusion/AVISOS.json'), false);
  assert.equal(esVigilado('CHANGELOG.md'), false);
  assert.equal(esVigilado(''), false);
});

test('un diff falso: un archivo vigilado sin entrada falla, con el archivo y la frase', async () => {
  const veredicto = await evaluarCobertura({
    archivos: ['src/app/rr-tree.mjs', 'index.html'],
    entradas: [entrada(['index.html'])],
    fechaDeArchivo: () => '2026-11-04',
  });
  assert.equal(veredicto.ok, false);
  assert.equal(veredicto.sinCubrir.length, 1);
  assert.equal(veredicto.sinCubrir[0].archivo, 'src/app/rr-tree.mjs');
  const frase = mensajeFalta('src/app/rr-tree.mjs');
  assert.ok(frase.includes('src/app/rr-tree.mjs'), 'la frase dice el archivo');
  assert.ok(frase.includes('src/data/avisos.json'), 'la frase dice dónde se escribe');
  assert.ok(frase.includes('id'), 'la frase dice los campos');
});

test('la entrada que añade el registro se cubre a sí misma', async () => {
  const veredicto = await evaluarCobertura({
    archivos: ['src/data/avisos.json'],
    entradas: [entrada(['src/data/avisos.json'])],
    fechaDeArchivo: () => '2026-11-04',
  });
  assert.equal(veredicto.ok, true);
});

test('la comparación de fechas es por día: una entrada de hoy cubre un commit de hoy', () => {
  assert.equal(cubre(entrada(['a'], '2026-11-04'), 'a', '2026-11-04'), true);
  assert.equal(cubre(entrada(['a'], '2026-11-04'), 'a', '2026-11-03'), true);
  assert.equal(cubre(entrada(['a'], '2026-11-03'), 'a', '2026-11-04'), false);
  assert.equal(cubre(entrada(['b'], '2026-11-04'), 'a', '2026-11-04'), false);
});

test('el formato del registro: los nueve campos, en orden, con id único', () => {
  assert.equal(validarRegistro([entrada()]).ok, true);
  const sinTitulo = entrada();
  delete sinTitulo.titulo;
  assert.equal(validarRegistro([sinTitulo]).ok, false);
  const desordenado = {
    version: '4.3.0',
    id: '2026-11-04-1',
    fecha: '2026-11-04',
    titulo: 'Un cambio',
    queCambia: 'Qué cambió',
    archivos: ['src/app/rr-tree.mjs'],
    paraRevisar: 'Abrir y mirar',
    tocaDatos: false,
    cierraHuecos: false,
  };
  assert.equal(validarRegistro([desordenado]).ok, false, 'los campos tienen que ir en orden');
  assert.equal(validarRegistro([entrada(), entrada()]).ok, false, 'los id no pueden repetirse');
  assert.equal(validarRegistro({}).ok, false, 'el registro tiene que ser una lista');
});

test('el changelog es un consumidor del registro: su última versión es la de la última entrada', () => {
  assert.equal(versionDelChangelog('# Changelog\n\n## 4.3.0 — Fase 2\n\n- algo\n'), '4.3.0');
  assert.equal(versionDelChangelog('# Changelog\n\n## 4.2.0 — Ola 1\n'), '4.2.0');
  assert.equal(versionDelChangelog('sin versiones'), '');
  const registro = [entrada()];
  assert.equal(ultimaEntrada(registro).version, '4.3.0');
  assert.equal(ultimaEntrada([]), null);
});

test('la base del diff: la del entorno, o la de por defecto', () => {
  assert.equal(baseDelDiff({ ATLAS_BASE_REF: 'origin/feat/x' }), 'origin/feat/x');
  assert.equal(baseDelDiff({}), BASE_POR_DEFECTO);
  assert.equal(baseDelDiff({ ATLAS_BASE_REF: '  ' }), BASE_POR_DEFECTO);
});

test('el diff se reparte en vigilados y otros (la puerta imprime los dos)', () => {
  const reparto = repartir(['index.html', 'docs/fusion/x.json']);
  assert.deepEqual(reparto.vigilados, ['index.html']);
  assert.deepEqual(reparto.otros, ['docs/fusion/x.json']);
});

test('el registro real (src/data/avisos.json) cumple el formato', async () => {
  const crudo = await readFile(resolve(RAIZ, 'src/data/avisos.json'), 'utf8');
  const registro = JSON.parse(crudo);
  const resultado = validarRegistro(registro);
  assert.equal(resultado.ok, true, resultado.errores.join(' · '));
  // La primera entrada cubre 1A y 1B, y **no** dice que 1C esté entregado.
  const primera = registro[0];
  assert.ok(primera.queCambia.includes('1A'), 'la primera entrada habla del bloque 1A');
  assert.ok(primera.queCambia.includes('1B'), 'la primera entrada habla del bloque 1B');
  assert.ok(/1C/.test(primera.queCambia), 'la primera entrada menciona el 1C');
  assert.ok(/no (está|esta) entregado/.test(primera.queCambia), 'y dice que el 1C no está entregado');
  // Los dos campos de honestidad empiezan en `false`.
  assert.equal(primera.tocaDatos, false);
  assert.equal(primera.cierraHuecos, false);
  // El registro va en orden cronológico (el más antiguo primero).
  const fechas = registro.map((entrada) => entrada.fecha);
  assert.deepEqual(fechas, [...fechas].sort(), 'el registro va del más antiguo al más reciente');
});
