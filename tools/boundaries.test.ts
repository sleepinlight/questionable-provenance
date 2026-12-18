// Import boundaries (the writing-code skill, .agents/skills/writing-code):
// each folder is reached only through its public entry, so knowledge cannot
// leak into a second home. Fails with the file and the import that crosses.
//
//   - Outside src/sim/, import src/sim/ only through src/sim/index.ts.
//   - src/sim/ imports nothing outside itself (test files may import vitest).
//   - The board views (src/render2d/, src/render3d/) import nothing from
//     src/ui/ or src/crew/; what they share with the interface is in src/look/.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return files(path);
    return /\.(ts|mjs)$/.test(e.name) ? [path] : [];
  });
}

/** Every module specifier in static imports, re-exports and dynamic import() calls. */
function specifiers(code: string): string[] {
  // Comments may quote imports; leave them out. Good enough for this repo's
  // sources: no string literal contains // or /* before an import.
  const source = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out: string[] = [];
  for (const m of source.matchAll(/(?:^|[\s;])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]/g)) out.push(m[1]!);
  for (const m of source.matchAll(/(?:^|[\s;])import\s*['"]([^'"]+)['"]/g)) out.push(m[1]!);
  for (const m of source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]!);
  return out;
}

/** Repository-relative path an import points at, or the bare package name. */
function target(file: string, spec: string): string {
  if (!spec.startsWith('.')) return spec;
  return relative(ROOT, resolve(ROOT, dirname(file), spec.replace(/\?.*$/, '')));
}

const inside = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`);

/** Why this import crosses a boundary, or null. */
export function crossing(file: string, to: string, bare: boolean): string | null {
  const fromSim = inside(file, 'src/sim');
  if (fromSim) {
    if (bare) return /\.test\.ts$/.test(file) && to === 'vitest' ? null : 'src/sim imports a package';
    return inside(to, 'src/sim') ? null : 'src/sim imports from outside src/sim';
  }
  if (!bare && inside(to, 'src/sim') && to !== 'src/sim/index.ts') return 'reaches past src/sim/index.ts';
  const fromView = inside(file, 'src/render2d') || inside(file, 'src/render3d');
  if (fromView && !bare && (inside(to, 'src/ui') || inside(to, 'src/crew'))) return 'a board view imports the interface';
  return null;
}

describe('import boundaries', () => {
  it('every import goes through its folder\'s public entry', () => {
    const broken: string[] = [];
    for (const file of [...files('src'), ...files('tools')]) {
      for (const spec of specifiers(readFileSync(join(ROOT, file), 'utf8'))) {
        const why = crossing(file, target(file, spec), !spec.startsWith('.'));
        if (why) broken.push(`${file} imports ${spec}: ${why}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('catches each kind of crossing', () => {
    expect(crossing('src/crew/card.ts', 'src/sim/tuning.ts', false)).toMatch(/past/);
    expect(crossing('src/crew/card.ts', 'src/sim/index.ts', false)).toBeNull();
    expect(crossing('src/sim/step.ts', 'src/look/palette.ts', false)).toMatch(/outside/);
    expect(crossing('src/sim/step.ts', 'three', true)).toMatch(/package/);
    expect(crossing('src/sim/rules.test.ts', 'vitest', true)).toBeNull();
    expect(crossing('src/render3d/theme.ts', 'src/ui/heist.ts', false)).toMatch(/view/);
    expect(crossing('src/render2d/index.ts', 'src/look/index.ts', false)).toBeNull();
  });

  it('ignores imports quoted in comments', () => {
    expect(specifiers(`// import { x } from '../sim/tuning.ts';\n/* import '../ui/x.ts' */\nimport { y } from './y.ts';`)).toEqual(['./y.ts']);
  });
});
