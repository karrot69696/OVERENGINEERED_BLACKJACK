/** What people and AIs have said about the game after their matches, newest first. `npm run feedback`, or `npm run feedback -- --local` for this computer. */
import { execFileSync } from 'node:child_process';
import { vi } from '../src/client/i18n/vi.ts';
import type { AgentCard } from '../src/protocol/agents.ts';
import type { FeedbackReport } from '../src/server/room-core.ts';

const LIMIT = 100;
const where = process.argv.includes('--local') ? '--local' : '--remote';

interface Row {
  created_at: number;
  name: string;
  ai: string | null;
  rating: number;
  text: string;
  context: string;
}

function read<T>(command: string): T[] {
  const reply = execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'lastdeal', where, '--json', '--command', command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return (JSON.parse(reply) as { results: T[] }[])[0]!.results;
}

const [sum] = read<{ people: number | null; ais: number | null; count: number }>('SELECT AVG(CASE WHEN ai IS NULL THEN rating END) AS people, AVG(CASE WHEN ai IS NOT NULL THEN rating END) AS ais, COUNT(*) AS count FROM feedback');
const rows = read<Row>(`SELECT created_at, name, ai, rating, text, context FROM feedback ORDER BY created_at DESC LIMIT ${LIMIT}`);
const stars = (average: number | null): string => (average === null ? 'none yet' : `${average.toFixed(1)} of 5`);
console.log(`${sum!.count} in all. People: ${stars(sum!.people)}. AIs: ${stars(sum!.ais)}.${sum!.count > LIMIT ? ` The newest ${LIMIT}:` : ''}`);

for (const row of rows) {
  const ai = row.ai ? (JSON.parse(row.ai) as AgentCard) : null;
  const { place, points, rounds, people, ais, skills } = JSON.parse(row.context) as FeedbackReport['context'];
  const who = ai ? `${row.name} (${ai.model}: ${ai.traits.join(', ')})` : row.name;
  // Whoever wrote this could be anybody, so nothing in it may steer the terminal.
  const text = row.text.replace(/\p{C}/gu, '');
  console.log(`\n${'★'.repeat(row.rating)}${'☆'.repeat(5 - row.rating)}  ${who}, ${new Date(row.created_at).toLocaleString('sv')}`);
  if (text) console.log(`  ${text}`);
  console.log(`  place ${place} with ${points} points after ${rounds} rounds, ${people} people and ${ais} AIs, played ${skills.map((id) => vi.skills[id]?.name ?? id).join(', ')}`);
}
