// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'bun:test';

const PKG = resolve(import.meta.dir, '..');
const ROOT = resolve(PKG, '..', '..');
const SRC = join(PKG, 'src');
const files = readdirSync(SRC).filter((n) => n.endsWith('.ts'));

const SPECIFIER =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

function specifiers(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(SPECIFIER)) {
    const s = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (s) out.push(s);
  }
  return out;
}

describe('package boundary', () => {
  it('contains only the verbalizer, the speech port and an index', () => {
    expect(files.sort()).toEqual(['index.ts', 'latex-to-polish.ts', 'ports.ts']);
  });

  it('the specifier scanner catches every import form', () => {
    const probe = [
      "import { a } from 'some-lib';",
      "export * from '../../outside/x';",
      "const m = require('other-lib');",
      "await import('dynamic-lib');",
      "import 'side-effect';",
    ].join('\n');
    expect(specifiers(probe)).toEqual([
      'some-lib',
      '../../outside/x',
      'other-lib',
      'dynamic-lib',
      'side-effect',
    ]);
  });

  it('imports only its own files (no external modules, no node:*, nothing outside src/)', () => {
    const offenders: string[] = [];
    for (const f of files) {
      for (const s of specifiers(readFileSync(join(SRC, f), 'utf8'))) {
        if (!/^\.\/[a-z-]+$/.test(s)) offenders.push(`${f}: ${s}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('uses no network, timer, random or UI APIs', () => {
    for (const f of files) {
      expect(readFileSync(join(SRC, f), 'utf8')).not.toMatch(
        /\b(fetch|XMLHttpRequest|AudioContext|navigator|Math\.random|Date\.now|setTimeout|setInterval|react)\b/,
      );
    }
  });

  it('declares no runtime dependencies and the Apache-2.0 license', () => {
    const pkg = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg.license).toBe('Apache-2.0');
    expect(readFileSync(join(ROOT, 'LICENSE'), 'utf8')).toMatch(/Apache License\s+Version 2\.0, January 2004/);
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      expect(Object.keys((pkg[field] as Record<string, string> | undefined) ?? {})).toEqual([]);
    }
  });

  it('no decorative box-drawing separators or emoji', () => {
    const offenders = files.filter((f) => /[─-╿]|\p{Extended_Pictographic}/u.test(readFileSync(join(SRC, f), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
