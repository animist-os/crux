import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

test('published examples use dot ranges even when the parser accepts legacy syntax', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const files = ['HELP.md', 'docs/crux-agent-guide.md', 'REFACTORING.md', 'GRAMMAR.md',
    'example-usage.cjs', 'strudel-example.js', 'strudel-integration.js', 'test.html'];
  for (const dir of ['examples', 'docs/manual', 'explainer/videos']) {
    for (const name of readdirSync(join(root, dir), { recursive: true })) {
      if (!name.startsWith('build/') && /\.(crux|md|yaml)$/.test(name)) files.push(join(dir, name));
    }
  }
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8');
    // The Ohm reference includes the parser rules for legacy files.
    const examples = file === 'GRAMMAR.md' ? text.split('### Ohm-JS grammar (reference)')[0] : text;
    const lines = examples.split('\n');
    lines.forEach((line, i) => {
      assert.doesNotMatch(line, /(?<!-)->/, file + ':' + (i + 1) + ' — use ... for a range or → for a result');
    });
  }
});
