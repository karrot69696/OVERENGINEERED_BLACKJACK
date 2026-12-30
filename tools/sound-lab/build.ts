/**
 * Makes sound-lab.html: one file with the game, its pictures and the recorded scenes in it. A double click opens it, and it
 * needs no server. It never becomes a part of the published game.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { build, type Rolldown } from 'vite';
import { record } from './record.ts';
import type { Fixes } from './types.ts';

const root = import.meta.dirname;
const out = join(root, '../../sound-lab.html');
const scenes = await record();

/** Corrected copies of the owner's recordings, if there are any: `fixes.json` and a .flac for each. */
const fixed = join(root, '../../sound-lab-fixes');
const fixes: Fixes = existsSync(join(fixed, 'fixes.json')) ? JSON.parse(readFileSync(join(fixed, 'fixes.json'), 'utf8')) : {};
for (const [id, fix] of Object.entries(fixes)) fix.url = `data:audio/flac;base64,${readFileSync(join(fixed, `${id}.flac`)).toString('base64')}`;
const data: Record<string, unknown> = { scenes, fixes };

const result = (await build({
  configFile: false,
  root,
  logLevel: 'warn',
  publicDir: false,
  plugins: [
    react(),
    {
      name: 'data',
      resolveId: (id) => (id.startsWith('virtual:') ? `\0${id}` : null),
      load: (id) => (id.startsWith('\0virtual:') ? `export default JSON.parse(${JSON.stringify(JSON.stringify(data[id.slice(9)]))})` : null),
    },
  ],
  build: {
    write: false,
    target: 'es2023',
    assetsInlineLimit: Infinity,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: Infinity,
    rolldownOptions: { input: join(root, 'main.tsx'), output: { codeSplitting: false } },
  },
})) as Rolldown.RolldownOutput;

const code = result.output.find((o) => o.type === 'chunk')!.code.replaceAll('</script', '<\\/script');
const css = result.output.flatMap((o) => (o.type === 'asset' && o.fileName.endsWith('.css') ? [String(o.source)] : [])).join('\n');
const others = result.output.filter((o) => o.type === 'asset' ? !o.fileName.endsWith('.css') : !o.isEntry);
if (others.length > 0) throw new Error(`not in the page: ${others.map((o) => o.fileName).join(', ')}`);

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LastDeal sound lab</title>
<style>${css}</style>
</head>
<body>
<div id="scene"></div>
<div id="lab"></div>
<script type="module">${code}</script>
</body>
</html>
`;
writeFileSync(out, page);
console.log(`${out}: ${(page.length / 1e6).toFixed(1)} MB, ${Object.keys(scenes).length} sounds, ${Object.values(scenes).flat().length} scenes`);
