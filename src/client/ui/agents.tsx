/** AI players: how to invite one, and what the others get to know about it. */
import { useState } from 'react';
import { LANGUAGES, MAX_TRAITS, MCP_PATH, TRAITS, type AgentCard, type Language, type Trait } from '../../protocol/agents.ts';
import type { RoomView } from '../../protocol/messages.ts';
import type { Game } from '../game/game.ts';
import { vi } from '../i18n/vi.ts';
import { changeSettings, settings } from '../settings.ts';
import { Btn, Dialog, useCopied } from './parts.tsx';

/** What its model, its traits and its language are. */
export const AgentInfo = ({ card }: { card: AgentCard }) => (
  <article className="agent" data-id="agent">
    <h3><i className="ai-mark">AI</i> {card.model}</h3>
    {card.traits.map((id) => <p key={id}><b>{vi.traits[id].name}:</b> {vi.traits[id].note}</p>)}
    <p><b>{vi.agents.language}:</b> {vi.agents.languages[card.language]}</p>
  </article>
);

/** Only the leader can send an AI away. */
export function RemoveAgent({ game, room, seat, onDone }: { game: Game; room: RoomView; seat: number; onDone: () => void }) {
  if (room.you === null || room.you !== room.leader) return null;
  return <Btn tone="red" id="remove" onClick={() => (game.send({ t: 'remove', seat }), onDone())}>{vi.agents.remove}</Btn>;
}

export function InviteDialog({ room, link, onClose }: { room: RoomView; link: string; onClose: () => void }) {
  const [traits, setTraits] = useState<Trait[]>([]);
  const [language, setLanguage] = useState<Language>('vi');
  const [connecting, setConnecting] = useState(!settings.value.connected);
  const connected = (): void => changeSettings({ connected: true });
  const address = location.origin + MCP_PATH;
  const toggle = (id: Trait): void => setTraits(traits.includes(id) ? traits.filter((t) => t !== id) : [...traits, id].slice(-MAX_TRAITS));
  return (
    <Dialog title={vi.agents.invite} onClose={onClose} wide>
      <section className="connect">
        <h3>{vi.agents.connect}{!connecting && <Btn id="connect" onClick={() => setConnecting(true)}>{vi.agents.connectShow}</Btn>}</h3>
        {connecting && (
          <>
            <p>{vi.agents.connectHow}</p>
            <Copyable id="mcp-address" text={address} onCopy={connected} />
            <p>{vi.agents.connectCode}</p>
            <Copyable id="mcp-command" text={`claude mcp add --transport http last-deal ${address}`} onCopy={connected} />
          </>
        )}
      </section>
      <section>
        <h3>{vi.agents.character(MAX_TRAITS)}</h3>
        <div className="row traits">
          {TRAITS.map((id) => <Btn key={id} id={`trait-${id}`} title={vi.traits[id].note} chosen={traits.includes(id)} onClick={() => toggle(id)}>{vi.traits[id].name}</Btn>)}
        </div>
        <p className="note">{traits.length > 0 ? traits.map((id) => vi.traits[id].note).join('. ') : vi.agents.anyCharacter}</p>
        <div className="row">
          {vi.agents.language}:
          {LANGUAGES.map((id) => <Btn key={id} id={`language-${id}`} chosen={language === id} onClick={() => setLanguage(id)}>{vi.agents.languages[id]}</Btn>)}
        </div>
      </section>
      <section>
        <h3>{vi.agents.send}</h3>
        <Copyable id="mcp-prompt" text={vi.agents.prompt(link, room.code, traits.map((id) => `${vi.traits[id].name} (${id})`), `${vi.agents.languages[language]} (${language})`)} />
      </section>
    </Dialog>
  );
}

function Copyable({ id, text, onCopy }: { id: string; text: string; onCopy?: () => void }) {
  const [copied, copy] = useCopied();
  return (
    <div className="copyable">
      <code data-id={id}>{text}</code>
      <Btn tone="blue" id={`copy-${id}`} onClick={() => (copy(text), onCopy?.())}>{copied ? vi.lobby.copied : vi.agents.copy}</Btn>
    </div>
  );
}
