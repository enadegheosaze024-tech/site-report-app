// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
import { useRef, useEffect, useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react';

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

  // Focus a specific box index safely.
  const focusBox = useCallback((index: number) => {
    if (index < 0 || index >= BOX_COUNT) return;
    const input = inputsRef.current[index];
    if (input) {
      input.focus();
      input.setSelectionRange(0, 1);
    }
  }, []);

  // Move focus to the next non-disabled box after a digit is entered.
  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
      if (disabled) return;
      const raw = e.target.value;
      const digit = raw.replace(/\D/g, '').slice(0, 1);
      e.target.value = digit;

      if (!digit) return;

      // Build the full code from all box values.
      const nextCode = inputsRef.current
        .map((input) => (input ? input.value : ''))
        .join('')
        .replace(/\D/g, '')
        .slice(0, BOX_COUNT);
      onChange(nextCode);

      // Auto-focus the next box unless this was the last filled box.
      const nextIndex = index + 1;
      if (nextIndex < BOX_COUNT) {
        focusBox(nextIndex);
      }
    },
    [disabled, onChange, focusBox]
  );

  // Backspace steps back to the previous box when the current box is empty.
  const handleKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;

      const target = e.target as HTMLInputElement;
      const currentIndex = inputsRef.current.indexOf(target);
      if (currentIndex < 0) return;

      if (e.key === 'Backspace' && target.value === '' && currentIndex > 0) {
        e.preventDefault();
        focusBox(currentIndex - 1);
      }

      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        focusBox(currentIndex - 1);
      }

      if (e.key === 'ArrowRight' && currentIndex < BOX_COUNT - 1) {
        e.preventDefault();
        focusBox(currentIndex + 1);
      }
    },
    [disabled, focusBox]
  );

  // Paste a full code from the clipboard into all boxes at once.
  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      e.preventDefault();
      const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, BOX_COUNT);
      if (!pasteData) return;

      inputsRef.current.forEach((input, i) => {
        if (input) input.value = pasteData[i] ?? '';
      });

      const nextCode = inputsRef.current
        .map((input) => (input ? input.value : ''))
        .join('')
        .replace(/\D/g, '')
        .slice(0, BOX_COUNT);
      onChange(nextCode);

      // Focus the last box we filled (or the first empty one).
      const focusIndex = Math.min(pasteData.length, BOX_COUNT - 1);
      focusBox(focusIndex);
    },
    [disabled, onChange, focusBox]
  );

  // Auto-focus first box on mount when requested.
  useEffect(() => {
    if (autoFocus && inputsRef.current[0]) {
      inputsRef.current[0].focus();
    }
  }, [autoFocus]);

  // Keep rendered boxes in sync with the controlled value (e.g. after paste
  // from a parent or programmatic reset).
  useEffect(() => {
    const digits = safeValue(value);
    inputsRef.current.forEach((input, i) => {
      if (input) input.value = digits[i] ?? '';
    });
  }, [value, safeValue]);

  return (
    <div
      className="flex flex-row gap-2 sm:gap-3 items-center justify-center"
      role="group"
      aria-label="6-digit verification code"
    >
      {Array.from({ length: BOX_COUNT }).map((_, index) => {
        const digit = value[index] ?? '';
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
            value={digit}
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
