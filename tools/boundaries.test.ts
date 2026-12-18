// Import boundaries (the writing-code skill, .agents/skills/writing-code):
// each folder is reached only through its public entry, so knowledge cannot
// leak into a second home. Fails with the file and the import that crosses.
//
//   - Outside a folder with an index.ts (src/sim, src/art, src/crew, src/look,
//     src/render2d, src/render3d, src/bots, src/gen), import it only through
//     that index.ts. Files inside the folder, tests included, import its files.
//     Two exceptions. src/main.ts may lazy-load a file with import(), so each
//     screen (src/ui, the collection wall, the crew sheet) is its own chunk and
//     its CSS loads only with it; exporting a screen from its folder's index
//     would load that CSS on every screen importing the index.
//     Static imports from src/main.ts, and any import of src/sim, still go
//     through the index.
//     For now, tools/coverage.test.ts reads three view files directly (COVERAGE
//     below), because src/render3d/index.ts creates canvases when it loads and
//     cannot load under Vitest. Remove with #129.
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
function specifiers(code: string): { spec: string; dynamic: boolean }[] {
  // Comments may quote imports; leave them out. Good enough for this repo's
  // sources: no string literal contains // or /* before an import.
  const source = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out: { spec: string; dynamic: boolean }[] = [];
  for (const m of source.matchAll(/(?:^|[\s;])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]/g)) out.push({ spec: m[1]!, dynamic: false });
  for (const m of source.matchAll(/(?:^|[\s;])import\s*['"]([^'"]+)['"]/g)) out.push({ spec: m[1]!, dynamic: false });
  for (const m of source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push({ spec: m[1]!, dynamic: true });
  return out;
}

/** Repository-relative path an import points at, or the bare package name. */
function target(file: string, spec: string): string {
  if (!spec.startsWith('.')) return spec;
  return relative(ROOT, resolve(ROOT, dirname(file), spec.replace(/\?.*$/, '')));
}

const inside = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`);

/** Folders reached from outside only through their index.ts. */
const ENTRIES = ['src/sim', 'src/art', 'src/crew', 'src/look', 'src/render2d', 'src/render3d', 'src/bots', 'src/gen'];

/** The view files tools/coverage.test.ts may read past their index. Remove with #129. */
const COVERAGE = ['src/render2d/fixtures/index.ts', 'src/render3d/fixtures/index.ts', 'src/render3d/theme.ts'];

/** Why this import crosses a boundary, or null. */
export function crossing(file: string, to: string, bare: boolean, dynamic = false): string | null {
  const fromSim = inside(file, 'src/sim');
  if (fromSim) {
    if (bare) return /\.test\.ts$/.test(file) && to === 'vitest' ? null : 'src/sim imports a package';
    return inside(to, 'src/sim') ? null : 'src/sim imports from outside src/sim';
  }
  const lazyScreen = file === 'src/main.ts' && dynamic && !inside(to, 'src/sim');
  const coverage = file === 'tools/coverage.test.ts' && COVERAGE.includes(to);
  for (const dir of ENTRIES) {
    if (lazyScreen || coverage || bare || !inside(to, dir) || inside(file, dir)) continue;
    if (to !== `${dir}/index.ts`) return `reaches past ${dir}/index.ts`;
  }
  const fromView = inside(file, 'src/render2d') || inside(file, 'src/render3d');
  if (fromView && !bare && (inside(to, 'src/ui') || inside(to, 'src/crew'))) return 'a board view imports the interface';
  return null;
}

describe('import boundaries', () => {
  it('every import goes through its folder\'s public entry', () => {
    const broken: string[] = [];
    for (const file of [...files('src'), ...files('tools')]) {
      for (const { spec, dynamic } of specifiers(readFileSync(join(ROOT, file), 'utf8'))) {
        const why = crossing(file, target(file, spec), !spec.startsWith('.'), dynamic);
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
    expect(crossing('src/ui/debrief.ts', 'src/art/collection.ts', false)).toMatch(/past src\/art\/index/);
    expect(crossing('tools/main.ts', 'src/bots/fun.ts', false)).toMatch(/past src\/bots\/index/);
    expect(crossing('src/art/wall.ts', 'src/art/collection.ts', false)).toBeNull();
    expect(crossing('src/main.ts', 'src/art/wall.ts', false, true)).toBeNull();
    expect(crossing('src/main.ts', 'src/art/wall.ts', false, false)).toMatch(/past/);
    expect(crossing('src/main.ts', 'src/sim/tuning.ts', false, true)).toMatch(/past src\/sim\/index/);
    expect(crossing('src/ui/heist.ts', 'src/crew/card.ts', false, true)).toMatch(/past/);
    expect(crossing('tools/coverage.test.ts', 'src/render3d/theme.ts', false)).toBeNull();
    expect(crossing('tools/coverage.test.ts', 'src/crew/roster.ts', false)).toMatch(/past/);
    expect(crossing('tools/coverage.test.ts', 'src/render3d/figures.ts', false)).toMatch(/past/);
  });

  it('ignores imports quoted in comments', () => {
    expect(specifiers(`// import { x } from '../sim/tuning.ts';\n/* import '../ui/x.ts' */\nimport { y } from './y.ts';`).map((s) => s.spec)).toEqual(['./y.ts']);
  });

  it('tells dynamic import() from static imports', () => {
    expect(specifiers(`import a from './a.ts';\nconst b = import('./b.ts');`)).toEqual([
      { spec: './a.ts', dynamic: false },
      { spec: './b.ts', dynamic: true },
    ]);
  });
});
