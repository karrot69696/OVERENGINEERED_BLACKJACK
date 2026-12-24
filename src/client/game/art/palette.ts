/** Every colour in the game. Lacquer reds, brass, jade and a purple night. */
export const C = {
  ink: '#1a1326',
  night: '#2a1f40',
  plum: '#43305f',
  mauve: '#6b5490',
  ash: '#9c8fb5',
  cream: '#fff4d9',
  paper: '#f3e2b8',
  sand: '#d8bd86',
  gold: '#ffc83d',
  amber: '#ff9a2e',
  brown: '#8a4b2a',
  red: '#ee3b4b',
  wine: '#a11d3a',
  jade: '#35d08a',
  pine: '#12805f',
  teal: '#1c9aa8',
  sky: '#4db2ff',
  navy: '#2d3f8f',
  violet: '#a86bff',
  pink: '#ff7fb0',
  skin: '#f7c59b',
  tan: '#d99a6c',
  white: '#ffffff',
} as const;

export type Colour = (typeof C)[keyof typeof C];
export const hex = (colour: string): number => Number.parseInt(colour.slice(1), 16);
