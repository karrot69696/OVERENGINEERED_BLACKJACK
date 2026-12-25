/** Before the cards are dealt: which skill to play this round with. The girl on the card is who you will be. */
import { SKILL_COLOUR } from '../game/art/icons.ts';
import type { Panel } from '../game/controls.ts';
import type { Game, Snapshot } from '../game/game.ts';
import { DEFAULT_RULES } from '../../engine/index.ts';
import { vi, type SkillText } from '../i18n/vi.ts';
import { useStore } from '../store.ts';
import { viewport } from '../viewport.ts';
import { sfx } from '../audio/sfx.ts';
import { Fuse } from './hud.tsx';
import { Btn, Hero } from './parts.tsx';

/** From this many letters on, a skill gets more room for its text and less for its girl. */
const WORDY = 330;

export function Draft({ game, view, panel }: { game: Game; view: Snapshot; panel: Panel }) {
  const bounds = useStore(viewport);
  const { round, host } = view.table!;
  const confirm = panel.buttons.find((b) => b.id === 'confirm')!;
  return (
    <section className="draft" aria-label={panel.hint} style={{ paddingLeft: bounds.left + 12, paddingRight: bounds.right + 12 }}>
      <header>
        <h2>{panel.hint}</h2>
        <p>{vi.table.round(round)}. {host === view.room!.you ? vi.hints.draftHost : vi.hints.draftUnder(game.name(host))}</p>
      </header>
      <div className="cards">
        {panel.buttons.map(({ id, skill, chosen, press }) => {
          if (!skill) return null;
          const text: SkillText = vi.skills[skill];
          const wordy = [text.use, text.passive, text.quip].join('').length > WORDY;
          return <button
            key={id}
            type="button"
            data-id={id}
            aria-pressed={chosen}
            className={wordy ? 'skill-card wordy' : 'skill-card'}
            style={{ '--tone': SKILL_COLOUR[skill] } as React.CSSProperties}
            onPointerEnter={() => sfx.play('hover')}
            onClick={press}
          >
            <Hero id={skill} />
            <span className="words">
              <span className="title"><b>{text.name}</b> <small>{vi.rules.usesInRound(DEFAULT_RULES.uses[skill])}</small></span>
              <span>{text.use}</span>
              {text.passive && <em>{text.passive}</em>}
              {text.quip && <i>{text.quip}</i>}
            </span>
          </button>;
        })}
      </div>
      <footer>
        <Fuse clock={view.clock} />
        <Btn id={confirm.id} tone="hit" big disabled={confirm.blocked !== undefined} title={confirm.blocked} onClick={confirm.press}>{confirm.label}</Btn>
      </footer>
    </section>
  );
}
