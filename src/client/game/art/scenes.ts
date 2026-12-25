/** What each minigame looks like while it is being played, for whoever has to choose one. Named after the game's id. */
import type { MinigameId } from '../../../engine/minigames/index.ts';

const files = import.meta.glob<string>('../../assets/party/*.webp', { eager: true, query: '?url', import: 'default' });

export const sceneUrl = (id: MinigameId): string | undefined => files[`../../assets/party/${id}.webp`];
