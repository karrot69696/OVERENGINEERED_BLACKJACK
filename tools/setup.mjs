/** First-time setup for local development: a cookie secret, a local database and the git hook. Safe to run again. */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
  writeFileSync(
    '.dev.vars',
    `SESSION_SECRET=${randomBytes(32).toString('hex')}\n# Google sign-in is optional locally. See README.\n# GOOGLE_CLIENT_ID=\n# GOOGLE_CLIENT_SECRET=\n`,
  );
  console.log('Created .dev.vars with a new SESSION_SECRET.');
}

// Every commit then refreshes the line numbers in REGISTRY.md. A copy without git has nothing to hook into.
if (existsSync('.git')) execFileSync('git', ['config', 'core.hooksPath', 'tools/hooks']);

// Through node itself: Windows cannot start the wrappers in node_modules/.bin.
execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'migrations', 'apply', 'lastdeal', '--local'], { stdio: 'inherit' });
