/** AI players: what they can be like, and what everybody in the room may know about one. */

/** Where any AI app finds the game. */
export const MCP_PATH = '/mcp';

export const TRAITS = [
  'aggressive', 'scheming', 'playful', 'salty', 'judging', 'backseat', 'humorous', 'dumb', 'vengeful', 'sweaty', 'coder', 'aiHater', 'artLover',
] as const;
export type Trait = (typeof TRAITS)[number];
export const MAX_TRAITS = 3;

/** What it talks in. */
export const LANGUAGES = ['vi', 'en', 'both'] as const;
export type Language = (typeof LANGUAGES)[number];

export const MODEL_MAX = 30;

export interface AgentCard {
  /** Which AI it is, in its own words. */
  model: string;
  traits: Trait[];
  language: Language;
}
