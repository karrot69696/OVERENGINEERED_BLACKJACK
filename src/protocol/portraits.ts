import { SKILL_IDS } from '../engine/table.ts';

/**
 * Every portrait there is. Players choose one, and bots get one by chance. The girls of the skills come first, under the ids of
 * their skills. The others are files in `src/client/assets/portraits`, under their names.
 */
export const PORTRAIT_IDS = [
  ...SKILL_IDS, 'dark-blue', 'jiangshi', 'orange', 'pink-indigo-mage', 'purple-with-shades', 'white-reaper', 'yellow-detective', 'young-teal-white',
] as const;
export type PortraitId = (typeof PORTRAIT_IDS)[number];
