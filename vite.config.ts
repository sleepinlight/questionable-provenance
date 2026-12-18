import { defineConfig } from 'vitest/config';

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
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
    passWithNoTests: true,
  },
});
