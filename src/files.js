// Node host. Resolve each path from the file that contains the directive.
import fs from 'node:fs';
import path from 'node:path';
import './index.js';

export function readCruxFile(file, { root, seedEnv } = {}) {
  const id = fs.realpathSync(file);
  const base = root ? fs.realpathSync(root) : path.dirname(id);
  const source = fs.readFileSync(id, 'utf8');
  const files = new Map();
  function resolve(name, parent) {
    if (path.isAbsolute(name) || !name.endsWith('.crux')) throw new Error('Use a relative .crux path.');
    const target = fs.realpathSync(path.resolve(path.dirname(parent), name));
    const rel = path.relative(base, target);
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel) || !target.endsWith('.crux')) {
      throw new Error('Use a .crux file inside the library root.');
    }
    if (!files.has(target)) {
      if (!fs.statSync(target).isFile()) throw new Error('Expected a regular file.');
      files.set(target, fs.readFileSync(target, 'utf8'));
    }
    return { id: target, source: files.get(target) };
  }
  return { source, seedEnv: globalThis.golden.crux_imports(source, resolve, { id, seedEnv }) };
}

export function runCruxFile(file, options) {
  const { source, seedEnv } = readCruxFile(file, options);
  return globalThis.golden.crux_interp(source, seedEnv, options);
}
