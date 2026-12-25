/**
 * Every portrait there is. Players choose one, and bots get one by chance. The first are girls of skills, under the ids of
 * their skills; a skill can also have a girl who is not on this list. The others are files in `src/client/assets/portraits`, under their names.
 */
export const PORTRAIT_IDS = [
  'traHang', 'hackNao', 'latKeo', 'quayXe', 'beLai', 'gatGio', 'choVay', 'daoLua', 'batBai', 'liDon', 'anhEm',
  'dark-blue', 'jiangshi', 'orange', 'pink-indigo-mage', 'purple-with-shades', 'white-reaper', 'yellow-detective', 'young-teal-white',
] as const;
export type PortraitId = (typeof PORTRAIT_IDS)[number];
