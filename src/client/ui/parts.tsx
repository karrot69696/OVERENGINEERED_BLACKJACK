/** Building blocks shared by every screen. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sfx } from '../audio/sfx.ts';
import { iconUrl, type IconId } from '../game/art/icons.ts';
import { faceUrl, heroUrl } from '../game/art/heroes.ts';
import { portrait } from '../game/art/portraits.ts';
import type { SkillId } from '../../engine/index.ts';
import { vi } from '../i18n/vi.ts';

type Tone = 'skill' | 'hit' | 'stand' | 'battle' | 'go' | 'quiet' | 'blue' | 'gold' | 'red';

export function Btn(props: {
  children: ReactNode;
  onClick?: () => void;
  tone?: Tone;
  big?: boolean;
  disabled?: boolean;
  /** One of several that can be switched on. */
  chosen?: boolean | undefined;
  title?: string | undefined;
  id?: string;
  href?: string;
  style?: CSSProperties;
}) {
  const { children, onClick, tone = 'quiet', big, disabled, chosen, title, id, href, style } = props;
  const className = `btn ${tone}${big ? ' big' : ''}`;
  const label = <span>{children}</span>;
  if (href) return <a className={className} href={href} data-id={id} style={style}>{label}</a>;
  return (
    <button
      type="button"
      className={className}
      aria-disabled={disabled}
      aria-pressed={chosen}
      title={title}
      data-id={id}
      style={style}
      onPointerEnter={() => !disabled && sfx.play('hover')}
      onClick={() => {
        if (disabled) return sfx.play('error');
        sfx.play('click');
        onClick?.();
      }}
    >
      {label}
    </button>
  );
}

export const Icon = ({ id, size = 16 }: { id: IconId; size?: number }) => (
  <img className="pixel" src={iconUrl(id)} width={size} height={size} alt="" draggable={false} />
);

/** The face that goes with a skill, wherever there used to be an icon. */
export function Face({ id, size = 18 }: { id: SkillId; size?: number }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    setUrl(''); // rather nobody than somebody else
    void faceUrl(id).then((ready) => live && setUrl(ready));
    return () => void (live = false);
  }, [id]);
  return <span className="face-of" style={{ width: size, height: size, ...(url && { backgroundImage: `url(${url})` }) }} />;
}

/** The whole picture. */
export const Hero = ({ id }: { id: SkillId }) => {
  const url = heroUrl(id);
  return url ? <img className="hero" src={url} alt="" draggable={false} /> : <Portrait id={id} width={96} />;
};

export function Portrait({ id, width = 64 }: { id: string; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    void portrait(id).then((art) => {
      const ctx = ref.current?.getContext('2d');
      if (!live || !ctx) return;
      Object.assign(ctx.canvas, { width: art.width, height: art.height }); // which wipes it as well
      ctx.drawImage(art, 0, 0);
    });
    return () => void (live = false);
  }, [id]);
  return <canvas ref={ref} className="portrait" style={{ width, height: width * 1.25 }} />;
}

/** A panel over everything. Escape or a tap outside closes it, when closing is allowed. */
export function Dialog({ title, onClose, wide, children }: { title: string; onClose?: (() => void) | undefined; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent): void => void (e.key === 'Escape' && (e.stopImmediatePropagation(), onClose()));
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  // The keyboard moves into the dialog, and afterwards back to where it was.
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    if (!panel.current?.contains(before)) panel.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <section ref={panel} className={`panel dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal aria-label={title} tabIndex={-1}>
        <header>
          <h2>{title}</h2>
          {onClose && <button type="button" className="close" aria-label={vi.misc.close} onClick={() => (sfx.play('click'), onClose())}>×</button>}
        </header>
        <div className="body">{children}</div>
      </section>
    </div>
  );
}

/** Letters that bob one after another. */
export const Wavy = ({ text, className = '' }: { text: string; className?: string }) => (
  <span className={`wavy ${className}`} aria-label={text}>
    {[...text].map((c, i) => (
      <i key={i} aria-hidden style={{ animationDelay: `${i * -0.13}s` }}>{c === ' ' ? '\u00a0' : c}</i>
    ))}
  </span>
);

export function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  return [copied, (text) => {
    // There is no clipboard without https, and some in-app browsers refuse to use it.
    const done = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'));
    void done.then(() => setCopied(true), () => (copySelected(text) ? setCopied(true) : window.prompt('', text)));
  }];
}

/** The way before there was a clipboard: select the text somewhere out of sight, and copy the selection. */
function copySelected(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true; // or a phone opens its keyboard
  field.style.cssText = 'position: fixed; top: -99px; user-select: text; -webkit-user-select: text;';
  document.body.append(field);
  field.select();
  const done = document.execCommand('copy');
  field.remove();
  return done;
}
