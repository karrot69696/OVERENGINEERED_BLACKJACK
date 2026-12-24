/**
 * Keeps REGISTRY.md true.
 *
 * The words in it are written by hand. This fills in the line number of every
 * code link, and reports whatever no longer matches the project: a name that
 * moved, a search word that finds nothing, a link to a missing page or heading,
 * and any skill, event or sound that has no row.
 *
 * It runs after every edit in Claude Code (.claude/settings.json) and before
 * every commit (tools/hooks/pre-commit). By hand: npm run registry
 */
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';

process.chdir(join(import.meta.dirname, '..'));

const REGISTRY = 'REGISTRY.md';
const FRONT = 'wiki/wikiIndex.md';
const CODE = /\.(tsx?|css|sql|mjs|py|jsonc?|html)$/;
/** A link, or a piece of `code`, which is matched only to step over it. */
const LINK = /`[^`]*`|\[([^\]]+)\]\(([^)\s#]*)(?:#([^)\s]*))?\)/g;

const problems: string[] = [];
const files = new Map<string, string>();
const read = (path: string): string => {
  if (!files.has(path)) files.set(path, readFileSync(path, 'utf8'));
  return files.get(path)!;
};
const inside = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((name) => normalize(join(folder, name)));

// ----------------------------------------------------------------- finding

const DEFINES = [
  String.raw`^(?:export |async |abstract )*(?:function\*?|const|let|class|interface|type) NAME\b`,
  String.raw`^(?:(?:static|readonly|override|async|get|set) )*\*?NAME\??(?:\s*[:=]|\(.*(?:\{|\): .+)$)`,
  String.raw`^case 'NAME':`,
  String.raw`^CREATE TABLE NAME\b`,
];
/** `{ thud, … }` defines thud in that object. Outside of one it is only an import. */
const SHORTHAND = String.raw`^NAME,$`;
const indent = (line: string): number => line.length - line.trimStart().length;

/**
 * The line where a name is defined: the outermost place that defines it.
 * `play.cardDrawn` looks for `cardDrawn` only inside `play`, going by indentation.
 */
function lineOf(path: string, name: string): number {
  const lines = read(path).split('\n');
  let [at, end] = [-1, lines.length];
  for (const part of name.split('.')) {
    const tests = [...DEFINES, ...(at < 0 ? [] : [SHORTHAND])].map((p) => new RegExp(p.replace('NAME', () => part.replaceAll(/\W/g, '\\$&'))));
    const all = lines.flatMap((line, i) => (i > at && i < end && tests.some((t) => t.test(line.trim())) ? [i] : []));
    if (all.length === 0) throw new Error(`"${name}" is not defined in ${path}. Was it renamed, moved or removed?`);
    const outermost = Math.min(...all.map((i) => indent(lines[i]!)));
    const found = all.filter((i) => indent(lines[i]!) === outermost);
    if (found.length > 1) {
      throw new Error(`"${name}" is defined ${found.length} times in ${path} (lines ${found.map((i) => i + 1).join(', ')}). Say which, as Parent.${part}`);
    }
    at = found[0]!;
    // The block ends at the first line that is no deeper, unless that only closes the parameters.
    const next = lines.findIndex((l, i) => i > at && l.trim() !== '' && indent(l) <= outermost && !/^\s*[)}\]].*[{([>=]$/.test(l));
    end = next < 0 ? lines.length : next;
  }
  return at + 1;
}

/** The anchor GitHub gives a heading. */
const slug = (heading: string): string =>
  heading.trim().toLowerCase().replaceAll(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
const headings = (path: string): string[] => [...read(path).matchAll(/^#+ (.+)$/gm)].map((m) => slug(m[1]!));

// ---------------------------------------------------------------- checking

/** Checks every link in a page. Only the registry carries line numbers, so only its links are rewritten. */
function checkLinks(page: string): string {
  const numbered = page === REGISTRY;
  return read(page)
    .split('\n')
    .map((line, i) =>
      line.replaceAll(LINK, (link: string, label?: string, to = '', anchor?: string) => {
        if (label === undefined) return link;
        const problem = (text: string): string => (problems.push(`${page}:${i + 1}  ${text}`), link);
        if (/^[a-z]+:/.test(to)) return link;
        const path = to === '' ? page : normalize(join(dirname(page), to));
        if (!existsSync(path)) return problem(`${path} does not exist.`);
        if (path.endsWith('.md')) {
          return !anchor || headings(path).includes(decodeURIComponent(anchor)) ? link : problem(`${path} has no heading "#${anchor}".`);
        }
        const name = label.replaceAll('`', '');
        const wholeFile = !CODE.test(path) || name === basename(path) || name.includes('/');
        if (wholeFile) return link;
        if (!numbered && anchor) return problem('Line numbers belong in REGISTRY.md only. Link the file without one.');
        try {
          const at = lineOf(path, name);
          return numbered ? `[${label}](${to}#L${at})` : link;
        } catch (error) {
          return problem((error as Error).message);
        }
      }),
    )
    .join('\n');
}

const unaccented = (text: string): string => text.normalize('NFD').replaceAll(/\p{M}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'D');

/** People type "rut bai" for "rút bài". A comment at the end of the row lets a search find it either way. */
function addUnaccented(text: string): string {
  let column = -1;
  return text.split('\n').map((line) => {
    const cells = line.startsWith('|') ? line.split('|') : [];
    if (cells.length === 0) column = -1;
    else if (column < 0) column = cells.findIndex((c) => c.includes('people call it'));
    if (column < 0) return line;
    const words = cells[column]!.replace(/<!--.*-->/, '').split(/[^\p{L}\p{M}\p{N} ]+/u).map((w) => w.trim().toLowerCase());
    const plain = new Set(words.filter((w) => w !== unaccented(w)).map(unaccented));
    const row = line.replace(/ <!--.*-->/, '');
    return plain.size > 0 ? row.replace(/ ?\|$/, ` <!-- ${[...plain].join(', ')} --> |`) : row;
  }).join('\n');
}

/** Every word in a "Grep" column has to find something. */
function checkWords(): void {
  const code = [...['src', 'test', 'migrations', 'tools'].flatMap(inside), ...readdirSync('.')]
    .filter((path) => CODE.test(path) && path !== 'package-lock.json' && path !== normalize('tools/registry.ts'))
    .map(read);
  let column = -1;
  read(REGISTRY).split('\n').forEach((line, i) => {
    const cells = line.startsWith('|') ? line.split('|').map((c) => c.trim()) : [];
    if (cells.length === 0) column = -1;
    else if (column < 0) column = cells.indexOf('Grep');
    if (column < 0) return;
    for (const [, word] of (cells[column] ?? '').matchAll(/`([^`]+)`/g)) {
      if (!code.some((text) => text.includes(word!))) problems.push(`${REGISTRY}:${i + 1}  "${word}" finds nothing in the code.`);
    }
  });
}

/** New skills, events and sounds must not go missing from the registry. */
function checkCoverage(): void {
  const names = (path: string, block: RegExp, each: RegExp): string[] => [...(block.exec(read(path))?.[0] ?? '').matchAll(each)].map((m) => m[1]!);
  const table = 'src/engine/table.ts';
  const wanted = [
    ...names(table, /SKILL_IDS = .*/, /'(\w+)'/g).map((id) => ['skill', id]),
    ...names(table, /type TableEvent =[\s\S]*?;\n\n/, /\bt: '(\w+)'/g).map((id) => ['event', id]),
    ...names('src/client/audio/sfx.ts', /SOUNDS = \{[\s\S]*?\n\}/, /^ {2}(\w+)[:,]/gm).map((id) => ['sound', `SOUNDS.${id}`]),
  ];
  const registry = read(REGISTRY);
  for (const [kind, id] of wanted) {
    if (!new RegExp(String.raw`\b${id}\b`).test(registry)) problems.push(`${REGISTRY}  The ${kind} "${id}" is in no row. Add one, with the words people would use for it.`);
  }
  const front = read(FRONT);
  for (const page of inside('wiki').filter((p) => p.endsWith('.md') && p !== normalize(FRONT))) {
    const to = page.slice('wiki/'.length).replaceAll('\\', '/');
    if (!front.includes(`(${to})`)) problems.push(`${FRONT}  ${to} is not listed.`);
  }
}

const fresh = addUnaccented(checkLinks(REGISTRY));
for (const page of ['README.md', 'CLAUDE.md', ...inside('wiki').filter((p) => p.endsWith('.md'))]) checkLinks(page);
checkWords();
checkCoverage();

if (fresh !== read(REGISTRY)) {
  writeFileSync(`${REGISTRY}.tmp`, fresh);
  renameSync(`${REGISTRY}.tmp`, REGISTRY); // all at once, so nobody ever reads half a file
}
if (problems.length > 0) {
  console.error(`The registry or the wiki no longer matches the code:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(2); // Claude Code shows the message to the agent, and git stops the commit
}
