// -------------------------------------------------------------------
// Hook: useKeyboardShortcuts
// -------------------------------------------------------------------
// Binds global keyboard shortcuts for the app:
//   Cmd/Ctrl+S : Force Sync (save draft / push pending drafts)
//   Cmd/Ctrl+P : Export / Print
//   N          : New Report (when focus is not inside an input/select/textarea)
// Uses useCallback so callbacks are stable across renders and the listener
// is attached once on mount and removed on cleanup. Excludes modifier keys
// when the user is typing inside a form field so shortcuts don't interfere
// with data entry.
import { useEffect, useCallback } from 'react';

interface UseKeyboardShortcutsProps {
  onForceSync?: () => void;
  onExportPrint?: () => void;
  onNewReport?: () => void;
  enabled?: boolean;
}

export function useKeyboardShortcuts({
  onForceSync,
  onExportPrint,
  onNewReport,
  enabled = true,
}: UseKeyboardShortcutsProps) {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (!enabled) return;

      // Ignore shortcuts when typing inside editable fields so they don't
      // clash with data entry.
      const target = event.target as HTMLElement | null;
      const isEditable =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      const isMetaOrCtrl = event.metaKey || event.ctrlKey;

      // Cmd/Ctrl+S: Force Sync
      if (isMetaOrCtrl && event.key === 's') {
        event.preventDefault();
        onForceSync?.();
        return;
      }

      // Cmd/Ctrl+P: Export / Print
      if (isMetaOrCtrl && event.key === 'p') {
        event.preventDefault();
        onExportPrint?.();
        return;
      }

      // N: New Report (single key, no modifier)
      if (!isMetaOrCtrl && !event.altKey && event.key === 'n') {
        event.preventDefault();
        onNewReport?.();
      }
    },
    [onForceSync, onExportPrint, onNewReport, enabled],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);
}
