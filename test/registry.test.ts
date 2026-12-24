import { execFileSync } from 'node:child_process';
import { test } from 'vitest';

test('REGISTRY.md and the wiki match the code', () => {
  // Refreshes the line numbers. Throws, with the list, when something no longer exists.
  execFileSync(process.execPath, ['tools/registry.ts'], { stdio: 'pipe' });
});
