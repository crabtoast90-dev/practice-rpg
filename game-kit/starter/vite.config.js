import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';

// The build's git commit, shown in feedback notes ("unknown" when there is no git history).
function commit() {
  try {
    const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return sh('git rev-parse --short HEAD') + (sh('git status --porcelain') ? '+edits' : '');
  } catch {
    return 'unknown';
  }
}

// Relative base so the build works at https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  define: { __BUILD_COMMIT__: JSON.stringify(commit()) },
  build: { chunkSizeWarningLimit: 1500 },
});
