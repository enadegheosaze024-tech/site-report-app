import { useEffect } from 'react';

type ShortcutHandler = (e: KeyboardEvent) => void;

interface ShortcutConfig {
  [key: string]: ShortcutHandler;
}

/**
 * Custom hook to handle global keyboard shortcuts.
 * Automatically ignores shortcuts when typing in inputs, textareas, etc.
 *
 * Supported keys in config: 's', 'p', 'n' (with Cmd/Ctrl for s/p)
 */
export function useKeyboardShortcuts(config: ShortcutConfig) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input element
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if (isInput) return;

      const isMod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Ctrl/Cmd + S
      if (isMod && key === 's' && config.s) {
        e.preventDefault();
        config.s(e);
      }

      // Ctrl/Cmd + P
      if (isMod && key === 'p' && config.p) {
        e.preventDefault();
        config.p(e);
      }

      // N (Create New)
      if (!isMod && key === 'n' && config.n) {
        e.preventDefault();
        config.n(e);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [config]);
}
