import { defineConfig } from 'vitest/config';
import { cssVariables } from './src/look/palette.ts';

// GitHub Pages serves a project site at /<repo>/ and a user or organization
// site (<owner>.github.io) at /. GITHUB_REPOSITORY is "owner/repo" in Actions,
// so the same build works under any account. Locally the base is /.
function pagesBase(): string {
  const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
  if (!repo || repo.endsWith('.github.io')) return '/';
  return `/${repo}/`;
}

export default defineConfig({
  base: pagesBase(),
  // The theme colours as CSS :root variables, written into the page's head
  // before the stylesheets from their one home, src/look/palette.ts.
  plugins: [
    {
      name: 'theme-colours',
      transformIndexHtml: () => [{ tag: 'style', children: cssVariables(), injectTo: 'head-prepend' }],
    },
  ],
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
    passWithNoTests: true,
  },
});
