import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BpmnModdle } from 'bpmn-moddle';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bpmnDir = resolve(root, 'src', 'bpmn');
const reportDir = resolve(root, 'src', 'bpmn');
const reportPath = resolve(reportDir, 'validation-report.json');

const moddle = new BpmnModdle();

async function lintFile(filePath) {
  return new Promise((resolvePromise, reject) => {
    execFile('npx', ['bpmnlint', filePath], { cwd: root }, (error, stdout, stderr) => {
      const output = stdout || stderr || '';
      const warnings = [];
      const errors = [];
      const lines = output.split(/\r?\n/);
      for (const line of lines) {
        const match = line.match(/^\s+(\S+)\s+(warning|error)\s+(.+?)\s+([\w-]+)\s*$/);
        if (match) {
          const [, id, severity, message, rule] = match;
          (severity === 'error' ? errors : warnings).push({ id, message, rule });
        }
      }
      resolvePromise({ errors, warnings, output });
    });
  });
}

async function md5(text) {
  return createHash('md5').update(text).digest('hex');
}

async function validate() {
  const entries = await readdir(bpmnDir);
  const files = entries.filter((f) => f.endsWith('.bpmn')).sort();
  const results = [];
  let okCount = 0;
  let errorCount = 0;

  for (const file of files) {
    const filePath = resolve(bpmnDir, file);
    const xml = await readFile(filePath, 'utf8');
    const hash = await md5(xml);
    let moddleOk = false;
    let moddleErrors = [];
    try {
      await moddle.fromXML(xml);
      moddleOk = true;
    } catch (error) {
      moddleErrors = [String(error?.message || error)];
    }

    const lint = await lintFile(filePath);
    const hasError = !moddleOk || lint.errors.length > 0;
    if (hasError) errorCount += 1; else okCount += 1;

    results.push({
      file,
      md5: hash,
      moddleOk,
      moddleErrors,
      lintErrors: lint.errors,
      lintWarnings: lint.warnings,
      valid: !hasError,
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    total: files.length,
    valid: okCount,
    withErrors: errorCount,
    files: results,
  };

  await mkdir(reportDir, { recursive: true });
  await writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8');

  console.log(`BPMN validados: ${files.length}`);
  console.log(`  Válidos: ${okCount}`);
  console.log(`  Con error: ${errorCount}`);
  for (const r of results) {
    const flag = r.valid ? '✓' : '✗';
    console.log(`${flag} ${r.file} | moddle=${r.moddleOk ? 'ok' : 'fail'} lint-E=${r.lintErrors.length} lint-W=${r.lintWarnings.length}`);
    for (const e of r.moddleErrors) console.log(`    MODDLE: ${e}`);
    for (const e of r.lintErrors) console.log(`    LINT ERROR: ${e.id} ${e.rule}: ${e.message}`);
  }
  console.log(`Reporte: ${reportPath}`);
  if (errorCount > 0) process.exitCode = 1;
}

validate().catch((error) => {
  console.error(error);
  process.exit(1);
});
