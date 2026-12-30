// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'bun:test';

const SRC = resolve(import.meta.dir, '..', 'src');
const files = readdirSync(SRC).filter((n) => n.endsWith('.ts'));
const SPECIFIER =
  /from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const BANNED_API =
  /\b(fetch|XMLHttpRequest|AudioContext|navigator|Math\.random|Date\.now|setTimeout|setInterval)\b/;

describe('exploratory package boundary', () => {
  it('has the two specification modules plus an index', () => {
    expect(files.sort()).toEqual(['graph-analyzer.ts', 'index.ts', 'sonification-compiler.ts']);
  });

  it('is pure: imports only its own files (no external modules, node:*, network or audio APIs)', () => {
    for (const f of files) {
      const src = readFileSync(join(SRC, f), 'utf8');
      for (const m of src.matchAll(SPECIFIER)) {
        const spec = m[1] ?? m[2] ?? m[3] ?? '';
        expect(spec, `${f} imports ${spec}`).toMatch(/^\.\/[a-z-]+$/);
      }
      expect(src).not.toMatch(BANNED_API);
    }
  });

  it('detects timer, network and random APIs in a probe string', () => {
    for (const probe of [
      'setTimeout(() => {}, 1)',
      'setInterval(() => {}, 1)',
      'fetch("https://example.test")',
      'Math.random()',
      'Date.now()',
    ]) {
      expect(probe).toMatch(BANNED_API);
    }
  });

  it('is licensed Apache-2.0 with no runtime dependencies', () => {
    const PKG = resolve(import.meta.dir, '..');
    const pkg = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg.license).toBe('Apache-2.0');
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      expect(Object.keys((pkg[field] as Record<string, string> | undefined) ?? {})).toEqual([]);
    }
    expect(readFileSync(join(PKG, '..', '..', 'LICENSE'), 'utf8')).toMatch(/Apache License\s+Version 2\.0, January 2004/);
  });
});
