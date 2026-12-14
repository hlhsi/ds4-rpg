/*
 * Minimal ESM-to-classic bundler for the subset of pixelfx used by the game's
 * enemy damage-number effect. pixelfx is MIT-licensed; its sources stay in
 * node_modules and are bundled here so the game remains a single offline file.
 *
 *   node tools/bundle_pixelfx.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = path.join(ROOT, 'node_modules', 'pixelfx', 'src');
const OUT = path.join(ROOT, 'js', 'pixelfx.bundle.js');

const modules = new Map();
const loaded = new Set();

function addModule(id, source) {
  modules.set(id, source);
}
function read(id) {
  return fs.readFileSync(path.join(SRC, id), 'utf8');
}
function resolveId(fromId, spec) {
  if (!spec.startsWith('.')) throw new Error('bare import not supported: ' + spec);
  return path.posix.normalize(path.posix.join(path.posix.dirname(fromId), spec));
}
function parseNames(text) {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.split(/\s+as\s+/);
      return m.length === 2 ? { imported: m[0].trim(), local: m[1].trim() } : { imported: s, local: s };
    });
}

function transform(id, source) {
  const imports = [];
  const exportsMap = {}; // exported name -> local name
  const lines = source.split(/\r?\n/);
  const out = [];
  let synthetic = 0;
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('import ')) {
      let m = t.match(/^import\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["'];?$/);
      if (m) {
        const bindings = parseNames(m[1]);
        const dep = resolveId(id, m[2]);
        imports.push({ dep, bindings });
        continue;
      }
      m = t.match(/^import\s*\*\s*as\s+([A-Za-z0-9_$]+)\s+from\s*["']([^"']+)["'];?$/);
      if (m) {
        imports.push({ dep: resolveId(id, m[2]), namespace: m[1] });
        continue;
      }
      throw new Error('unsupported import in ' + id + ': ' + t);
    }
    if (t.startsWith('export ')) {
      let m = t.match(/^export\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["'];?$/);
      if (m) {
        const dep = resolveId(id, m[2]);
        for (const b of parseNames(m[1])) {
          const local = '__re' + synthetic++;
          imports.push({ dep, bindings: [{ imported: b.imported, local }] });
          exportsMap[b.local] = local;
        }
        continue;
      }
      m = t.match(/^export\s*\{([\s\S]*?)\}\s*;?$/);
      if (m) {
        for (const b of parseNames(m[1])) exportsMap[b.local] = b.imported;
        continue;
      }
      m = line.match(/^export\s+(async\s+function|function|class|const|let|var)\s+([A-Za-z0-9_$]+)/);
      if (m) {
        exportsMap[m[2]] = m[2];
        out.push(line.replace(/^export\s+/, ''));
        continue;
      }
      if (/^export\s+\*/.test(t)) throw new Error('export * unsupported in ' + id);
      if (/^export\s+default/.test(t)) throw new Error('default export unsupported in ' + id);
      throw new Error('unsupported export in ' + id + ': ' + t);
    }
    out.push(line);
  }
  return { code: out.join('\n'), imports, exportsMap };
}

function load(id) {
  if (loaded.has(id)) return;
  loaded.add(id);
  if (!modules.has(id)) modules.set(id, read(id));
  const source = modules.get(id);
  const mod = transform(id, source);
  modules.set(id, { ...mod, id });
  for (const imp of mod.imports) load(imp.dep);
}

// A subset of pixelfx core, enough for damage-number.js and ui/_lib.js.
// Keeping the real module sources intact; only the entry point is narrowed.
addModule(
  'core/index.js',
  [
    'export { TAU, clamp, seg, ease, Rng, noise } from "./math.js";',
    'export { fit, WHITE, scale, luma, mix } from "./color.js";',
    'export { Particles, Lights, P, sparkle } from "./sim.js";',
    'export { FONTS } from "./font.js";',
  ].join('\n')
);

addModule(
  '__entry.js',
  [
    'import { createFrame, clearFrame, createFx, composite } from "./core/fx.js";',
    'import * as damageNumber from "./fx/ui/damage-number.js";',
    'globalThis.PBE_PIXELFX = { createFrame, clearFrame, createFx, composite, damageNumber };',
  ].join('\n')
);

load('__entry.js');

let out = '';
out += '/* Bundled subset of pixelfx 0.3.0 (MIT) — enemy damage-number effect. */\n';
out += '(function () {\n';
out += '  "use strict";\n';
out += '  const __defs = {};\n';
out += '  const __cache = {};\n';
out += '  function __require(id) {\n';
out += '    if (__cache[id]) return __cache[id].exports;\n';
out += '    const mod = { exports: {} };\n';
out += '    __cache[id] = mod;\n';
out += '    __defs[id](mod.exports, __require);\n';
out += '    return mod.exports;\n';
out += '  }\n';
for (const id of [...modules.keys()].sort()) {
  const mod = modules.get(id);
  if (!mod || typeof mod === 'string') continue;
  out += '\n  __defs[' + JSON.stringify(id) + '] = function (exports, require) {\n';
  let depIndex = 0;
  for (const imp of mod.imports) {
    const varName = '__dep' + depIndex++;
    out += '    const ' + varName + ' = require(' + JSON.stringify(imp.dep) + ');\n';
    if (imp.namespace) out += '    const ' + imp.namespace + ' = ' + varName + ';\n';
    else {
      const parts = imp.bindings.map((b) => (b.imported === b.local ? b.imported : b.imported + ': ' + b.local));
      out += '    const { ' + parts.join(', ') + ' } = ' + varName + ';\n';
    }
  }
  out += mod.code
    .split(/\r?\n/)
    .map((l) => (l.length ? '    ' + l : ''))
    .join('\n');
  const ex = Object.entries(mod.exportsMap || {});
  if (ex.length) {
    out += '\n    Object.assign(exports, { ' + ex.map(([name, local]) => (name === local ? name : name + ': ' + local)).join(', ') + ' });\n';
  }
  out += '  };\n';
}
out += '  __require("__entry.js");\n';
out += '})();\n';

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log('wrote', OUT, (fs.statSync(OUT).size / 1024).toFixed(1) + ' KB');
