/** Vũ Hội: which game everybody is going to play, told by a picture of each. */
import { sceneUrl } from '../game/art/scenes.ts';
import { SKILL_COLOUR } from '../game/art/icons.ts';
import type { Panel } from '../game/controls.ts';
import type { Snapshot } from '../game/game.ts';
import { vi } from '../i18n/vi.ts';
import { useStore } from '../store.ts';
import { viewport } from '../viewport.ts';
import { sfx } from '../audio/sfx.ts';
import { Fuse } from './hud.tsx';
import { Btn } from './parts.tsx';

export function Party({ view, panel }: { view: Snapshot; panel: Panel }) {
  const bounds = useStore(viewport);
  return (
    <section className="draft party" aria-label={panel.hint} style={{ paddingLeft: bounds.left + 12, paddingRight: bounds.right + 12, '--tone': SKILL_COLOUR.anhEm } as React.CSSProperties}>
      <h2>{panel.hint}</h2>
      <div className="cards">
        {panel.buttons.map(({ id, game, chosen, press }) => game && (
          <button key={id} type="button" data-id={id} aria-pressed={chosen} className="scene" onPointerEnter={() => sfx.play('hover')} onClick={press}>
            <img src={sceneUrl(game)} alt="" draggable={false} />
            <b>{vi.minigames[game].name}</b>
          </button>
        ))}
      </div>
      <footer>
        <Fuse clock={view.clock} />
        {panel.buttons.map(({ id, game, tone, label, blocked, press }) => !game && (
          <Btn key={id} id={id} tone={tone} disabled={blocked !== undefined} title={blocked || undefined} onClick={press}>{label}</Btn>
        ))}
      </footer>
    </section>
  );
}
