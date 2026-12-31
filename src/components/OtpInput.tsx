// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

// -------------------------------------------------------------------
// Component: OtpInput
// -------------------------------------------------------------------
// A reusable 6-digit one-time-password input. Renders 6 separate
// single-character boxes completely separate from any password field.
//
// Mobile-friendly:
//   - inputMode="numeric" + pattern="[0-9]*" + maxLength={1} so mobile
//     users get the numeric keypad.
//   - Auto-focus the next box on digit entry.
//   - Step back to the previous box on Backspace when empty.
//   - Arrow-key navigation between boxes.
//   - Paste a full 6-digit code from the clipboard into any box to
//     auto-fill all 6 boxes at once.
//   - Responsive: gap-2 sm:gap-3; each box w-10 h-12 on mobile,
//     w-12 h-14 on desktop; never overflows on < 360px phones.
//
// Keyboard editing (digits never shift when a box is cleared):
//   - Backspace: if the focused box has a digit, clear it cleanly and
//     keep focus there. If the box is already empty, move focus to the
//     previous box and clear it (if it has a digit).
//   - Delete: clear the focused box's digit in place while keeping
//     focus in that box.
//   - ArrowLeft / ArrowRight: move focus between boxes.
//   - Paste: a full 6-digit code fills all 6 boxes at once.
//
// Control flow:
//   - Each box is driven by local `boxValues` state so clearing one box
//     never shifts unrelated digits.
//   - The joined code is emitted to the parent via `onChange` on every
//     change. The controlled `value` prop initialises the boxes on mount
//     and resyncs on external (parent-driven) resets (e.g. after a code
//     is cleared by the parent), but is ignored while the user is
//     actively editing so we never fight the parent's controlled otp.
//
// Props:
//   value      : 6-digit code string (controlled)
//   onChange   : (code: string) => void
//   disabled   : whether all boxes are disabled
//   autoFocus  : whether to focus the first box on mount
// -------------------------------------------------------------------
const BOX_COUNT = 6;

interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function OtpInput({ value, onChange, disabled = false, autoFocus = false }: OtpInputProps) {
  const inputsRef = useRef<(HTMLInputElement | undefined)[]>([]);

  // Ensure value is at most BOX_COUNT digits and only digits.
  const safeValue = useCallback((v: string) => v.replace(/\D/g, '').slice(0, BOX_COUNT), []);

  // Pad a digit string to BOX_COUNT positions with ''.
  const padDigits = useCallback((code: string): string[] => {
    const digits = code.split('');
    return digits.concat(Array.from({ length: BOX_COUNT - digits.length }, () => ''));
  }, []);

  // Per-box source of truth during user editing. Clearing one box sets
  // that position to '' without shifting the others.
  const [boxValues, setBoxValues] = useState<string[]>(padDigits(safeValue(value)));

  // Track the last code we emitted so we can ignore value-prop changes
  // that we ourselves caused (avoid fighting the parent's controlled otp).
  const lastEmittedRef = useRef<string>(safeValue(value));

  // Emit the joined code to the parent and record it as self-caused.
  const emit = useCallback(
    (vals: string[]) => {
      const code = vals.join('').replace(/\D/g, '').slice(0, BOX_COUNT);
      lastEmittedRef.current = code;
      onChange(code);
    },
    [onChange]
  );

  // Mount: initialise boxes from the controlled value prop.
  useEffect(() => {
    setBoxValues(padDigits(safeValue(value)));
    lastEmittedRef.current = safeValue(value);
    if (autoFocus && inputsRef.current[0]) {
      inputsRef.current[0].focus();
      inputsRef.current[0].setSelectionRange(0, 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // External resync: parent changed value independently of our emissions
  // (e.g. cleared the otp after verification). Ignore self-caused
  // changes so we never fight ourselves mid-edit.
  useEffect(() => {
    const current = safeValue(value);
    if (current === lastEmittedRef.current) return;
    setBoxValues(padDigits(current));
    lastEmittedRef.current = current;
  }, [value, safeValue, padDigits]);

  // Focus a specific box index safely and select its content so typing
  // replaces the digit in one go.
  const focusBox = useCallback((index: number) => {
    if (index < 0 || index >= BOX_COUNT) return;
    const input = inputsRef.current[index];
    if (input) {
      input.focus();
      input.setSelectionRange(0, 1);
    }
  }, []);

  // Clear the digit in a single box in place without shifting others.
  const clearBox = useCallback(
    (index: number) => {
      if (boxValues[index] === '') return;
      const next = [...boxValues];
      next[index] = '';
      setBoxValues(next);
      emit(next);
      // Keep focus on the cleared box.
      const input = inputsRef.current[index];
      if (input) {
        input.focus();
        input.setSelectionRange(0, 0);
      }
    },
    [boxValues, emit]
  );

  // Move focus to the next box after a digit is entered.
  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
      if (disabled) return;
      const digit = e.target.value.replace(/\D/g, '').slice(0, 1);
      e.target.value = digit;

      if (!digit) return;

      const next = [...boxValues];
      next[index] = digit;
      setBoxValues(next);
      emit(next);

      // Auto-focus the next box unless this was the last filled box.
      const nextIndex = index + 1;
      if (nextIndex < BOX_COUNT) {
        focusBox(nextIndex);
      }
    },
    [disabled, boxValues, emit, focusBox]
  );

  // Backspace / Delete / Arrow navigation between boxes.
  const handleKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;

      const target = e.target as HTMLInputElement;
      const currentIndex = inputsRef.current.indexOf(target);
      if (currentIndex < 0) return;

      if (e.key === 'Backspace') {
        if (boxValues[currentIndex] !== '') {
          // Focused box has a digit: clear it cleanly and keep focus.
          e.preventDefault();
          clearBox(currentIndex);
          return;
        }
        // Box is already empty: move to previous box and clear it if it
        // has a digit.
        if (currentIndex > 0) {
          e.preventDefault();
          const prev = inputsRef.current[currentIndex - 1];
          if (prev) {
            prev.focus();
            prev.setSelectionRange(0, 1);
            clearBox(currentIndex - 1);
          }
          return;
        }
      }

      if (e.key === 'Delete') {
        if (boxValues[currentIndex] !== '') {
          e.preventDefault();
          clearBox(currentIndex);
          return;
        }
      }

      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        focusBox(currentIndex - 1);
        return;
      }

      if (e.key === 'ArrowRight' && currentIndex < BOX_COUNT - 1) {
        e.preventDefault();
        focusBox(currentIndex + 1);
        return;
      }
    },
    [disabled, boxValues, clearBox, focusBox]
  );

  // Paste a full code from the clipboard into all boxes at once.
  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      e.preventDefault();
      const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, BOX_COUNT);
      if (!pasteData) return;

      const next = pasteData
        .split('')
        .concat(Array.from({ length: BOX_COUNT - pasteData.length }, () => ''));
      setBoxValues(next);
      emit(next);

      // Focus the last box we filled.
      const focusIndex = Math.min(pasteData.length, BOX_COUNT - 1);
      focusBox(focusIndex);
    },
    [disabled, emit, focusBox]
  );

  return (
    <div
      className="flex flex-row gap-2 sm:gap-3 items-center justify-center"
      role="group"
      aria-label="6-digit verification code"
    >
      {Array.from({ length: BOX_COUNT }).map((_, index) => {
        return (
          <input
            key={index}
            ref={(el) => {
              inputsRef.current[index] = el ?? inputsRef.current[index];
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            value={boxValues[index]}
            disabled={disabled}
            autoComplete="one-time-code"
            onChange={(e) => handleInput(e, index)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            aria-label={`Verification code digit ${index + 1}`}
            className="w-10 h-12 sm:w-12 sm:h-14 rounded-xl border border-slate-300 bg-white text-slate-900 text-lg font-mono font-semibold text-center placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-500 disabled:pointer-events-none"
          />
        );
      })}
    </div>
  );
}
