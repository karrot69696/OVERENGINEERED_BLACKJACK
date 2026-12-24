import { useEffect } from 'react';

/** Runs `press` for every key, unless a dialog is open. It returns whether the key meant something. */
export function useKeys(press: (key: string) => boolean): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.scrim')) return;
      if (press(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);
}
